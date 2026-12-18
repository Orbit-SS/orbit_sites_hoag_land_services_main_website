// Every submission below actually arrived on hlsdeland.com. The spam ones all
// cleared the honeypot and the timing trap; the real ones are customers who
// must never be blocked. Run after touching src/lib/antispam.ts:
//
//     npx tsx scripts/check-antispam.mjs
//
// Each row is [who, message, propertyLocation].
import { heldLabel, heldNote, spamReason, pitchSignals, isPitchReason, PITCH_THRESHOLD, HONEYPOT_NAME, LEGACY_HONEYPOT_NAME, isNonUsPhone, isNonUsAddress, hasSolicitorLink } from '../src/lib/antispam.ts'
import { readFileSync } from 'node:fs'
import { getHeldRecipients } from '../src/lib/form-email.ts'

const SPAM = [
  ['Joseph Matthews (29 Oct)',
   'If customers are searching for what you offer, your business should show up first. We can make that happen within a day.\nWant to see how easy it is?',
   '91360'],
  ['Megan Draper (31 Oct)', '2026-11-03', '100 SE 2nd St'],
  ['Kayla Osborne (10 Nov)', '2026-11-13', '100 SE 2nd St'],
  // Same sender as 29 Oct. Same zip, same phone, same throwaway domain, and
  // every phrase the old rules matched on has been reworded. This is why the
  // zip rule exists: paraphrase beats phrase matching, it does not move a
  // property from California to Florida.
  ['Marcus Palmer (19 Nov)',
   "Imagine showing up first whenever someone searches for your product or service - that's what we make happen. We launch campaigns in less than 24 hours, and you only pay for results.",
   '91360'],
  // Reached Tyler's inbox on 20 Nov 2026 at 20:15. Cleared the honeypot, the
  // timer, the date rule, the zip rule (he left the property blank) and every
  // phrase in the SEO net, because he never mentions ranking or SEO at all.
  // This is a competitor selling lead generation to our own client.
  ['Ian Crawford (20 Nov, automaxrevenue.com)',
   `Hey,

Hope things are going well. I had a look at Hoag Land Services and I've gotta say, your work looks amazing. You're clearly doing top-tier work in your area.

My team and I help a handful of tree service companies and other home service businesses bring in qualified homeowners who need a tree removed or trimmed and are ready to book, without the usual hassle of chasing leads or endless follow-ups.

We also set up a 24/7 receptionist, so all the jobs we get you are qualified and zero leads slip through your business.

We don't charge retainers. You only pay when we actually get someone booked onto your calendar for a consultation \u2014 no results, no charge.

And no \u2014 this isn't some mass-blasted message. I recorded a quick 3-minute video for you to introduce myself and show how this works in plain English. Can I send it over?

We've already helped other tree services consistently fill their schedules and automate the whole business, so all they have to do is show up and do the job \u2014 some pulling in $20k\u201350k+ extra per month from the appointments we set.

If you're open to chatting, I'd love to hear what your goals are and see if this would be a fit.

Best regards,
Ian`,
   ''],
  // Reached Tyler on 23 Nov 2026 and scored zero on every signal written for
  // Ian Crawford. A competitor offering to replace the site we built. It gives
  // itself away twice in its own words: it says it is not a service request,
  // and it carries a bulk-sender opt-out footer.
  ['Porchlight Sites (23 Nov, posteo.com)',
   `Hi Hoag Land Services team, quick note, this isn't a service request.
Found you while looking up local businesses in Daytona Beach.
I put together a phone-first preview of a new site for Hoag Land Services, here:
https://demo.getporchlightsites.com/t-tree/?n=Hoag%20Land%20Services&c=Daytona%20Beach
Would it be crazy to put this live for you?
Porchlight Sites - Reach Consulting, LLC, 1309 Coffeen Avenue STE 7899, Sheridan, WY 82801-5777, USA. Reply STOP, never contact again.`,
   ''],
  // Hold-pitches spec, 4 Dec 2026: both rules must match (offer AND visibility).
  ['Spot #20 pitch (spec)',
   'I ran a live search for Civil engineering company in Bellingham and had to scroll down to spot #20 to find you. My team does hands-on local and website SEO so you rank in the top 3 results.',
   '32130'],
  ['Free audit pitch (spec)',
   "I checked your website's Google visibility and noticed it's missing out on key local search terms. This drives potential local customers directly to your competitors. I specialize in local SEO and would love to send you a free, no-obligation audit.",
   '32130'],
]

