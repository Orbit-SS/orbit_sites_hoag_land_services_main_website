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

// ---------------------------------------------------------------------------
// DECEMBER 2026 ESCAPES (Orbit #102445). Four marketing pitches reached Tyler
// between 8 and 29 Dec. Every one scored 0 or 1 of the two signals needed.
//
// Each is replayed here on a NEUTRAL gmail address, because all four sender
// domains are now on SOLICITOR_DOMAINS and that would answer first and hide
// whether the content rules actually see them. The content is what has to
// hold, because the next one arrives from a domain we have never seen.
// ---------------------------------------------------------------------------
const ESCAPES = [
  ['An Nguyen, 19 + 22 Dec (SEO, top 3 guaranteed)', `Hi,

I noticed you're currently not showing up in the top 3 in Daytona Beach for tree services.

I help local businesses get into the top 3 Google results within 90 days - guaranteed.

Based on your local competition, I'm confident I can do the same for you.

Can I send a 2-minute video showing exactly how I'd do this for you?`, 'Daytona Beach'],

  ['Cameron Grant / DRVN Media, 29 Dec (site speed)', `Hi Hoag Land Services,

Noticed Hoag Land Services has 5.0 stars across 41 reviews in DeLand, which is a great sign. Looking through your website, I noticed the homepage took about 8.7 seconds to start loading. Happy to send over a quick 2-minute breakdown of what I spotted if you're open to it-just reply here.

Cameron
DRVN Media`, ''],

  ['Jason Parrish / Midnight Velocity, 17 Dec (AI front desk)', `Subject: Quick idea for Hoag Land Services
Hi - Jason Parrish here with Midnight Velocity, a full-service, AI-forward digital agency based in Richmond, VA (websites, local SEO, Google reviews, and 24/7 AI lead response). I noticed your contact page asks after-hours visitors to leave a message, with no instant reply or text-back. We install a 24/7 automated front desk that texts back every missed call and web inquiry in under 60 seconds, books jobs onto your calendar, and follows up with old leads. I'd be glad to send a free 2-minute custom audit - grab a quick 15-min slot at https://midnightvelocity.com/book/ or reach me at (804) 229-8931. If it's not a fit, just say so and I won't follow up. (Business inquiry, not a service request.)`, ''],

  ['Zenvobird, 8 Dec (lead-monitoring SaaS)', `Hi,

What if you could discover new customers, job openings and valuable opportunities without spending hours searching online?

Meet Zenvobird. Our system monitors your chosen websites, forums, communities and accessible online pages to find opportunities that match exactly what you're looking for.

Find people requesting your services, discover potential customers, track competitors or catch new job opportunities.

Every lead comes with screenshot proof and a direct link so you can take action.

* Monitor up to 100 links.
* Discover relevant leads automatically.
* Plans start at just $20/month.
* Try it free for 7 days.

Start here: https://start.zenvobird.com

You post the links. We watch them.`, ''],

  // Paraphrases. These senders reword and come back - that already happened
  // twice in November - so each escape is also replayed with the matched
  // phrases rewritten. A paraphrase that scores 1 is a rule that will lose
  // again next month.
  // Deliberately avoids every legacy phrase ("page one of google", "top 3",
  // "free audit") so it can only be caught by the signals added on 29 Dec.
  ['paraphrase: ranking pitch, no legacy phrase left in it', "Saw that you aren't in the map pack for Port Orange. We are a growth agency doing local SEO and Google Business for contractors. Happy to put together a complimentary rundown of what I found - want me to drop it over?", ''],
  ['paraphrase: site-speed pitch, reworded', "Hi there. Your home page takes 9.4 seconds to paint on mobile, and your contact page has no instant reply. I can record a short walkthrough of what I found - no obligation, just say the word.", ''],
  ['paraphrase: SaaS pitch, reworded', "Our platform scans the forums and boards in your area and alerts you the moment somebody asks for land clearing. Plans start from $29 a month and you can try it free for 14 days.", ''],
  ['paraphrase: British spelling, which neither old pattern could match', "Hello - we specialise in helping contractors win more work, and right now you are nowhere in the map pack for Port Orange. Happy to put together a complimentary rundown of what I found.", ''],
  ['paraphrase: receptionist pitch, reworded', "We are a lead-generation agency in Tampa. Our AI front desk texts back every missed call in under a minute and books jobs straight onto the calendar. Grab a 15 min intro and I'll send a free custom audit.", ''],
]
console.log('\nDECEMBER 2026 ESCAPES  (neutral sender domain; want: held as a pitch)')
for (const [who, message, propertyLocation] of ESCAPES) {
  const r = spamReason({ name: 'Sender', email: 'sender@gmail.com', phone: '(805) 754-0701', service: 'Site Services', message, propertyLocation })
  const n = pitchSignals(message).length
  const ok = Boolean(r) && isPitchReason(r)
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** LET THROUGH ***  '}${String(r).padEnd(22)} ${String(n).padStart(2)} signals  ${who}`)
  if (!ok) console.log(`          signals: ${pitchSignals(message).join(', ') || '(none)'}`)
}

