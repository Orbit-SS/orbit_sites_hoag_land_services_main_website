// Form-notification email via Resend.
//
// Both public form routes (/api/contact, /api/join) send through here so the
// transport, the sender identity and the failure behavior live in one place.
// The routes keep their own branded HTML — this only carries it.
//
// Replaces the previous Brevo integration, which sent from
// leads@servicestorm.io: a Service Storm address on every lead Tyler received.
// Mail now comes from the client's own domain, matching the other sites.
//
// Env (set on Vercel — Production + Preview):
//   RESEND_API_KEY      re_… from the shared Service Storm Resend account
//   FORM_FROM_EMAIL     "From:" shown to the recipient. Must be on a domain
//                       verified in Resend or the send is rejected outright.
//   FORM_NOTIFY_EMAIL   where leads land. Defaults to Tyler.
//   LEAD_TRACKING_EMAIL Service Storm's lead-tracking recipients, sent as a
//                       hidden Bcc copy. Comma-separated. See getBccRecipients.
//   CONTACT_CC_EMAIL    legacy agency copy, kept for compatibility, also Bcc.
//                       Prefer LEAD_TRACKING_EMAIL; set this empty to disable.
//   FORM_NOTIFY_OVERRIDE  test escape hatch — see below.

import { heldLabel, heldNote } from './antispam'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'

const DEFAULT_NOTIFY = 'tyler@hlsdeland.com'

// Until send.hlsdeland.com is verified, Resend's sandbox sender is the only
// address that works, and it can ONLY deliver to addresses verified on the
// Resend account. Deploying without FORM_FROM_EMAIL set therefore degrades
// loudly (a 502 the route reports) rather than silently dropping leads.
const SANDBOX_FROM = 'Hoag Land Services <onboarding@resend.dev>'

export type FormEmailResult =
  | { ok: true }
  | { ok: false; status: number; error: string }

/**
 * Resolve the notification recipient at request time.
 *
 * FORM_NOTIFY_OVERRIDE reroutes every submission away from Tyler to an address
 * we control. This exists because the previous stack had no such guard: running
 * the form locally emailed the live client. Set it before testing, delete it
 * after, and delivery falls back to Tyler automatically.
 */
export function getNotifyRecipients(): string[] {
  const override = process.env.FORM_NOTIFY_OVERRIDE?.trim()
  const raw = override || process.env.FORM_NOTIFY_EMAIL?.trim() || DEFAULT_NOTIFY
  const client = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  // Client only. Service Storm's copies ride as Bcc (getBccRecipients), so
  // Tyler's Reply All to a customer never copies us on the conversation.
  return client
}

/**
 * Hidden copies on the same single send: the tracking alias, then the legacy
 * agency copy, deduped against the To line. Empty under FORM_NOTIFY_OVERRIDE so
 * a test goes to exactly one place. Bcc still reaches the alias, so Orbit still
 * opens its ticket (proven on Bay Gold, 17 Nov 2026).
 */
export function getBccRecipients(to: string[]): string[] {
  if (process.env.FORM_NOTIFY_OVERRIDE?.trim()) return []
  const tracking = getLeadTrackingRecipients(to)
  return [...tracking, ...getCcRecipients([...to, ...tracking])]
}

/**
 * Service Storm's per-client lead-tracking recipients, matching the pattern
 * AXE Engineering, Cooler Door Parts, WeLightKC and Precision CNC already use.
 *
 * These now ride as **Bcc** (17 Nov 2026, Oscar: we get the lead, never the
 * client's back-and-forth). Before that they sat on the To line, and before
 * 27 Oct only spencer@ was copied, which is why Hoag's leads stopped
 * reaching Orbit: Orbit only ingests from its own
 * seven mailboxes, and until 27 Oct 2026 no Hoag lead carried one of them
 * anywhere on the message. Tyler kept getting his leads the whole time; we
 * simply had no copy, and the client record showed nothing after 30 Sep.
 *
 * Comma-separated. Unset = nothing added, same as the other sites.
 */
export function getLeadTrackingRecipients(exclude: string[] = []): string[] {
  const seen = new Set(exclude.map((s) => s.toLowerCase()))
  return (process.env.LEAD_TRACKING_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      if (!s || seen.has(s.toLowerCase())) return false
      seen.add(s.toLowerCase())
      return true
    })
}