const REAL = [
  ['Ani, Salt Springs', 'Neighbor’s oak overhanging my house. Would like an estimate please? Text is best, thank you :)', '32134'],
  ['Angela Jenkins', 'We are looking to remove a large tree, clear a berm', 'New Smyrna Beach'],
  ['Ranata Pauyo (hero form default)', 'Estimate request from the Ocoee, FL - Tree Services hero page.', '34761'],
  ['Amy Condon (11 Nov, full address in the zip field)', '2.5 acres with matures oaks, one of which recently spontaneously dropped a branch. Would like that tree and others assessed.', '119 Lake Winnemissett Dr., DeLand, FL 32724'],
  ['Sophia (12 Nov, hero form)', 'Estimate request from the Lake Helen, FL - Tree Services hero page.', '32744'],
  ['empty message', '', '32720'],
  ['acreage reply', 'I have about 4 acres off Grand Ave that needs clearing and a pad for a barn.', '32130'],
  ['mentions google reviews', 'Found you on google, saw your reviews. Need a stump ground out.', '32763'],
  ['no zip given at all', 'Need a quote for clearing half an acre.', ''],
  ['edge of the Florida range', 'Palm trimming please.', '34997'],
  ['real customer who mentions their own company', 'We are a property management company and need ongoing tree work across four of our properties. What does your availability look like?', '32763'],
  ['real customer praising the crew', 'Your crew did my neighbour’s lot last month and the work looks great. Can I get on your schedule for about an acre?', '32130'],
  ['real customer asking about price', 'What would you charge per month to keep the back five acres bush hogged?', '32720'],  ['real customer who says what they do not want', 'I do not want the stumps ground, just the trees down and hauled off. Can you quote that?', '32724'],
  ['spec: Google Maps customer', 'Found you on Google Maps. Need a stormwater plan for a 3 acre parcel.', '32130'],
  ['spec: customer whose company does SEO', 'Our company does SEO for local shops and we need new LED signs.', '32130'],
  ['spec: customer who specializes in venues', 'We specialize in event venues and need 4 guards for Saturday.', '32130'],
  ['spec: drainage customer', 'our system floods every winter and does not drain within 24 hours', '32130'],
  ['real customer who built something themselves', 'I built a new shed at the back and need the approach graded so a truck can reach it.', '32763'],
]