// ---------------------------------------------------------------------------
// The other side of every rule added or widened on 29 Dec 2026. One row per
// branch, written as the thing a REAL customer says that comes closest to it.
// Each must score zero signals and be allowed. This is the half that matters:
// a missed pitch costs Tyler ten seconds, a blocked customer costs him a job.
// ---------------------------------------------------------------------------
const NEAR_MISSES = [
  // offers_service_to_businesses, new "marketing agency" half
  ['customer who works at an agency', 'I run a real estate agency and we have a 3 acre lot in Pierson that needs clearing before we list it.', '32180'],
  ['customer whose own firm is a marketing company', 'Our marketing company just bought the building on Woodland and the back lot is overgrown.', '32720'],
  // sells_leads_or_bookings, widened
  ['customer asking to be texted back', 'Please text back when you can, I missed your call earlier today.', '32130'],
  ['customer booking an appointment', 'I would like to book an appointment for an estimate on about two acres.', '32724'],
  // asks_for_a_meeting, minute widening
  ['customer giving a drive time', 'The property is about a 30 min drive from DeLand, is that too far for you?', '32190'],
  ['customer asking to chat', 'Do you have time to chat this week about taking down two pines?', '32763'],
  // offers_to_send_an_audit
  ['customer asking for a cost breakdown', 'Can you send me a breakdown of the cost before you start any work?', '32720'],
  ['customer offering photos', 'I can send over photos of the property if that helps you quote it.', '32130'],
  ['customer offering a video of the lot', 'Happy to send a video of the lot so you can see the slope.', '32724'],
  // faults_your_website
  ['customer quoting the website', 'Your website says you do stump grinding, is that right? I have four stumps.', '32763'],
  ['customer who already submitted once', 'I filled this out on your website earlier and nothing came through, so trying again.', '32130'],
  ['customer praising the website', 'Your website is great, found the Ocoee page straight away. Need about an acre cleared.', '34761'],
  // sells_software_or_a_subscription
  ['customer with a septic system', 'Our septic system backs up and the drain field needs to be found and dug out.', '32720'],
  ['customer asking about scheduling software', 'The app you use to schedule, does it send reminders? Last crew never turned up.', '32130'],
  // offers_service_to_businesses, the help/work-with half. Not changed on
  // 29 Dec - only the agency half above it was - but these rows pin it, since
  // one standing signal plus any new rule would reach the threshold. They
  // score 1, which is under the threshold by design; the tolerance is written
  // on the row so it cannot creep to two.
  ['subcontractor who helps local businesses', 'We help local businesses with their landscaping and need a sub for the clearing side.', '32763', 1],
  ['customer who helps contractors', 'I help contractors with their insurance and one of mine needs five acres mulched.', '32724', 1],

  // --- Found by the fresh-eyes review of the first draft, 29 Dec 2026. Every
  // one of these was HELD from Tyler by that draft. They are the reason the
  // middle group of each new rule is narrow, so they stay in the suite.
  //
  // Two signals is the threshold, so a row that trips one new rule can never
  // fail this suite. These trip two, or trip a path that needs none.
  ['customer whose own firm helps contractors, on a buried trail', 'We help local contractors with hauling. The old trail is buried and trucks cannot get in.', '32720', 1],
  ['business owner who wants more traffic to their storefront', 'I help small business owners in Deltona. We want more traffic to our storefront and the lot out front needs clearing.', '32725', 1],
  ['customer free for three days who wants a five minute call', "I'm free for 3 days next week, give me a call, 5 min is all I need.", '32720'],
  ['customer talking about site plans', 'The plans start from the setback line, about 40 feet in.', '32763'],
  ['customer asking to meet in thirty minutes', 'Can you meet me at the property in 30 min?', '32130'],
  ['customer asking for a quick fifteen minute call', 'Could we do a quick 15 min call about the quote?', '32724'],
  ['customer sending a short video of the lot', 'I can send a short video of the lot so you can see the slope.', '32720'],
  ['customer recording a walkthrough of their property', 'Happy to record a short walkthrough of the property and send it over.', '32763'],
  ['customer whose second try after our site failed', 'Your website would not load so I could not send the short video of my lot.', '32130'],
  ['customer whose drainage system is clogged', 'The system automatically drains into the ditch out back and it is clogged.', '32720'],
  ['customer using a measuring tool', 'The tool I use to find the boundary says 3.2 acres.', '32724'],
  ['commercial landowner with customers on site', 'We get customers in and out all day and the entrance is overgrown.', '32763'],
  ['customer asking to be texted their earliest time', 'Just text back your earliest time.', '32130'],

  // --- Second fresh-eyes round, same day. Each of these was held by the
  // draft before it, and each one is why a rule below reads as an ACT the
  // sender performs rather than a STATE they happen to be in.
  ['customer booking a thirty minute visit after our site was slow', 'Your website was really slow to load on my phone so I am trying again. Can you book me in for a 30 min visit to look at the back acre?', '32720'],
  ['customer who runs a growth agency', 'I run a growth agency. Book a 30 min visit please', '32724'],
  ['marketing agency that owns the overgrown lot', 'We are a marketing agency off International Speedway and the back lot is overgrown. Can you book a 30 min site visit?', '32114'],
  ['customer whose form submission never came back', 'Your website form, which I filled out last Tuesday, never came back, and my internet is slow out here', '32130'],
  ['customer who says the homepage is slow', 'Your homepage is slow on mobile. Anyway, I need about two acres cleared.', '32763'],
  ['customer sending a video and a surveyor report', 'I can send a short video of the lot and a report from the surveyor', '32720'],
  ['customer asking for an audit of their trees', 'Can you send me an audit of the trees that need to come down on the property?', '32724'],
  ['customer who already booked other companies', 'I booked appointments with two other companies already, can you come look at the five acres too? Your website was down when I tried Monday and the home page is slow', '32130', 1],
  ['media agency owner asking what pricing starts at', 'Our media agency bought the lot next door. What does pricing start at, $2,000?', '32763'],

  // --- Found while porting these rules to axeengineering.com, which sells
  // drainage and stormwater reports and whose clients book consultations.
  // Both shapes are ordinary there and plausible here, so both are pinned.
  ['customer asking for a report showing how the work goes', 'Can you send me a report showing how the drainage will work on the north side?', '32720'],
  ['customer reserving a consultation slot', 'Can I reserve a 30 min slot to go over the plans with you?', '32724'],
  ['customer asking how we would do the job', 'Send me a report showing how you would clear it and what it costs.', '32763'],
  ['customer asking for a site analysis', 'Can you send me a site analysis for the parcel before we close?', '32724'],
  ['customer asking for a site audit', 'We need a site audit and a drainage report sent over for the permit.', '32720'],

  // --- Fourth fresh-eyes round, on the WeLightKC copy. The first finding was
  // the worst one yet: `about_their_business` matched the bare two-word
  // phrase "your business" / "your company", which is not an act a pitch
  // performs. It handed every message half the threshold for free, and seven
  // of seven plausible customer messages were held by it. These six rows are
  // those counterexamples, pinned so the rule cannot drift back.
  ['customer who cannot find the opening hours', 'Your business hours are not on the site. Are you open to a quick call tomorrow?', '32720', 1],
  ['customer asking about a maintenance retainer', 'Do you do a retainer for maintenance? Your company was recommended by our landscaper.', '32720', 1],
  ['HOA board asking for the insurance certificate', 'Our HOA board wants to book a call and see your company insurance certificate.', '32720', 1],
  ['property manager asking for a commercial rate', 'I am the property manager for three strip malls and I would like to quote your company rate for clearing behind them.', '32720', 1],
  ['homeowner who filmed the job for us', 'I took a quick video of the house. Your company was recommended to me.', '32720'],
  ['homeowner offering to send the footage over', 'Can I send it over? Your company was recommended to me.', '32720'],

  // --- Fifth round, run on the Cooler Door Parts and Precision CNC ports.
  // Both reviewers held ordinary buyers through the real production function
  // and between them found that EVERY rule below had a branch that was a
  // phrase rather than an act. Each row is the sentence that proved it.
  ['customer asking who handles sales', 'Who is your sales contact? I need about two acres cleared.', '32720'],
  ['customer asking if a price still stands', 'Is your offer of $450 an acre still good for the back lot?', '32720'],
  ['customer asking who handles marketing', 'Who is your marketing contact? I want to advertise on your trucks.', '32720'],
  ['customer giving a drive time in minutes', 'The 15 minute drive from DeLand is fine, can you come Tuesday?', '32720'],
  ['customer stating a budget range', 'Our budget is $5k-$8k for clearing the back five acres.', '32720'],
  ['customer whose own equipment tracks things', 'Our system tracks every load that leaves the property, so I need a ticket.', '32720'],
  ['customer whose own software makes paperwork', 'Our software generates the permit packet, so send the acreage.', '32720'],
  ['customer vetting our setup for a bid list', 'Can you send over a rundown of your setup - trucks, crew, insurance - before we add you?', '32720'],
  ['customer asking for a part by name', 'Can you send over the print for the wire loom bracket?', '32720'],
  ['customer who rebuilt their own site', 'We just built a new website and want the cleared lot to look right in the photos.', '32720'],
  ['customer coming off the newsletter', 'Please unsubscribe from future emails, I get three a week. Also your homepage takes 11 seconds to load.', '32720', 1],
  ['customer saying it is not a quote request', 'This is not a quote request, I just need to know if you clear palmetto. Can we hop on a call if you do?', '32720', 1],
  ['customer who could not check out', 'Your site scores 12 out of 100 on my phone and I could not finish the form. Open to a quick call so I can read you the details?', '32720', 1],
  ['customer who booked other contractors', 'I booked appointments with two other companies already, can you quote ours too?', '32720', 1],
  ['customer whose own firm is an agency and a store', 'I own a digital marketing agency that does SEO, but I also own two strip malls. Can we hop on a call about clearing behind them?', '32720', 1],

  // Two signals must never come out of one clause. Each of these pairs was a
  // single phrase scoring twice before this round.
  ['one clause: help + your business', 'We help your business grow.', '32720', 1],
  ['one clause: agency + lead response', 'Our digital agency does lead response.', '32720', 1],
  ['two innocent fields must not combine', 'our tool\ntracks every part', '32720'],

  // --- Third fresh-eyes round, same day, on the AXE copy of these rules. The
  // first one is the serious one: two signals that are meant to be
  // independent shared the words "business" and "marketing", so one phrase
  // reached the threshold on its own. No signal may overlap another's words.
  ['customer vetting us for a bid list', 'Can you send a rundown on your business - insurance, licensing, typical turnaround - before we add you to the bid list?', '32720', 1],
  ['customer asking for a report on our business', 'Can you send me a report on your business and what you charge', '32724', 1],
  ['customer with a lift station alarm', 'Our system alerts us when the lift station backs up. Does your business handle stormwater retrofits?', '32763', 1],
  ['customer with a high water detector', 'Our system detects high water in the vault. Your online presence says you do dam safety.', '32130', 1],
  ['customer who is not asking for a bid', 'I booked appointments with two other engineers. This is not a request for a bid, just a budget number.', '32720', 1],
  ['customer who built their own shop site', 'We built a new site for our shop. Does your business do grading permits?', '32724', 1],
  ['customer asking to come off our newsletter', 'Please unsubscribe me from the newsletter. Your business was recommended to me.', '32763', 1],
]
console.log('\nNEAR MISSES, 29 DEC RULES  (want: allowed, under the threshold)')
for (const [who, message, propertyLocation, allow = 0] of NEAR_MISSES) {
  const r = spamReason({ name: 'Real Customer', email: 'real@gmail.com', phone: '(386) 555-0100', service: 'Land Clearing', message, propertyLocation })
  const hits = pitchSignals(message)
  const ok = !r && hits.length <= allow
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** FALSE POSITIVE ***  '}${String(r ?? 'allowed').padEnd(22)} ${hits.length} signals  ${who}`)
  if (hits.length) console.log(`          signals: ${hits.join(', ')}`)
}

