import { NextRequest, NextResponse } from 'next/server'
import { sendFormEmail, isResendConfigured, heldNotice } from '@/lib/form-email'
import { renderBrandedEmail, type Field } from '@/lib/email-template'
import { spamReason, isPitchReason, pitchSignalsFor, MAX_BODY_CHARS } from '@/lib/antispam'
import { notifyBlockedSubmission } from '@/lib/spam-notice'

export async function POST(request: NextRequest) {
  try {
    // Capped before parsing so a padded body cannot tie up the instance in
    // the filter below. A real submission is a few KB at most.
    const raw = await request.text()
    if (raw.length > MAX_BODY_CHARS) {
      console.log('[JOIN:too-large]', raw.length)
      return NextResponse.json({ error: 'Submission too large' }, { status: 413 })
    }
    const payload = JSON.parse(raw)

    // Invisible anti-spam. Runs before validation and before any send, so junk
    // never reaches Tyler or burns a Resend send. A 200 keeps a bot from
    // learning which layer caught it.
    // Geography off: an applicant with a home-country number is a hire, not a pitch.
    const spam = spamReason(payload, { geography: false })
    // A sales pitch is HELD, not dropped: it runs through the normal email
    // below but goes to Service Storm only (see sendFormEmail heldReason).
    // Bot traps and the other junk rules keep the blocked-notice behaviour.
    const held = isPitchReason(spam) ? spam : null
    // Named in the held email so whoever reads it can see WHICH signals
    // fired, not just that two did.
    const heldSignals = held ? pitchSignalsFor(payload) : []
    if (spam && !held) {
      console.log('[JOIN:spam-blocked]', spam)
      // Copy to the tracking alias so a false positive is visible. Awaited so
      // the serverless instance is not frozen mid-send, but never allowed to
      // change the response a bot sees.
      await notifyBlockedSubmission({ reason: spam, formName: 'Job Application', payload })
      return NextResponse.json({ success: true })
    }

    const { name, email, phone, position, experience } = payload

    if (!held && (!name || !email || !position || !experience)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (!isResendConfigured()) {
      // A held pitch must look delivered to the sender either way.
      if (held) return NextResponse.json({ success: true, held: true })
      console.error('[JOIN] RESEND_API_KEY missing — submission not delivered')
      return NextResponse.json({ error: 'Email is not configured' }, { status: 503 })
    }

    const telHref = `tel:${String(phone ?? '').replace(/[^\d+]/g, '')}`

    const fields: Field[] = [
      { label: 'Name', value: name },
      { label: 'Email', value: email, href: `mailto:${email}` },
      { label: 'Phone', value: phone, href: telHref },
      { label: 'Position', value: position },
    ]

    const actions = [
      ...(phone ? [{ label: `Call ${String(name).trim().split(/\s+/)[0]}`, href: telHref }] : []),
      {
        label: 'Reply by Email',
        href: `mailto:${email}?subject=${encodeURIComponent(`Your application — ${position}`)}`,
      },
    ]

    const htmlContent = renderBrandedEmail({
      eyebrow: 'hlsdeland.com/join',
      title: 'New Job Application',
      preheader: `${name} — ${position}${phone ? ` · ${phone}` : ''}`,
      fields,
      body: { label: 'Experience', text: experience },
      actions,
      notice: held ? heldNotice(held, heldSignals) : undefined,
      footerNote:
        'Submitted through the job application form on hlsdeland.com. Replying to this email goes straight to the applicant.',
    })

    const textContent = [
      ...(held ? [heldNotice(held, heldSignals), ''] : []),
      'NEW JOB APPLICATION — hlsdeland.com/join',
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      phone ? `Phone: ${phone}` : null,
      `Position: ${position}`,
      '',
      'Experience:',
      experience,
      '',
      '—',
      'Hoag Land Services, LLC · DeLeon Springs, FL 32130',
      '(386) 561-0003 · hlsdeland.com',
    ]
      .filter((line) => line !== null)
      .join('\n')

    const sent = await sendFormEmail({
      subject: `Job Application: ${name} — ${position}`,
      html: htmlContent,
      text: textContent,
      heldReason: held ?? undefined,
      replyTo: email,
    })

    if (held) {
      if (!sent.ok) console.error('[JOIN] held pitch send failed:', sent.status, sent.error)
      console.log('[JOIN:held-pitch]', held)
      // Visitor sees the normal success. `held` lets the page report the
      // submission as flagged instead of as a conversion.
      return NextResponse.json({ success: true, held: true })
    }

    if (!sent.ok) {
      console.error('[JOIN] Resend error:', sent.status, sent.error)
      return NextResponse.json({ error: 'Failed to send email' }, { status: 502 })
    }

    console.log(`[JOIN] Email sent for ${name} (${email}) — ${position}`)
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[JOIN ERROR]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