let bad = 0
console.log('SPAM  (want: blocked)')
for (const [who, message, propertyLocation] of SPAM) {
  const r = spamReason({ message, propertyLocation })
  if (!r) bad++
  console.log(`  ${r ? 'BLOCKED ' + r : '*** LET THROUGH ***'}   ${who}`)
}
console.log('\nREAL  (want: allowed)')
for (const [who, message, propertyLocation] of REAL) {
  const r = spamReason({ message, propertyLocation })
  if (r) bad++
  console.log(`  ${r ? '*** FALSE POSITIVE: ' + r + ' ***' : 'allowed'}   ${who}`)
}
// The honeypot itself. A real customer in Groveland was blocked on 19 Nov 2026
// because Chrome autofilled his employer, "OCPS", into a field named
// company_website. The name is now meaningless so nothing can be matched to
// it, but bots must still be caught by either key.
console.log('\nHONEYPOT')
const HP = [
  ['bot fills the current field', { [HONEYPOT_NAME]: 'http://spam.example' }, true],
  ['bot fills the old field from a cached page', { [LEGACY_HONEYPOT_NAME]: 'OCPS' }, true],
  ['the Groveland customer, nothing in either', { message: 'Two oaks dropped branches, and the backyard drains badly.', propertyLocation: '726 Sloans Ridge Rd Groveland, FL 34736' }, false],
]
for (const [who, payload, wantBlocked] of HP) {
  const r = spamReason(payload)
  const ok = wantBlocked ? Boolean(r) : !r
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${(r || 'allowed').padEnd(18)} ${who}`)
}
console.log(`\nhoneypot field is now "${HONEYPOT_NAME}", was "${LEGACY_HONEYPOT_NAME}"`)


// The margin is the real result. A pitch should clear the threshold well, and
// a customer should score zero, so neither sits anywhere near the line.
console.log(`
PITCH SIGNALS  (blocks at ${PITCH_THRESHOLD})`)
for (const [who, message] of [...SPAM, ...REAL]) {
  const hits = pitchSignals(message)
  console.log(`  ${hits.length >= PITCH_THRESHOLD ? 'BLOCK' : '     '} ${hits.length}  ${who}`)
  if (hits.length) console.log(`          ${hits.join(', ')}`)
}

// Held pitches: every text field is read, the solicitor domain list is shared,
// and a held pitch goes to Service Storm only.
console.log('--- HELD PITCH ROUTING')
const HELD = [
  ['pitch typed into a non-message field', { name: 'Sam', service: 'We specialize in local SEO and can get you page one of Google', message: '' }, 'offer_visibility'],
  ['invincibldev.com sender, innocuous text', { email: 'x@mail.invincibldev.com', message: 'Hello there' }, 'solicitor_domain'],
  ['automaxrevenue.com sender', { email: 'ian@automaxrevenue.com', message: 'Hi' }, 'solicitor_domain'],
]
for (const [who, payload, want] of HELD) {
  const r = spamReason(payload)
  const ok = r === want && isPitchReason(r)
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(18)} ${who}`)
}
// Traps are not pitches: their behaviour must not change.
for (const [who, payload] of [['honeypot', { [HONEYPOT_NAME]: 'x' }], ['too fast', { _elapsedMs: 900 }], ['date only', { message: '2026-11-13' }], ['out of area zip', { propertyLocation: '91360' }]]) {
  const r = spamReason(payload)
  const ok = Boolean(r) && !isPitchReason(r)
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(18)} ${who} (not held)`)
}
const keep = (v) => { const o = { ...process.env }; for (const [k, val] of Object.entries(v)) { if (val === undefined) delete process.env[k]; else process.env[k] = val } const r = getHeldRecipients(); process.env = o; return r.join(',') }
delete process.env.FORM_NOTIFY_OVERRIDE
for (const [who, env, want] of [
  ['client + Service Storm bcc', { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', LEAD_TRACKING_EMAIL: 'track@servicestorm.io', CONTACT_CC_EMAIL: 'hoag.leads@servicestorm.io' }, 'track@servicestorm.io,hoag.leads@servicestorm.io'],
  ['CONTACT_CC_EMAIL missing: team alias, never a person', { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', LEAD_TRACKING_EMAIL: '', CONTACT_CC_EMAIL: undefined }, 'hoag.leads@servicestorm.io'],
  ['no Service Storm address at all', { FORM_NOTIFY_EMAIL: 'tyler@hlsdeland.com', LEAD_TRACKING_EMAIL: '', CONTACT_CC_EMAIL: '' }, 'support@servicestorm.io'],
]) {
  const got = keep(env)
  const ok = got === want && !got.includes('hlsdeland.com')
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${got}  ${who}`)
}