/**
 * Agency copy. Carried over from the Brevo implementation (commit 16d2a39):
 * leads also go to Service Storm so one is not lost if the client mailbox
 * misses it. `?? ` not `|| ` — setting CONTACT_CC_EMAIL to an empty string is
 * how you deliberately turn the copy off.
 *
 * When unset it falls back to the Hoag tracking alias, which delivers to the
 * shared Service Storm inbox that Orbit reads. Never default to a person's own
 * inbox: until 18 Dec 2026 this fell back to spencer@, so a missing env var
 * quietly copied every lead to one person instead of the team.
 *
 * Suppressed while FORM_NOTIFY_OVERRIDE is set, so a test send goes to exactly
 * one place rather than quietly copying the agency inbox as well.
 */
export const DEFAULT_AGENCY_COPY = 'hoag.leads@servicestorm.io'

export function getCcRecipients(primary: string[]): string[] {
  if (process.env.FORM_NOTIFY_OVERRIDE?.trim()) return []
  const cc = process.env.CONTACT_CC_EMAIL ?? DEFAULT_AGENCY_COPY
  const seen = new Set(primary.map((s) => s.toLowerCase()))
  return cc
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      // An address already on the To line must not be repeated in CC. Before
      // 27 Oct 2026 the tracking alias lived here alone, so this now dedupes
      // against it rather than sending twice during the changeover.
      if (!s || seen.has(s.toLowerCase())) return false
      seen.add(s.toLowerCase())
      return true
    })
}

/**
 * Where a held sales pitch goes: the Service Storm addresses already on this
 * form's recipient list (To, tracking Bcc, agency copy), and nobody else. The
 * client's own address is dropped. With none present, support@servicestorm.io.
 * Under FORM_NOTIFY_OVERRIDE a test still goes to the one override address.
 */
export function getHeldRecipients(): string[] {
  if (process.env.FORM_NOTIFY_OVERRIDE?.trim()) return getNotifyRecipients()
  const to = getNotifyRecipients()
  const all = [...to, ...getBccRecipients(to)]
  const ours = all.filter((a) => /@(servicestorm.io|smithnetworksolutions.com)$/i.test(a.trim()))
  const unique = [...new Set(ours.map((a) => a.toLowerCase()))]
  return unique.length ? unique : ['support@servicestorm.io']
}

export function heldNotice(reason: string, signals: string[] = []): string {
  return heldNote(reason, signals)
}

export function fromAddress(): string {
  return process.env.FORM_FROM_EMAIL?.trim() || SANDBOX_FROM
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}

export async function sendFormEmail(opts: {
  subject: string
  html: string
  /** Plain-text alternative. Without it, spam filters score the mail worse. */
  text: string
  /** Submitter's address, so a reply from Tyler reaches the customer. */
  replyTo?: string
  /** Recipient override. Used by the blocked-submission notice, which goes to
   *  the tracking alias only — never to the client. */
  to?: string[]
  /** Set when the submission is a sales pitch. Sends to Service Storm only,
   *  with the same sender and template, and the subject prefixed so Orbit
   *  files it as spam. */
  heldReason?: string
}): Promise<FormEmailResult> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { ok: false, status: 0, error: 'RESEND_API_KEY not set' }

  const to = opts.heldReason ? getHeldRecipients() : (opts.to ?? getNotifyRecipients())
  const bcc = opts.heldReason || opts.to ? [] : getBccRecipients(to)

  const body: Record<string, unknown> = {
    from: fromAddress(),
    to,
    subject: opts.heldReason ? `${heldLabel(opts.heldReason)} ${opts.subject}` : opts.subject,
    html: opts.html,
    text: opts.text,
  }
  if (bcc.length) body.bcc = bcc
  if (opts.replyTo) body.reply_to = opts.replyTo

  let res: Response
  try {
    res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (e) {
    return { ok: false, status: 0, error: `network: ${String(e)}` }
  }

  if (res.status >= 200 && res.status < 300) return { ok: true }

  let detail = ''
  try {
    detail = JSON.stringify(await res.json())
  } catch {
    detail = await res.text().catch(() => '')
  }
  return { ok: false, status: res.status, error: detail.slice(0, 500) }
}

/** Escape user input before it goes into the HTML email body. */
export function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
