// Who actually ends up on a Hoag lead email, under each configuration.
//
// Written 27 Oct 2026 after Hoag's leads stopped reaching Orbit on 30 Sep.
// Orbit only ingests from its own seven mailboxes, so a lead that carries none
// of them is invisible to us no matter how well it delivers to the client.
// This prints the To and CC lists so that is checkable without sending mail.
//
//   node scripts/check-lead-recipients.mjs

const CASES = [
  {
    name: 'CC alias only (before 27 Oct it fed nothing Orbit read; it now lands in marketing@)',
    env: {
      FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com',
      CONTACT_CC_EMAIL: 'hoag.leads@servicestorm.io',
    },
  },
  {
    name: 'after the port, matching AXE',
    env: {
      FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com',
      LEAD_TRACKING_EMAIL: 'hoag.leads@servicestorm.io,oscar@servicestorm.io',
      CONTACT_CC_EMAIL: 'hoag.leads@servicestorm.io',
    },
  },
  {
    name: 'test override set',
    env: {
      FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com',
      LEAD_TRACKING_EMAIL: 'hoag.leads@servicestorm.io,oscar@servicestorm.io',
      FORM_NOTIFY_OVERRIDE: 'oscar@servicestorm.io',
    },
  },
  // 18 Dec 2026: the CONTACT_CC_EMAIL fallback used to be spencer@, a personal
  // inbox. Every row below pins what the fallback does under each state it can
  // see. `want` is the exact Bcc list the send would carry.
  {
    name: 'CONTACT_CC_EMAIL missing, tracking set (live minus one var)',
    env: {
      FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com',
      LEAD_TRACKING_EMAIL: 'hoag.leads@servicestorm.io,oscar@servicestorm.io',
    },
    want: ['hoag.leads@servicestorm.io', 'oscar@servicestorm.io'],
  },
  {
    name: 'nothing set at all',
    env: {},
    want: ['hoag.leads@servicestorm.io'],
  },
  {
    name: 'CONTACT_CC_EMAIL empty string (deliberately off)',
    env: { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', CONTACT_CC_EMAIL: '' },
    want: [],
    orbit: false,
  },
  {
    name: 'CONTACT_CC_EMAIL whitespace and commas only',
    env: { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', CONTACT_CC_EMAIL: ' , ,' },
    want: [],
    orbit: false,
  },
  {
    name: 'CONTACT_CC_EMAIL repeats tracking in another case',
    env: {
      FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com',
      LEAD_TRACKING_EMAIL: 'hoag.leads@servicestorm.io',
      CONTACT_CC_EMAIL: 'HOAG.Leads@servicestorm.io',
    },
    want: ['hoag.leads@servicestorm.io'],
  },
  {
    name: 'CONTACT_CC_EMAIL names the client (already on To)',
    env: { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', CONTACT_CC_EMAIL: 'tyler@hlsdeland.com' },
    want: [],
    orbit: false,
  },
  {
    name: 'override set, CONTACT_CC_EMAIL missing',
    env: { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', FORM_NOTIFY_OVERRIDE: 'oscar@servicestorm.io' },
    want: [],
  },
]

// Aliases that deliver into an Orbit-synced mailbox. hoag.leads@ lands in
// marketing@: Orbit's dedup log for 10 Dec 2026 shows a Hoag email addressed
// to hoag.leads@ alone ingested through marketing@. Orbit itself only syncs
// the mailboxes in ORBIT_INBOXES.
const ORBIT_ALIASES = new Set(['hoag.leads@servicestorm.io'])

// Personal inboxes may only appear when an env var names them explicitly.
// Every Orbit-synced mailbox that belongs to one person.
const PERSONAL = ['spencer@servicestorm.io', 'oscar@servicestorm.io',
  'josey.h@servicestorm.io', 'savannah.r@servicestorm.io']

const ORBIT_INBOXES = new Set([
  'sales@servicestorm.io', 'josey.h@servicestorm.io', 'savannah.r@servicestorm.io',
  'spencer@servicestorm.io', 'oscar@servicestorm.io', 'marketing@servicestorm.io',
  'support@servicestorm.io',
])

let failures = 0

for (const c of CASES) {
  for (const k of ['FORM_NOTIFY_EMAIL', 'LEAD_TRACKING_EMAIL', 'CONTACT_CC_EMAIL',
                   'FORM_NOTIFY_OVERRIDE']) {
    delete process.env[k]
  }
  Object.assign(process.env, c.env)

  const mod = await import('../src/lib/form-email.ts?' + Date.now())
  const to = mod.getNotifyRecipients()
  const cc = mod.getBccRecipients(to)
  const all = [...to, ...cc]
  const reachesOrbit = all.some((a) =>
    ORBIT_INBOXES.has(a.toLowerCase()) || ORBIT_ALIASES.has(a.toLowerCase()))

  console.log('\n' + c.name)
  console.log('   to : ' + to.join(', '))
  console.log('   bcc: ' + (cc.length ? cc.join(', ') : '(none)'))
  console.log('   reaches Orbit: ' + (reachesOrbit ? 'yes' : 'NO'))

  const dupes = all.filter((a, i) => all.findIndex(
    (b) => b.toLowerCase() === a.toLowerCase()) !== i)
  if (dupes.length) {
    console.log('   DUPLICATE RECIPIENT: ' + dupes.join(', '))
    failures++
  }
  // Every case reaches Orbit unless it deliberately turns the agency copy off.
  if (reachesOrbit !== (c.orbit ?? true)) {
    console.log('   ORBIT: expected ' + ((c.orbit ?? true) ? 'to reach Orbit' : 'no Orbit copy'))
    failures++
  }
  if (c.want && cc.join(',') !== c.want.join(',')) {
    console.log('   WRONG BCC, want: ' + (c.want.join(', ') || '(none)'))
    failures++
  }
  const configured = new Set(Object.values(c.env).join(',').split(',')
    .map((s) => s.trim().toLowerCase()).filter(Boolean))
  const leaked = all.filter((a) => PERSONAL.includes(a.toLowerCase()) && !configured.has(a.toLowerCase()))
  if (leaked.length) {
    console.log('   PERSONAL INBOX BY DEFAULT: ' + leaked.join(', '))
    failures++
  }
  if (c.env.FORM_NOTIFY_OVERRIDE && all.some(
        (a) => a.toLowerCase() === 'tyler@hlsdeland.com')) {
    console.log('   LEAK: the override must never reach Tyler')
    failures++
  }
}

console.log('\n' + (failures ? failures + ' problem(s)' : 'all cases clean'))
process.exit(failures ? 1 : 0)