// ---------------------------------------------------------------------------
// 6 Dec 2026 rules (Orbit #102101): non-US phone, non-US address, known
// solicitor link, web-design pitch. All four HOLD (Service Storm only).
// ---------------------------------------------------------------------------
const check = (section, rows, fn) => {
  console.log(`\n${section}`)
  for (const [who, input, want] of rows) {
    const got = fn(input)
    const ok = got === want
    if (!ok) bad++
    console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(got).padEnd(46)} ${who}`)
  }
}

// The fixture is the wewashkc submission verbatim. Hoag's form calls the
// address field propertyLocation, so it is tested both ways.
const adriana = JSON.parse(readFileSync(new URL('./fixtures/adriana-2026-12-06.json', import.meta.url), 'utf8'))
const strip = { email: 'adriana@gmail.com', message: adriana.message.replace(/https?:\/\/\S+/g, '') }
const WD = 'offers web design and reads as cold outreach'
check('ADRIANA + PARAPHRASES  (want: held, under the reason shown)', [
  ['fixture verbatim (address key)', adriana, 'solicitor_domain'],
  ['fixture on the Hoag field names', { name: adriana.name, email: adriana.email, phone: adriana.phone, service: 'Land Clearing', propertyLocation: adriana.address, message: adriana.message }, 'solicitor_domain'],
  ['new email domain, same draft link', { ...adriana, email: 'adriana@gmail.com' }, 'known solicitor link'],
  ['new domain, no link (web design + cold)', { ...adriana, ...strip }, WD],
  ['paraphrase 1: reworded, link on a subdomain', { name: 'Mira K', email: 'mira@proton.me', phone: '+43 660 1234567', service: 'Other', propertyLocation: 'Hauptplatz 3, 8010 Graz', message: 'Hello! I build modern websites for small companies. Here is a preview I made for you: https://hoag.your-site-draft.com/p?x=9' }, 'known solicitor link'],
  ['paraphrase 2: freelance web developer, WhatsApp', { name: 'Lena', email: 'lena.webs@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: "Hi, I'm a freelance web developer. I came across your company online and put together some sample designs. Reach me on WhatsApp if you'd like to see them." }, WD],
  ['paraphrase 3: no keywords, Swiss phone only', { name: 'Ana', email: 'ana@gmail.com', phone: '+41 76 451 37 41', service: 'Land Clearing', propertyLocation: '', message: 'Hello, I have a question for you. Please write me back.' }, 'non-US phone'],
  ['paraphrase 4: no keywords, phone via 0041, Vienna address', { name: 'Ana', email: 'ana@gmail.com', phone: '0041764513741', service: 'Other', propertyLocation: 'Mariahilfer Strasse 12, 1070 Wien, Austria', message: 'Hello, quick question about your company.' }, 'non-US phone'],
  ['paraphrase 5: US-looking phone, Austrian address', { name: 'Ana', email: 'ana@gmail.com', phone: '', service: 'Other', propertyLocation: 'Steinfeldgasse 16, 2353 Guntramsdorf', message: 'Hello, quick question about your company.' }, 'non-US address'],
  ['paraphrase 6: redesign + no obligation', { name: 'Tom', email: 'tom@studio.io', phone: '', service: 'Other', propertyLocation: '', message: 'Your site looks dated. I offer a redesign of your website, with no obligation to buy.' }, WD],
], (p) => spamReason(p))

// Genuine local customers. DeLand / DeLeon Springs / Volusia County, the
// area this company works. Every one MUST pass.
check('GENUINE LOCAL CUSTOMERS  (want: null)', [
  ['(386) phone, full address with ZIP', { name: 'Carl Bennett', phone: '(386) 555-0147', service: 'Land Clearing', propertyLocation: '1420 N Spring Garden Ave, DeLand, FL 32720', message: 'Need about 3 acres cleared for a pole barn. Mostly palmetto and some pines.' }, null],
  ['+1 386 phone, ZIP only', { name: 'Donna Pruitt', phone: '+1 386 555 0182', service: 'Tree Removal', propertyLocation: '32130', message: 'Big laurel oak leaning toward the house after the storm.' }, null],
  ['386.555.0100 dotted, town only', { name: 'Ray Oliva', phone: '386.555.0100', service: 'Stump Grinding', propertyLocation: 'Pierson', message: 'Six stumps in the back yard, want them ground below grade.' }, null],
  ['empty phone, email only', { name: 'Jill Mercer', email: 'jill.mercer@gmail.com', phone: '', service: 'Forestry Mulching', propertyLocation: 'Lake Helen', message: 'Can you mulch the underbrush on 2 acres? No rush.' }, null],
  ['(904) phone, street address, no ZIP', { name: 'Hank Dyer', phone: '(904) 555-0133', service: 'Land Clearing', propertyLocation: '123 Main St Orange City', message: 'Lot needs clearing before we build.' }, null],
  ['(407) phone with extension', { name: 'Maria Soto', phone: '407-555-0166 ext 204', service: 'Land Clearing', propertyLocation: 'Sanford, FL', message: 'Commercial lot, 5 acres. Please call my office line.' }, null],
  ['two numbers in the phone box', { name: 'Gary Tate', phone: '386-555-0101 or 386-555-0102', service: 'Tree Removal', propertyLocation: '32724', message: 'Two pines dead from beetles.' }, null],
  ['Canadian snowbird, +1 613 number', { name: 'Paul Leblanc', phone: '+1 613 555 0199', service: 'Land Clearing', propertyLocation: 'DeLand FL 32724', message: 'We winter here and want the lot behind the house cleared.' }, null],
  ['street called Ireland Rd, no ZIP', { name: 'Sue Hart', phone: '386-555-0119', service: 'Tree Removal', propertyLocation: '450 Ireland Rd, DeLeon Springs', message: 'One big oak.' }, null],
  ['Mexico Beach, FL (a real Florida town)', { name: 'Ron Fay', phone: '850-555-0110', service: 'Land Clearing', propertyLocation: 'Mexico Beach, FL', message: 'Hurricane debris on our lot.' }, null],
  ['Paris, TX owner of a DeLand lot', { name: 'Bo Reese', phone: '903-555-0144', service: 'Land Clearing', propertyLocation: 'Paris, TX 75460', message: 'I live in Texas, the lot is in DeLand.' }, null],
  ['Mexico, MO / Poland, OH / New England / New Mexico', { name: 'X', phone: '', service: 'Other', propertyLocation: 'Mexico, MO; Poland OH; New England; New Mexico', message: 'testing collisions' }, null],
  ['message says they moved from England (message not read for country)', { name: 'Ian Holt', phone: '386-555-0177', service: 'Land Clearing', propertyLocation: 'Pierson', message: 'We just moved over from England and bought 2 acres. Need it cleared.' }, null],
  ['customer who praises the new website', { name: 'Al', phone: '386-555-0123', service: 'Tree Removal', propertyLocation: '32720', message: 'Came across your truck in DeLand, love the new website! Need a quote for 3 oaks.' }, null],
  ['customer: our new website + no obligation', { name: 'Bea', phone: '386-555-0131', service: 'Land Clearing', propertyLocation: '32720', message: 'We came across your company while building our new website for the farm. Quote with no obligation please.' }, null],
  ['customer: my new website + WhatsApp', { name: 'Cy', phone: '386-555-0132', service: 'Tree Removal', propertyLocation: '32130', message: 'My new website lists the lot. WhatsApp me a price for two oaks.' }, null],
  ['customer: came across your new website', { name: 'Al', phone: '386-555-0100', service: 'Land Clearing', propertyLocation: '32720', message: 'I came across your new website and need 2 acres cleared.' }, null],
  ['customer who is a web designer (no cold marker)', { name: 'Kim', phone: '386-555-0124', service: 'Land Clearing', propertyLocation: '32720', message: "I'm a web designer working from home and need my back acre cleared." }, null],
  ['customer who prefers WhatsApp (no web offer)', { name: 'Luis', phone: '386-555-0125', service: 'Tree Removal', propertyLocation: '32130', message: 'Can you message me on WhatsApp with a price for two palms?' }, null],
  ['000-000-0000 test number', { name: 'TEST DO NOT ACTION', phone: '000-000-0000', service: 'Other', propertyLocation: '32720', message: 'test' }, null],
  ['phone field missing entirely', { name: 'Ed', service: 'Other', propertyLocation: '32720', message: 'Quote for 1 acre.' }, null],
], (p) => spamReason(p))

// KNOWN AND ACCEPTED: these are the phrases Oscar's 6 Dec spec names on both
// sides of the web-design rule, so a customer who uses one from each side is
// held. Held means it reaches Service Storm with a "forward it to the client"
// line, not that it is dropped. Pinned here so a change to that is deliberate.
check('KNOWN HELD EDGE CASES  (spec phrases on both sides; held, not dropped)', [
  ['web developer customer who prefers WhatsApp', { name: 'Raj', phone: '386-555-0100', service: 'Land Clearing', propertyLocation: '32720', message: 'Can you text me on WhatsApp? I am a web developer who just bought 2 acres.' }, WD],
], (p) => spamReason(p))

// Cross-site review, 7 Dec 2026.
check('WEB-DESIGN RULE, CROSS-SITE REVIEW', [
  ['customer: came across your website design', { name: 'Al', phone: '386-555-0100', service: 'Land Clearing', propertyLocation: '32720', message: 'I came across your website design, need a quote for 3 acres.' }, null],
  ['customer asks who did the web design', { name: 'Al', phone: '386-555-0100', service: 'Land Clearing', propertyLocation: '32720', message: 'I came across your website. Who did your web design? Need 3 acres cleared.' }, null],
  ['customer: quote from our sample designs, no obligation', { name: 'Di', phone: '386-555-0140', service: 'Land Clearing', propertyLocation: '32720', message: 'Can you quote from our sample designs for the pond area? No obligation, just pricing.' }, null],
  ['company field names web design, cold marker in message', { name: 'Ed', company: 'Smith Web Design LLC', phone: '386-555-0141', service: 'Land Clearing', propertyLocation: '32720', message: 'Came across your truck on 17-92. Need 2 acres cleared.' }, null],
  ['pitch: build you a new site', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: 'I came across your company and can build you a new site this week.' }, WD],
  ['pitch: web site designer', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: "I'm a web site designer. Reply STOP to opt out." }, WD],
  ['pitch: I design websites', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: 'Hi, I design websites for contractors. Reach me on WhatsApp.' }, WD],
  ['pitch: sample website designs', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: 'I made sample website designs, no obligation.' }, WD],
  ['pitch: sample designs for your industry', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: "I'd be happy to show you sample designs for your industry, with no obligation of course." }, WD],
  ['pitch: website mock-ups', { name: 'P', email: 'p@gmail.com', phone: '', service: 'Other', propertyLocation: '', message: 'I came across your company and made website mock-ups for you.' }, WD],
], (p) => spamReason(p))

// Cross-site review, 7 Dec 2026: the old link regex took 3.5-9.7 s on a
// 150 KB crafted field. Every crafted input must finish in under 100 ms, for
// the link scan alone and for the whole filter.
console.log('\nTIMING  (150 KB crafted inputs, want < 100 ms each)')
{
  const N = 150_000
  const crafted = [
    ['a.a.a.a... then a digit', 'a.'.repeat(N / 2) + '1'],
    ['a-a-a-... then a dot', 'a-'.repeat(N / 2) + '.'],
    ['one long label', 'a'.repeat(N) + '.c'],
    ['dots only', '.'.repeat(N)],
    ['digits and spaces', '1 '.repeat(N / 2)],
    ['your your your ...', 'your '.repeat(N / 5)],
    ['link at the end of a padded field', 'x '.repeat(N / 2) + 'your-site-draft.com'],
  ]
  for (const [who, text] of crafted) {
    for (const [label, fn] of [
      ['hasSolicitorLink', () => hasSolicitorLink(text)],
      ['spamReason(message)', () => spamReason({ message: text, phone: text.slice(0, 5000), propertyLocation: text.slice(0, 5000) })],
    ]) {
      const t0 = performance.now(); fn(); const ms = performance.now() - t0
      const ok = ms < 100
      if (!ok) bad++
      console.log(`  ${ok ? 'ok  ' : '*** SLOW ***  '}${ms.toFixed(1).padStart(7)} ms  ${label.padEnd(20)} ${who}`)
    }
  }
}
// A link behind 60 KB of padding in its own field is still found (the
// scan reads as much as the route accepts).
{
  const r = spamReason({ message: 'x '.repeat(30_000) + 'see your-site-draft.com/p' })
  const ok = r === 'known solicitor link'
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(46)} link after 60 KB of padding in the same field`)
}
// A link in a short field still counts when another field is padded.
{
  const r = spamReason({ message: 'x '.repeat(80_000), service: 'see your-site-draft.com/p' })
  const ok = r === 'known solicitor link'
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(46)} padding one field does not hide a link in another`)
}

check('PHONE UNITS  (isNonUsPhone)', [
  ['empty', '', false], ['null', null, false], ['number type', 3865550100, false], ['garbage', 'call me', false],
  ['too short', '555-0100', false], ['zero', '0', false], ['all zeros placeholder', '000-000-0000', false], ['short 00 prefix', '0044 12', false], ['negative-looking', '-386', false],
  ['10 digits', '3865550100', false], ['11 digits leading 1', '1-386-555-0100', false],
  ['+1 NANP', '+1 (386) 555-0100', false], ['+44 UK', '+44 7911 123456', true], ['+41 Swiss', '+41 76 451 37 41', true],
  ['00 prefix foreign', '0043 660 1234567', true], ['011 prefix foreign', '011 44 7911 123456', true],
  ['001 prefix to a US number', '001 386 555 0100', false], ['011 1 to a US number', '011 1 386 555 0100', false],
  ['12 bare digits', '447911123456', true], ['11 digits not starting 1 (cannot tell)', '41764513741', false],
  ['+ alone', '+', false], ['+44 too short to tell', '+44 12', false],
  ['ext suffix', '(386) 555-0100 x12', false], ['US + foreign pair', '386-555-0100 / +44 7911 123456', false],
  ['two foreign numbers', '+41 76 451 37 41, +43 660 1234567', true],
  // From the code review: separators the splitter does not cut on.
  ['two US numbers, space only', '386-555-0100 386-555-0101', false],
  ['two US numbers, newline', '386-555-0100\n386-555-0101', false],
  ['two US numbers, ampersand', '386-555-0100 & 386-555-0101', false],
  ['US number with wife in parens', '386-555-0100 (wife 386-555-0101)', false],
  ['extension after a dash', '(386) 555-0100 - 204', false],
  ['ext: with colon', '386-555-0100 ext:12', false],
  ['stray plus on a 386 number', '+386 555 0100', false],
  ['stray plus with parens', '+(386) 555-0100', false],
  ['stray plus on a 407 number', '+407 555 0166', false],
  ['real Slovenian number (11 digits)', '+386 1 234 5678', true],
  ['Mexican mobile', '+52 55 1234 5678', true],
  ['12 bare digits with spaces (UK)', '44 7911 123456', true],
  // From the coordinator's cross-repo review.
  ['labelled foreign number', 'Tel: +41 76 451 37 41', true],
  ['labelled US number', 'Phone: (386) 555-0100', false],
  ['labelled +1 number', 'Mobile +1 386 555 0100', false],
], isNonUsPhone)

check('ADDRESS UNITS  (isNonUsAddress)', [
  ['Austria named', { propertyLocation: 'Vienna, Austria' }, true],
  ['Österreich', { address: 'Wien, Österreich' }, true],
  ['German street, German postcode before town', { address: 'Hauptstraße 5, 10115 Berlin' }, true],
  ['Germany with German postcode', { address: '10115 Berlin, Germany' }, true],
  ['Weg + number', { address: 'Birkenweg 4, Zürich' }, true],
  ['incomplete US address', { propertyLocation: '123 Main St Olathe' }, false],
  ['US address, Austria St with ZIP', { propertyLocation: '12 Austria St, DeLand, FL 32720' }, false],
  ['Mexico, MO 65265', { address: 'Mexico, MO 65265' }, false],
  ['Columbia, MO', { address: 'Columbia, MO' }, false],
  ['Lebanon, KS', { address: 'Lebanon, KS' }, false],
  ['Holland, MI', { address: 'Holland, MI' }, false],
  ['Jordan', { address: 'Jordan Lake Rd' }, false],
  ['England Ave', { propertyLocation: '220 England Ave' }, false],
  ['Poland Springs', { address: 'Poland Springs' }, false],
  ['country in message only', { message: 'I am from Germany', propertyLocation: '32720' }, false],
  ['locationContext is page-set, ignored', { locationContext: 'India' }, false],
  ['India in the city field', { city: 'Mumbai, India' }, true],
  ['Indiana is not India', { address: 'Gary, Indiana' }, false],
  ['Turkey Creek with no state', { propertyLocation: 'Little Turkey Creek' }, false],
  ['empty / non-string', { propertyLocation: '', address: 42 }, false],
  // From the code review: Florida streets and places with a country word.
  ['Turkey Oak Dr', { propertyLocation: '1234 Turkey Oak Dr, Deltona' }, false],
  ['India Palm Dr', { propertyLocation: 'India Palm Dr, Edgewater' }, false],
  ['Turkey Creek Rd', { propertyLocation: 'Turkey Creek Rd, Plant City' }, false],
  ['Holland Ave, Turkey Point', { propertyLocation: 'Holland Ave, Turkey Point' }, false],
  ['Ireland Farm Rd', { propertyLocation: 'Ireland Farm Rd, DeLand' }, false],
  ['Kenya Path', { propertyLocation: '10 Kenya Path, Deltona' }, false],
  // From the code review: foreign addresses the US-context test let through.
  ['Germany then DE', { address: 'Berlin, Germany, DE' }, true],
  ['India then IN', { address: 'Mumbai, India, IN' }, true],
  ['German street, postcode mid-field', { address: 'Musterstrasse 5, Berlin 10115, Germany' }, true],
  ['Paris 75001, France', { address: 'Paris 75001, France' }, true],
  ['Ireland then co', { address: 'Cork, Ireland, co' }, true],
  ['Mexico City', { propertyLocation: 'Mexico City' }, true],
  ['lowercase US state still counts', { propertyLocation: 'poland, oh' }, false],
  ['Delaware with ZIP still counts', { address: 'Delmar, DE 19940' }, false],
  ['Strasser Ln (German word only as a suffix)', { propertyLocation: '12 Strasser Ln, DeLand' }, false],
  ['Gassett Rd', { propertyLocation: 'Gassett Rd, Pierson' }, false],
  ['country only in company field', { company: 'England Land Co', propertyLocation: '32720' }, false],
], isNonUsAddress)

check('SOLICITOR LINK UNITS  (hasSolicitorLink)', [
  ['https link', 'see https://your-site-draft.com/x', true],
  ['bare host', 'your-site-draft.com/designs', true],
  ['subdomain', 'http://a.b.your-site-draft.com', true],
  ['lookalike host', 'https://not-your-site-draft.com', false],
  ['suffix trick', 'your-site-draft.com.evil.net', false],
  ['no links', 'Need 2 acres cleared', false],
], hasSolicitorLink)

check('NEW REASONS ARE HELD, NOT DROPPED  (isPitchReason)', [
  ['non-US phone', 'non-US phone', true], ['non-US address', 'non-US address', true],
  ['known solicitor link', 'known solicitor link', true], ['web design', WD, true],
  ['honeypot still not held', 'honeypot', false], ['out_of_area_zip still not held', 'out_of_area_zip', false],
], isPitchReason)

// Ordering: the existing blocks still win, and a pitch is held under its
// content reason rather than the phone.
check('ORDER AND REPLAY', [
  ['honeypot beats foreign phone', { [HONEYPOT_NAME]: 'x', phone: '+44 7911 123456' }, 'honeypot'],
  ['too fast beats foreign phone', { _elapsedMs: 500, phone: '+44 7911 123456' }, 'too_fast'],
  ['out-of-area zip beats foreign phone', { propertyLocation: '91360', phone: '+44 7911 123456' }, 'out_of_area_zip'],
  ['SEO pitch with foreign phone keeps offer_visibility', { phone: '+91 98765 43210', message: 'We specialize in local SEO and can get you on page one of Google.' }, 'offer_visibility'],
], (p) => spamReason(p))

// /join passes { geography: false }: a new arrival applying for a job with a
// home-country number is a hire, not a pitch. Content rules still apply there.
check('/JOIN (geography off)', [
  ['applicant with a Mexican mobile', { name: 'Jose', email: 'jose@gmail.com', phone: '+52 55 1234 5678', position: 'Equipment Operator', experience: '8 years forestry mulcher operator' }, null],
  ['applicant with a UK mobile and UK town', { name: 'Sam', email: 'sam@gmail.com', phone: '+44 7911 123456', city: 'Leeds, England', position: 'Operator', experience: '5 years' }, null],
  ['web-design pitch on /join is still held', { name: 'Lena', email: 'lena@gmail.com', phone: '+43 660 1234567', position: 'Other', experience: "I'm a web designer. I came across your company and made sample designs." }, WD],
], (p) => spamReason(p, { geography: false }))
// Same input twice in a row: no regex state carries between calls.
{
  const p = { propertyLocation: 'Vienna, Austria' }
  const a = spamReason(p), b = spamReason(p), c = spamReason({ propertyLocation: 'Vienna, Austria' })
  const ok = a === 'non-US address' && a === b && b === c
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(a).padEnd(46)} replayed three times, same answer`)
}