// The four domains added on 29 Dec, and the states around them: a subdomain
// must match, a lookalike must not, and the domain must beat the content so
// the held copy names the sender rather than a phrase.
console.log('\nDECEMBER SENDER DOMAINS')
for (const [who, email, want] of [
  ['anfluencemarketing.com', 'thienan@anfluencemarketing.com', 'solicitor_domain'],
  ['drvnweb.com', 'camerongrant@drvnweb.com', 'solicitor_domain'],
  ['midnightvelocityhq.com', 'jason@midnightvelocityhq.com', 'solicitor_domain'],
  ['zenvobirdteam.com', 'admin67012158@zenvobirdteam.com', 'solicitor_domain'],
  ['subdomain of a listed domain', 'x@mail.drvnweb.com', 'solicitor_domain'],
  ['lookalike that only ends in the words', 'x@notdrvnweb.com', null],
  ['lookalike with the name inside it', 'x@drvnweb.com.example.org', null],
]) {
  const r = spamReason({ email, message: 'Hello there, a quick question about the back acre.' })
  const ok = r === want
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(22)} ${who}`)
}

// Replay and ordering for the new rules: a trap still beats a pitch, the same
// input answers the same way twice, and an empty or amended message is safe.
console.log('\nNEW RULES: ORDER, REPLAY, EMPTY')
{
  const pitch = ESCAPES[2][1]
  const rows = [
    ['honeypot beats the new signals', { [HONEYPOT_NAME]: 'x', message: pitch }, 'honeypot'],
    ['too fast beats the new signals', { _elapsedMs: 900, message: pitch }, 'too_fast'],
    ['out-of-area zip beats the new signals', { propertyLocation: '91360', message: pitch }, 'out_of_area_zip'],
    ['empty message with the new rules live', { message: '', propertyLocation: '32720' }, null],
    ['message deleted down to one word', { message: 'audit', propertyLocation: '32720' }, null],
  ]
  for (const [who, payload, want] of rows) {
    const r = spamReason(payload)
    const ok = r === want
    if (!ok) bad++
    console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(r).padEnd(22)} ${who}`)
  }
  const a = pitchSignals(pitch).join(','), b = pitchSignals(pitch).join(',')
  const ok = a === b && a.split(',').length >= PITCH_THRESHOLD
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${a.split(',').length} signals, twice  no regex state carries between calls`)
}

// The new regexes are nested and run on a free-text box, so they get the same
// padding treatment as the link scan.
console.log('\nNEW RULES: TIMING  (150 KB crafted inputs, want < 200 ms)')
for (const [who, pad] of [
  ['your your your ...', 'your website '.repeat(11538)],
  ['send send send ...', 'send a free '.repeat(12500)],
  ['our system our system ...', 'our system '.repeat(13636)],
  ['digits and dashes', '15-min '.repeat(21428)],
]) {
  const t0 = performance.now()
  pitchSignals(pad)
  const ms = performance.now() - t0
  const ok = ms < 200
  if (!ok) bad++
  console.log(`  ${ok ? 'ok  ' : '*** TOO SLOW ***  '}${ms.toFixed(1)} ms  ${who}`)
}

// ---------------------------------------------------------------------------
// KNOWN GAPS. Pitches that still get through, written down rather than fixed,
// because every way of catching them that was tried held a real customer. A
// hold is mailed to Service Storm only, so a false positive here is a lead
// Tyler never sees; that is the more expensive mistake. Reported, never
// asserted - this block cannot fail the suite.
// A signals hold is the one most likely to be wrong, so it must NOT carry the
// "[Blocked" prefix Orbit files as spam, and the note must name which signals
// fired. Both reviewers on 29 Dec 2026 raised this: the rule that held
// twenty-nine real buyers was getting the label least likely to be read.
console.log('\nHELD LABEL: a signals hold has to be readable')
{
  const sig = 'solicitation_pitch'
  const names = ['faults_your_website', 'sells_software_or_a_subscription']
  const note = heldNote(sig, names)
  const rows = [
    ['label is not the spam-filed one', heldLabel(sig) === '[Held: possible pitch]'],
    ['label does not start with [Blocked', !heldLabel(sig).startsWith('[Blocked')],
    ['note names the first signal', note.includes('faults_your_website')],
    ['note names the second signal', note.includes('sells_software_or_a_subscription')],
    ['note tells the reader to forward it', /forward it to the client/i.test(note)],
    ['a domain hold is still [Blocked', heldLabel('solicitor_domain') === '[Blocked: solicitation]'],
    ['an outside-US hold is unchanged', heldLabel('non-US phone') === '[Held: outside US]'],
    ['no signal names still reads sensibly', /signals/.test(heldNote(sig))],
  ]
  for (const [who, ok] of rows) {
    if (!ok) bad += 1
    console.log(`  ${ok ? 'ok  ' : '*** WRONG ***  '}${String(ok).padEnd(22)} ${who}`)
  }
}

// ---------------------------------------------------------------------------
console.log('\nKNOWN GAPS  (still get through; reported, not asserted)')
for (const [who, message] of [
  ['short agency pitch that lists no services and quotes no figure', "We are a growth agency and we get contractors seen. Happy to put together a complimentary rundown of the gaps - want me to drop it over?"],
  ['site-speed pitch that writes the figure as a word', 'Your home page takes over nine seconds to paint on mobile. I can record a short walkthrough of what I found.'],
  ['agency that sells leads and nothing else, in one clause', 'We are a lead generation agency doing SEO.'],
  ['speed pitch reworded to say "the front page" instead of "your homepage"', 'Had a look through the site. The front page sat there for nearly nine seconds before anything appeared. Want a short clip of what I found?'],
  ['SaaS pitch reworded with no product noun and no figure', 'We watch the boards and groups you pick and surface the people who need what you sell. From twenty dollars a month, first week on us.'],
  ['asks to schedule rather than grab a short call', 'Can we schedule a quick 15 min call? I put nine contractors on page one of Google.'],
  ['event sponsorship request (Clayton Richey, 27 Dec)', 'We have a veteran event coming up here in Orlando and wanted to invite you out and see if you would be interested in sponsoring it potentially. You can find more info on our website. Bryan wanted me to reach out to you. Do you have time to chat this week?'],
]) {
  const r = spamReason({ name: 'S', email: 's@gmail.com', message })
  const n = pitchSignals(message).length
  console.log(`  gap ${String(r ?? 'allowed').padEnd(20)} ${n} signals  ${who}`)
}

console.log(bad === 0 ? '\nall correct' : `\n${bad} WRONG`)
process.exit(bad === 0 ? 0 : 1)