// Long runs of spaces cannot pin the phone or location check.
for (const [who, fn] of [['phone', (v) => isNonUsPhone(v)], ['location', (v) => isNonUsAddress({ propertyLocation: v })]]) {
  for (const n of [63000, 150000]) {
    const t0 = performance.now()
    fn('66062' + ' '.repeat(n) + 'x'); fn('386-555-0100' + ' '.repeat(n) + 'x'); fn('x 1 '.repeat(n / 4)); fn('\n '.repeat(n / 2) + 'x')
    const ms = performance.now() - t0
    const ok = ms < 200
    if (!ok) bad += 1
    console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${ms.toFixed(1)} ms  ${who}, ${n} padding`)
  }
}
// Label: an outside-US hold is not called a pitch; a foreign pitch still is.
for (const [r, want] of [
  ['non-US phone', '[Held: outside US]'], ['non-US address', '[Held: outside US]'],
  ['known solicitor link', '[Blocked: solicitation]'], ['anything else', '[Blocked: solicitation]'],
  [spamReason({ name: 'A', email: 'a@gmail.com', phone: '+41 76 451 37 41', message: "I'm a web designer and came across your company. No obligation.", _elapsedMs: 95000 }), '[Blocked: solicitation]'],
]) {
  const ok = heldLabel(r) === want && /sales pitch/.test(heldNote(r)) === want.startsWith('[Blocked')
  if (!ok) bad += 1
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${want}  <- ${r}`)
}

console.log(bad === 0 ? '\nall correct' : `\n${bad} WRONG`)
process.exit(bad === 0 ? 0 : 1)
