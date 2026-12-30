// Invisible anti-spam for every public form. Standing Service Storm
// requirement; first shipped on welightkc 2026-07-27, ported here 2026-09-07.
//
// Two layers, neither of which a real user can see or interact with:
//
//   1. A honeypot field, hidden off-screen. Bots fill every field they find;
//      humans never fill this one.
//   2. A submit-timing trap. Bots post near-instantly; a human cannot type a
//      name and a phone number in under 2.5 seconds.
//
// Both run server-side BEFORE any email is sent, so junk never reaches Tyler
// and never burns a Resend send. Blocked submissions get a 200 so a bot cannot
// learn which layer caught it, and are logged so we can confirm the trap works.
//
// Deliberately NOT a friction CAPTCHA. Image puzzles cost real conversions on
// a lead form. If spam persists, escalate to Cloudflare Turnstile, which is
// also invisible to nearly every real user.

/** Deliberately meaningless, so no browser can match it to a stored value.
 *
 *  It used to be `company_website`, with a matching "Company website" label.
 *  On 19 Nov 2026 Chrome matched that to its organization field and autofilled
 *  "OCPS" for a real customer in Groveland, who was then blocked and never
 *  reached Tyler. He had spent five and a half minutes writing the message.
 *  `autoComplete="off"` was already set and Chrome ignored it, which it is
 *  entitled to do. A name that resembles no real field cannot be autofilled.
 *
 *  Bots do not need a plausible name to take the bait. They fill every input
 *  they find, which is the whole premise. */
export const HONEYPOT_NAME = 'hp_check_7f21'

/** The previous name, still rejected server-side. A page cached in someone's
 *  browser before this change posts the old key, and until those expire a bot
 *  on a stale page would otherwise sail through. Humans are safe from it now:
 *  nothing renders a field by this name any more, so only a bot scraping an
 *  old cached form can populate it. */
export const LEGACY_HONEYPOT_NAME = 'company_website'

/** Elapsed-time floor. A human filling even the shortest of these forms takes
 *  longer than this, so false positives are negligible. */
export const MIN_FILL_MS = 2500

/** Domains that have pitched a Service Storm client through a public form.
 *
 *  A sender rewords a message for free. Moving off the domain their own
 *  business runs on costs them something, and when they do move we add the new
 *  one here. Shared across every client site on purpose: these outfits work
 *  down a list. Trusted Virtual Team hit axeengineering.com five times between
 *  September and November 2026 and wewashkc.com once on 19 Nov. */
export const SOLICITOR_DOMAINS = [
  'automaxrevenue.com',
  'jmailservice.com',
  'trustedvirtualteam.com',
  'virtualteamexpert.com',
  'vasdirect.com',
  'vas4hire.com',
  'localcustomers.ai',
  'melottogroup.com',
  'measuredbid.com',
  'christmaslightsupplier.com',
  'ranksindia.com',
  'snplastics.com',
  'dinglin-tech.com',
  'anderson-columbia.org',
  'cienormend.com',
  'enapter-srl.com',
  'invincibldev.com',
  // Adriana Cukaj, cold web-design pitch to wewashkc.com on 6 Dec 2026
  // (Orbit #102101). Austrian address, Swiss phone.
  'adrianastudio.eu',
  // The four that reached Tyler in December 2026. Each is also caught on
  // content by the rules below; the domain is the cheap half, because An
  // Nguyen posted the same pitch twice and would have posted a third.
  'anfluencemarketing.com',   // An Nguyen, SEO pitch, 19 + 22 Dec
  'drvnweb.com',              // Cameron Grant / DRVN Media, site-speed pitch, 29 Dec
  'midnightvelocityhq.com',   // Jason Parrish, AI-receptionist pitch, 17 Dec
  'zenvobirdteam.com',        // Zenvobird, lead-monitoring SaaS, 8 Dec
]

/** Hosts that only ever appear in a pitch: the "here is a draft of your new
 *  site" links these senders paste into the message. Matched on any URL in any
 *  text field, so a sender who changes their email address but keeps the
 *  same mock-up service is still held. Shared across every client site. */
export const SOLICITOR_LINK_DOMAINS = [
  'your-site-draft.com',
]

/** Each entry is a different thing a sales pitch has to DO, not a phrase it
 *  happens to use. That is the whole point.
 *
 *  Phrase matching has now lost twice. On 10 Nov 2026 I blocked an agency on
 *  its wording; on 19 Nov the same sender returned with every phrase reworded.
 *  On 20 Nov Ian Crawford of automaxrevenue.com reached Tyler with a pitch
 *  containing no ranking claim, no mention of SEO, and no property location at
 *  all, so nothing we had could see it.
 *
 *  A pitch cannot drop these and still be a pitch. It must name itself as a
 *  supplier, it must talk about the recipient's business rather than a piece
 *  of land, it must state terms, and it must ask for the next step. A customer
 *  asking about their trees does none of it. */
const PITCH_SIGNALS: [string, RegExp][] = [
  // "My team and I help a handful of tree service companies..."
  //
  // The second half was added 29 Dec 2026: naming your own outfit as a
  // marketing agency. Jason Parrish introduced himself as "here with Midnight
  // Velocity, a full-service, AI-forward digital agency" and scored nothing,
  // because he never used a help/work-with verb. The qualifier words are what
  // keep a customer out: "we are a property management company" and "our
  // company does SEO for local shops" both still score zero.
  ['offers_service_to_businesses',
   /\b(i|we|my team|our team|our company)\b[^.!?\n]{0,40}\b(help|helps|helped|work with|partner with|speciali[sz](e[sd]?|ing) in)\b[^.!?\n]{0,70}\b(?<!your )(business(es)?|compan(y|ies)|contractors?|owners?|clients?|services|pros)\b[^.!?\n]{0,60}\b(rank(ing)?|seo|google|online|visib(le|ility)|found online|get found|more (customers?|leads?|calls?|jobs?|traffic)|marketing|web ?sites?|ads?|advertising)\b|\b(digital|marketing|seo|advertising|media|growth|web|creative|branding|full[- ]service)[^.!?\n]{0,25}\b(agency|agencies)\b[^.!?\n]{0,130}\b(seo|web ?site design|web design|google (reviews|ads|business)|ppc|social media|paid (ads|search)|content marketing|email marketing)\b/i],

  // Talks about the RECIPIENT's business as something to be improved.
  //
  // "calendar" and "schedule" were in this list and came straight back out: a
  // real customer wrote "can I get on your schedule for about an acre?" and
  // scored a point for it. Same for "reviews", "availability", "advice" and
  // "crew", which were never in it. The words left are ones a person hiring a
  // land clearing company has no reason to use.
  ['about_their_business',
   /\byour (business|company|pipeline|revenue|sales|marketing|online presence|brand|goals|offer)\b[^.!?\n]{0,60}\b(grow(ing|th)?|scal(e|ing)|more (leads?|customers?|calls?|jobs?|revenue|traffic|bookings?)|losing|missing out|left on the table|untapped|potential|stand out|outrank|ahead of)\b|\b(grow|grows|growing|scale|scaling|double|triple) (your )?(revenue|sales|pipeline|bookings?)\b/i],

  // Commercial terms the sender is offering TO the recipient.
  //
  // A bare "per month" was in here and came out: "what would you charge per
  // month to keep the back five acres bush hogged?" is a real recurring job,
  // and that is the kind of enquiry this site exists to collect.
  ['states_terms',
   /\b(retainers?|no results,? no charge|you only pay|pay only when|commission[- ]based|free trial|no upfront|risk[- ]free|try it free|no credit card required|per (user|seat))\b/i],

  // Selling leads, bookings or answering services.
  //
  // 29 Dec 2026: `book(ed|ing)?` could not see "books jobs onto your
  // calendar", which is the present tense every one of these writes. The
  // missed-call and text-back wording, lead response, and "discover new
  // customers" are added for the same reason: they are the product being
  // sold. A customer asking about their land has no customers or leads to
  // talk about, and never mentions a missed call.
  ['sells_leads_or_bookings',
   /\b(qualified (leads?|homeowners?|customers?|prospects?)|book(ing)?\s+(more\s+)?(jobs?|appointments?|calls?)|books? (more )?(jobs?|appointments?|calls?) (onto|into|straight (onto|into)|on to|on)|fill (your|their) (schedule|calendar)|appointment setting|24\/7 receptionist|virtual assistant|chasing leads|endless follow[- ]ups?|leads? slip|every missed call|missed[- ]call (text|automation|recovery|rescue)|texts? back (every|each|all|missed)|text[- ]back (system|service|automation|feature)|lead (generation|gen|response|flow|capture)|follow(s|ing)? up with (old |past |cold )?leads?|discover (new |potential |more )?customers?|people requesting your services)\b/i],

  // Asks for the next step, which an estimate request never does.
  //
  // 29 Dec 2026: the fixed "15-minute" lost to "grab a quick 15-min slot".
  // The length is now read as a number, but only when a call, chat, slot or
  // demo sits beside it, so "it's a 30 min drive from DeLand" is not a
  // signal.
  ['asks_for_a_meeting',
   /\b(calendly\.com|let me know if you'?re interested|if you'?re interested or not|would love to hear what your goals)\b|\b(grab|claim|snag)\b[^.!?\n]{0,30}\b\d{1,2}[- ]?min(ute)?s?\b|\b\d{1,2}[- ]?min(ute)?s?\b[^.!?\n]{0,25}\b(intro call|discovery call|demo)\b|\b(intro call|discovery call|demo)\b[^.!?\n]{0,25}\b\d{1,2}[- ]?min(ute)?s?\b/i],

  // Says outright that it is not an enquiry. Added 24 Nov 2026 after
  // "Porchlight Sites" pitched Tyler a replacement website and scored zero on
  // everything above. Its own second line was "quick note, this isn't a
  // service request". Nobody asking about their land says that.
  ['denies_being_an_enquiry',
   /\b((this|it)\s+(is\s*n[o']?t|isn'?t|ain'?t)[^.!?\n]{0,24}\bservice\s*(request|inquiry|enquiry|pitch)|not a service (request|pitch)|i'?m not (a|looking for a) customer)\b/i],

  // The opt-out footer that bulk senders are obliged to carry. A customer
  // asking for a quote has nothing to unsubscribe from.
  ['bulk_mail_footer',
   /\b(reply\s+stop|text\s+stop|never contact again|(to|click here to|link to) unsubscribe|unsubscribe (at any time|below|here|link)|opt[- ]?out of (future )?(emails?|messages?)|to stop (receiving|these))\b/i],

  // Offers to send the recipient a piece of analysis. Added 29 Dec 2026:
  // three of the four December escapes did this and nothing else matched it.
  // An audit, a teardown, a breakdown or a two-minute video of your own
  // website is the standard opener and the standard close. Somebody who wants
  // an acre cleared does not offer to send the contractor a report.
  ['offers_to_send_an_audit',
   /\b(send(ing)?|shoot(ing)?|share|sharing|put together|record(ing)?|drop)\b[^.!?\n]{0,50}\b(seo (report|audit)|(web ?site|marketing|google|page[- ]speed) audit|web ?site (analysis|teardown|tear[- ]down)|loom\.com|loom video)\b|\b(send(ing)?|shoot(ing)?|share|sharing|put together|record(ing)?|drop)\b[^.!?\n]{0,50}\b(video|breakdown|walkthrough|analysis|report|rundown|audit)\b[^.!?\n]{0,25}\b((of|on|for) your (web ?site|home ?page|landing page|listing|google|rankings?)|of what (i|we) (spotted|found|noticed|saw)|showing (you )?(exactly )?how (i|we|it|this|that)\b[^.!?\n]{0,20}\b(would|will|could|can|d be|do|does)\b)/i],

  // Finds fault with the recipient's own website. Added 29 Dec 2026 after
  // Cameron Grant of DRVN Media reached Tyler with "your website ... the
  // homepage took about 8.7 seconds to start loading" and scored zero.
  //
  // "your website" on its own is NOT a signal and deliberately is not in
  // `about_their_business`: a real customer writes "your website says you do
  // stump grinding". It is the defect claim beside it that no customer makes.
  ['faults_your_website',
   /\byour (web ?site|home ?page|contact page|landing page|site)\b[^.!?\n]{0,60}\b(took|takes|load(s|ed|ing)?|scor(es|ed|ing)|rat(es|ed)|grade[sd]?|sits? at|comes? in at)\b[^.!?\n]{0,30}\b\d+(\.\d+)?\s*(seconds?|secs?\b|ms\b|\/\s?100|out of 100|%)/i],

  // Sells a subscription or a piece of software. Added 29 Dec 2026 after
  // Zenvobird pitched a lead-monitoring SaaS ("Plans start at just $20/month.
  // Try it free for 7 days.") and scored zero on everything.
  //
  // The "our system/platform" half needs a software verb after it, because
  // "our system floods every winter and does not drain" is a real drainage
  // customer and is in the regression set for exactly this reason.
  ['sells_software_or_a_subscription',
   /\bour (system|platform|software|tool|app|dashboard|ai)\b[^.!?\n]{0,40}\b(monitors?|tracks?|scans?|generates?|integrates?)\b[^.!?\n]{0,45}\b(web ?sites?|forums?|communities|message boards?|listings?|reviews?|leads?|opportunit(y|ies)|competitors?|the web|online|social media|keywords?|rankings?|search)\b/i],

  // Offering to build or show the recipient a website. This is the shape of
  // the agency pitch that worries us most, because it is a direct competitor
  // reaching our client through the site we built.
  ['offers_a_website',
   /\b(built?|build|put together|made|created|designed|mocked up|whipped up)\b[^.!?\n]{0,40}\b(new |phone[- ]first |mobile[- ]first |mock[- ]?up|demo|preview|redesign)[^.!?\n]{0,20}\b(site|website|landing page|home ?page)\b[^.!?\n]{0,30}\bfor (you|your)\b|\b(site|website) (preview|mock ?up|redesign|refresh) for\b/i],
]

/** Orbit's own offer and visibility rules, copied verbatim so a pitch is judged
 *  the same way here as when Orbit files the held copy. A submission is a pitch
 *  only when BOTH match: an offer of marketing services AND talk of the
 *  recipient's search visibility. Either alone is a normal customer. */
export const PITCH_OFFER = /\b(seo|search engine optimi[sz]ation|local (seo|search)|digital marketing|marketing agency|web(site)? (design|development) (agency|services)|free,? (no[- ]obligation )?(seo |website |site )?(audit|analysis|report)|(i|we) speciali[sz]e[sd]? in|(my|our) (team|agency|company|firm) (does|do|offers?|speciali[sz]es? in|helps?))\b/i
export const PITCH_RANKING = /\b(rank(s|ed|ing|ings)?|top (3|three|5|five|10|ten)\b|map pack|google (maps|business profile|visibility|search|listing)|first page|page (one|1) of google|spot #?\d+|buried|search (terms|results|visibility|engines?)|organic (traffic|search|leads)|online visibility|your competitors|(more|reclaim\w*|lost|that) (website )?traffic)\b/i

// ---------------------------------------------------------------------------
// Rules added 6 Dec 2026 (Orbit #102101). A cold web-design pitch reached
// Larry through wewashkc.com: it offered a new website and online booking,
// never mentioned rankings, and came from an Austrian address with a Swiss
// phone. Nothing above could see it. Every rule here HOLDS (Service Storm
// only), it never drops, so a false positive is a forward, not a lost job.
// ---------------------------------------------------------------------------

/** The held-email reason strings for the 6 Dec rules. */
export const REASON_NON_US_PHONE = 'non-US phone'
export const REASON_NON_US_ADDRESS = 'non-US address'
export const REASON_SOLICITOR_LINK = 'known solicitor link'
export const REASON_WEB_DESIGN = 'offers web design and reads as cold outreach'

/** Classifies ONE phone number. 'us' covers all of NANP (+1), which includes
 *  Canada and the Caribbean on purpose: snowbirds own land here. 'foreign' is
 *  only returned when the number says so outright; anything too short, too
 *  odd or empty is 'unknown' and is never held for. */
function classifyOnePhone(raw: string): 'us' | 'foreign' | 'unknown' {
  // "(386) 555-0100 ext 12" must not read as a 13-digit foreign number.
  const noExt = raw.replace(/\s*(?:ext\.?|extension|x|#)\s*[:.-]?\s*\d+\s*$/i, '')
  // Drop a leading label ("Tel: +41 ...", "cell - 386...") so the + is seen.
  const trimmed = noExt.replace(/^[^\d+(]+/, '').trim()
  const plus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return 'unknown'
  if (plus) {
    if (digits.startsWith('1')) return digits.length >= 11 ? 'us' : 'unknown'
    // "+386 555 0100" is a DeLand number with a stray plus, not Slovenia.
    // Ten digits shaped like NANP (area code and exchange both start 2-9)
    // cannot be told apart, so it is never held.
    if (NANP_TEN.test(digits)) return 'unknown'
    return digits.length >= 7 ? 'foreign' : 'unknown'
  }
  // Exactly ten digits is a US number however it starts. This comes before
  // the dial-out check so "000-000-0000", the placeholder our own test
  // submissions use, is not read as a 00 prefix.
  if (digits.length === 10) return 'us'
  // International dial-out prefix: 00 (Europe and most of the world) or 011
  // (from inside NANP). "001 386 ..." / "011 1 ..." is a US number written by
  // someone abroad, so the country code after the prefix decides.
  const intl = digits.match(/^(?:011|00)(\d+)$/)
  if (intl) {
    const rest = intl[1]
    if (rest.startsWith('1')) return rest.length === 11 ? 'us' : 'unknown'
    return rest.length >= 7 ? 'foreign' : 'unknown'
  }
  if (digits.length === 11 && digits.startsWith('1')) return 'us'
  if (digits.length > 11) {
    // Two US numbers, or a number and an extension, that the splitter could
    // not separate ("386-555-0100 386-555-0101", "(386) 555-0100 - 204").
    // A US-shaped number standing on its own inside the field means a local.
    if (NANP_IN_TEXT.test(trimmed)) return 'us'
    return 'foreign'
  }
  return 'unknown'
}

const NANP_TEN = /^[2-9]\d{2}[2-9]\d{6}$/
const NANP_IN_TEXT = /(?<![\d+])(?:1[\s.-]?)?\(?[2-9]\d{2}\)?[\s.-]?[2-9]\d{2}[\s.-]?\d{4}(?!\d)/

/** True only when the phone field is clearly outside the US/NANP.
 *
 *  A customer sometimes types two numbers ("386-555-0100 or 386-555-0101").
 *  Joined, that is twenty digits and would look foreign, so the field is split
 *  first. It is foreign only when at least one number is clearly foreign and
 *  none is US: someone who gives a Florida number as well is a local. */
export function isNonUsPhone(phone: unknown): boolean {
  if (typeof phone !== 'string' || !phone.trim()) return false
  // Runs of spaces are collapsed first: patterns that rescan a long run from
  // every position took seconds on a padded field.
  const parts = phone
    .replace(/[^\S\n]+/g, ' ')
    .slice(0, 500)
    .split(/[,;/|&\n]|\b(?:or|and|cell|mobile|home|work|office|wife|husband)\b/i)
    .map((p) => p.trim())
    .filter((p) => /\d/.test(p))
  if (!parts.length) return false
  const kinds = parts.map(classifyOnePhone)
  return kinds.includes('foreign') && !kinds.includes('us')
}

/** Countries that have sent us pitches or are where these outfits work from.
 *  Curated, not exhaustive: the point is a sender who writes their real
 *  address, not a geography test. "Georgia", "Jordan", "Lebanon", "Holland"
 *  and "Columbia" are deliberately absent because they are US places. */
const FOREIGN_COUNTRY = /(?<![\p{L}\p{N}])(austria|österreich|osterreich|germany|deutschland|switzerland|schweiz|suisse|united kingdom|england|scotland|ireland|france|italy|italia|spain|españa|espana|netherlands|belgium|poland|romania|albania|kosovo|serbia|croatia|bosnia|ukraine|russia|turkey|türkiye|turkiye|india|pakistan|bangladesh|sri lanka|nepal|philippines|vietnam|indonesia|malaysia|nigeria|kenya|ghana|egypt|morocco|uae|dubai|australia|new zealand|brazil|argentina|mexico|colombia)(?![\p{L}\p{N}])/giu

/** A word right after the country name that turns it into a US street or
 *  town: "Ireland Rd", "England Ave", "Mexico Beach" (Bay County, FL), "Poland
 *  Springs". */
const PLACE_SUFFIX = /^\s+(st|street|rd|road|ave|avenue|dr|drive|ln|lane|blvd|boulevard|way|ct|court|cir|circle|pl|place|ter|terrace|trl|trail|hwy|highway|pkwy|parkway|loop|run|path|row|beach|springs?|lake|park|heights|village|county|township|twp|oaks?|creek|palms?|point|farms?|hills?|ridge|grove|trace|cove|island|bay|bluff|landing|hollow|woods?|glen|crossing|estates|acres|pines?|pond|swamp|branch)\b/i
// "city" is deliberately NOT in that list: "Mexico City" is not a US town.

/** A word right before it that does the same: "New Mexico", "New England",
 *  "Little Turkey Creek". */
const PLACE_PREFIX = /\b(new|little|lake|mount|mt|port|east|west|north|south)\s+$/i

const US_STATE_NAMES = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|usa|united states)\b/i

/** A state abbreviation in the position an address puts it: after a comma or
 *  space, and followed by a ZIP, a comma or the end. Case-insensitive because
 *  people type "deland fl"; the position rule is what keeps "in" and "or" in
 *  ordinary words from matching. */
const US_STATE_ABBR = /(?:^|[\s,])(al|ak|az|ar|ca|co|ct|de|dc|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)\.?(?=\s*(?:\d{5}\b|,|$))/gim

/** State abbreviations that are also the ISO code of a listed country (DE
 *  Germany, IN India, AL Albania, AR Argentina, CO Colombia, ID Indonesia, MA
 *  Morocco). "Berlin, Germany, DE" must not read as Delaware, so these only
 *  count as US when a ZIP follows them. */
const ISO_COLLISION = new Set(['de', 'in', 'al', 'ar', 'co', 'id', 'ma'])

/** A 5-digit ZIP where a US address puts it: at the very end, or before
 *  "USA". European postcodes sit before or after the town and are followed by
 *  more text ("Paris 75001, France", "10115 Berlin"), so they do not count. */
const US_ZIP = /\b\d{5}(?:-\d{4})?\s*(?:,?\s*(?:usa|us|united states)\.?)?\s*$/i

/** German, Austrian and Swiss street words, attached ("Steinfeldgasse") or
 *  separate ("Haupt Strasse"). "weg" and "platz" need a house number after
 *  them so an English word ending in -weg cannot match by accident. */
const DACH_STREET = /(strasse|straße|gasse)\b|(weg|platz)\s+\d/i

function hasUsContext(field: string): boolean {
  if (US_STATE_NAMES.test(field) || US_ZIP.test(field)) return true
  for (const m of field.matchAll(US_STATE_ABBR)) {
    const abbr = m[1].toLowerCase()
    const followedByZip = /^\.?\s*\d{5}\b/.test(field.slice((m.index ?? 0) + m[0].length))
    if (followedByZip || !ISO_COLLISION.has(abbr)) return true
  }
  return false
}

/** True when an address-type field names a foreign country, or is written as
 *  a German-style street with no US ZIP.
 *
 *  Only fields that ASK for an address are read (propertyLocation here). The
 *  message box is left alone on purpose: "we just moved over from England and
 *  need two acres cleared in Pierson" is a customer, and this is Florida.
 *
 *  "123 Main St DeLand" with no state or ZIP must pass, and does: it names no
 *  country and has no German street word. */
export function isNonUsAddress(data: Record<string, unknown>): boolean {
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string' || !value.trim()) continue
    // locationContext is set by the page, not the visitor.
    if (key === 'locationContext' || !/(address|location|street|city|country)/i.test(key)) continue
    const field = value.replace(/\s+/g, ' ').trim().slice(0, 1000)
    const usContext = hasUsContext(field)
    if (!usContext) {
      for (const m of field.matchAll(FOREIGN_COUNTRY)) {
        const before = field.slice(0, m.index)
        const after = field.slice((m.index ?? 0) + m[0].length)
        if (PLACE_PREFIX.test(before) || PLACE_SUFFIX.test(after)) continue
        return true
      }
      if (DACH_STREET.test(field)) return true
    }
  }
  return false
}

/** Largest request body the form routes will parse, in characters. The
 *  longest real Hoag submission is well under 5 KB; 64 KB leaves room for a
 *  very long message and still keeps every regex below fast. */
export const MAX_BODY_CHARS = 64_000

/** Longest stretch of one field the link scan reads: the same as the body
 *  cap, so a link cannot be hidden behind padding in a body the route accepts.
 *  The regex below is linear, about 1 ms on 150 KB, so this is a backstop for
 *  callers that skip the route cap, not a speed fix. */
const LINK_SCAN_CAP = MAX_BODY_CHARS

/** True when the text links to a host on SOLICITOR_LINK_DOMAINS, with or
 *  without a scheme ("your-site-draft.com/designs-..." counts).
 *
 *  The lookbehind lets a host match start only where a host can start. Without
 *  it a crafted "a.a.a.a...1" field made the regex retry from every position:
 *  3.5 to 9.7 seconds on 150 KB (cross-site review, 7 Dec 2026). Each field is
 *  passed in separately and capped, so padding one box cannot push a link in
 *  another past the cap. */
export function hasSolicitorLink(text: string): boolean {
  const hosts = String(text ?? '')
    .slice(0, LINK_SCAN_CAP)
    .toLowerCase()
    .match(/(?<![a-z0-9.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?![a-z0-9-])/g)
  if (!hosts) return false
  return hosts.some((h) => SOLICITOR_LINK_DOMAINS.some((d) => h === d || h.endsWith('.' + d)))
}

/** The offer half of the web-design rule.
 *
 *  - "new website" needs "a" in front: "love your new website" is a customer
 *    being nice about the site we built, "help with a new website" is a pitch.
 *  - "web design" after your/our/my is talk ABOUT a site ("I came across your
 *    website design"), not an offer to make one.
 *  - "sample designs" and "mock-ups" only count when they are of a website or
 *    for the recipient's business: "can you quote from our sample designs" is
 *    a customer. */
export const WEB_OFFER = /\b(web ?(site )?(designer|developer)s?|(?<!\b(your|our|my) )web ?(site)? design|a new (web ?)?site|build (you|your business) a (new )?(web ?)?site|i (design|build) (web ?sites|sites)|redesign(ing)? (of )?your (web ?)?site|sample (web|web ?site|site) designs?|sample designs? (for|of) your (industry|business|company)|(web|web ?site|site) (design )?mock-?ups?|design mock-?ups? (of|for) your (web ?)?site|web ?site drafts?|landing page designs?)\b/i

/** The cold-outreach half. Neither half alone is enough. */
export const COLD_MARKER = /\b(came across (your|we)|unsubscribe|opt[- ]?out|no obligation|reply (with )?["“]?stop|reach me (on|via) whatsapp|whatsapp|(i['’]?m|i am) always looking for businesses|i was looking at your website|i noticed your website|your website (could|needs|is outdated|looks outdated))\b/i

/** Every text field of a submission joined together, trap fields and timing
 *  excluded, so a pitch typed into any box is seen. */
export function submissionText(data: Record<string, unknown>): string {
  return Object.entries(data)
    .filter(([k]) => k !== HONEYPOT_NAME && k !== LEGACY_HONEYPOT_NAME && !k.startsWith('_'))
    .map(([, v]) => (typeof v === 'string' ? v : ''))
    .filter(Boolean)
    .join('\n')
}

/** Reasons that mean "a salesperson, not a bot". These are HELD: mailed to
 *  Service Storm only, never to the client. Every other reason keeps the old
 *  behaviour (a blocked-submission notice to the tracking alias). */
const PITCH_REASONS = new Set([
  'solicitor_domain',
  'solicitation_pitch',
  'solicitation',
  'offer_visibility',
  REASON_SOLICITOR_LINK,
  REASON_WEB_DESIGN,
  REASON_NON_US_PHONE,
  REASON_NON_US_ADDRESS,
])

export function isPitchReason(reason: string | null | undefined): boolean {
  return Boolean(reason && PITCH_REASONS.has(reason))
}

/** The most text any one signal is scored over. hasSolicitorLink caps at
 *  20 000 and isNonUsPhone at 200; this had no cap at all, so the table ran
 *  over a whole multi-megabyte body and pushed the shared timing budget over.
 *  No pitch needs 20 000 characters to ask for a 15 minute call. */
export const PITCH_SCAN_LIMIT = 20_000

/** Returns the names of every pitch signal present in the message. */
export function pitchSignals(message: string): string[] {
  const text = String(message ?? '').slice(0, PITCH_SCAN_LIMIT)
  if (!text.trim()) return []
  return PITCH_SIGNALS.filter(([, re]) => re.test(text)).map(([name]) => name)
}

/** Two signals is a pitch.
 *
 *  Every real submission in scripts/check-antispam.mjs scores zero, including
 *  the ones that mention Google, reviews, and the customer's own company. One
 *  signal on its own is left alone, because a single phrase is exactly what a
 *  sender can reword, and a blocked customer costs Tyler a job. */
export const PITCH_THRESHOLD = 2

/** Returns a reason string when the submission looks automated, else null.
 *  Call this before validation and before any send. */
export function spamReason(
  data: Record<string, unknown>,
  /** The phone and address rules are for the estimate form. A job applicant
   *  on /join who just arrived and still has a home-country number is a hire,
   *  not a pitch, so that route turns them off. */
  opts: { geography?: boolean } = {},
): string | null {
  const honeypot = String(data[HONEYPOT_NAME] ?? '').trim()
  if (honeypot) return 'honeypot'
  const legacy = String(data[LEGACY_HONEYPOT_NAME] ?? '').trim()
  if (legacy) return 'honeypot_legacy'

  // Only judge timing when the client actually reported it. An older cached
  // page, or a submission that arrives without the field, must not be blocked
  // for it — that would silently drop real leads.
  const elapsed = Number(data._elapsedMs ?? 0)
  if (elapsed > 0 && elapsed < MIN_FILL_MS) return 'too_fast'

  // Layer 3, added 2026-11-10. Three submissions cleared the honeypot and the
  // timer between 29 Oct and 10 Nov and were filed as real leads, one of them
  // tagged Site Services, which is the service we are trying to prove demand
  // for. They are matched on the message body alone, because that is where
  // these two kinds give themselves away past any doubt. Every other field
  // they got right.
  //
  // Deliberately narrow. A missed spam costs Tyler ten seconds; a blocked
  // customer costs him a job. Anything caught here still copies to the
  // tracking alias, so a false positive is visible rather than silent.
  const message = String(data.message ?? '').trim()

  // A bot filling a date picker into the free-text box. Two arrived this way,
  // one of them dated in the future. No customer sends only a date.
  if (message && /^[0-9]{1,4}[-/][0-9]{1,2}[-/][0-9]{1,4}$/.test(message)) {
    return 'date_only_message'
  }

  // The property is in Florida. It is the only place this company works, and
  // the field asks for the PROPERTY's zip, so an out-of-state one is wrong
  // even when the person sending it lives elsewhere.
  //
  // This is the rule that actually holds. On 19 Nov 2026 the same sender that
  // got through on 29 Oct came back having reworded every phrase below, but
  // kept zip 91360 (Thousand Oaks, CA) and the same phone. Paraphrase beats
  // phrase matching; it does not move a property.
  //
  // Only applied to a bare five-digit number. The field accepts "Town or zip
  // code" and real people use it: "New Smyrna Beach" and
  // "119 Lake Winnemissett Dr., DeLand, FL 32724" both arrived as real leads
  // and neither is touched by this.
  const zip = String(data.propertyLocation ?? '').trim()
  if (/^\d{5}$/.test(zip)) {
    const n = Number(zip)
    // Florida is 32003-34997. Anything else is not a property he can work.
    if (n < 32003 || n > 34997) return 'out_of_area_zip'
  }

  // Layer 4, added 20 Nov 2026 after Ian Crawford of automaxrevenue.com
  // reached Tyler with a pitch that none of the rules above could see.
  const email = String(data.email ?? '').trim().toLowerCase()
  const at = email.lastIndexOf('@')
  if (at > -1) {
    const domain = email.slice(at + 1)
    if (SOLICITOR_DOMAINS.some((d) => domain === d || domain.endsWith('.' + d))) {
      return 'solicitor_domain'
    }
  }

  const everything = submissionText(data)

  // 6 Dec 2026: a sender who keeps the same mock-up host is held whatever
  // address they write from.
  if (Object.entries(data).some(([k, v]) => k !== HONEYPOT_NAME && k !== LEGACY_HONEYPOT_NAME && typeof v === 'string' && hasSolicitorLink(v))) {
    return REASON_SOLICITOR_LINK
  }

  if (PITCH_OFFER.test(everything) && PITCH_RANKING.test(everything)) {
    return 'offer_visibility'
  }

  // 6 Dec 2026: the web-design pitch that never mentions rankings. Both halves
  // are required: offering web design, and reading as cold outreach.
  // The company field is left out: "Smith Web Design LLC" is a customer's
  // employer, not an offer.
  const { company: _company, ...withoutCompany } = data
  void _company
  const webText = submissionText(withoutCompany)
  if (WEB_OFFER.test(webText) && COLD_MARKER.test(webText)) {
    return REASON_WEB_DESIGN
  }

  if (message && pitchSignals(message).length >= PITCH_THRESHOLD) {
    return 'solicitation_pitch'
  }

  // Agencies pitching SEO and web design through the contact form. Matched on
  // claims about the RECIPIENT's own search ranking, which a customer asking
  // about their land has no reason to write. Kept as a second net; the zip
  // rule above is the one that survives rewording.
  const pitch = [
    // Bare "SEO" used to be here and was replaced on 4 Dec 2026: a customer
    // writing "our company does SEO for local shops and we need new LED signs"
    // was held. SEO talk now needs a visibility claim as well (PITCH_OFFER and
    // PITCH_RANKING above), which a customer has no reason to add.
    /your (business|site|website|company) (should|could|will|can) (show up|rank|appear)/i,
    /(first page|top of|page one|rank(ing)? higher) (of|on|in) google/i,
    /\b(we can make that happen|want to see how easy|boost your (traffic|ranking))\b/i,
    // 29 Dec 2026: the sender has to be claiming it of THEMSELVES. Bare "SEO"
    // came out of this list on 4 Dec for the same reason, and the same case
    // reached it again: "I own a digital marketing agency that does SEO, but I
    // also own two strip malls" was held on the phrase alone.
    /\b(we are|we'?re|this is|here with|i am with|i'?m with)\s+(a\s+)?(full[- ]service\s+)?(digital marketing|web design) (services|agency|company)\b/i,
    /(show(ing)? up first|rank(ing)? first) (when|whenever|if) (someone|people|customers)/i,
    /\b(launch|run) (your )?campaigns?\b/i,
    /\bthat('s| is) what we (make happen|do)\b/i,
  ]
  if (message && pitch.some((re) => re.test(message))) return 'solicitation'

  // 6 Dec 2026. Last, so a message that is plainly a pitch is held under its
  // content reason, which tells whoever reads the held copy more. This company
  // works one corner of Florida; a number or a property address that says
  // outright it is abroad is held for a look, never dropped. A number or
  // address that is merely incomplete is not this rule's business.
  if (opts.geography !== false) {
    if (isNonUsPhone(data.phone)) return REASON_NON_US_PHONE
    if (isNonUsAddress(data)) return REASON_NON_US_ADDRESS
  }

  return null
}

/** True when the only thing wrong is geography: a phone or address outside the
 *  US. That may be a real overseas customer, so it must not be labelled a pitch. */
export function isOutsideUsReason(reason: string): boolean {
  return reason === 'non-US phone' || reason === 'non-US address'
}

/** True when the hold came from the scored signal table rather than a phrase
 *  rule or the sender's own domain. */
export function isSignalReason(reason: string): boolean {
  return reason === 'solicitation_pitch'
}

/** Subject prefix for a held lead. Orbit files "[Blocked" subjects as spam, so
 *  an outside-US hold deliberately starts differently and stays a visible lead.
 *
 *  29 Dec 2026: the signal table gets the same treatment, for the same reason.
 *  Two reviewers held twenty-nine ordinary buyers through it, so of every rule
 *  here it is the one most likely to be wrong - and it was getting the label
 *  least likely to be read. A domain on the solicitor list or a bulk-mail
 *  footer is a near-certainty and stays "[Blocked". */
export function heldLabel(reason: string): string {
  if (isOutsideUsReason(reason)) return '[Held: outside US]'
  if (isSignalReason(reason)) return '[Held: possible pitch]'
  return '[Blocked: solicitation]'
}

/** First line of the held email, read by whoever decides whether to forward it.
 *
 *  `signals` names which of them fired. Every other reason here says what it
 *  caught; this one used to say only "two or more signals", which told the
 *  reader nothing about whether to forward it. */
export function heldNote(reason: string, signals: string[] = []): string {
  if (isOutsideUsReason(reason)) {
    return `Held from the client: the phone or address looks to be outside the US (${reason}).`
      + ' Forward it to the client if this is a real customer.'
  }
  if (isSignalReason(reason)) {
    const which = signals.length ? signals.join(', ') : reason
    return `Held from the client: READ THIS ONE. It matched ${signals.length || 2} sales-pitch`
      + ` signals (${which}), which is a judgement call and gets it wrong on real customers.`
      + ' Forward it to the client unless it is plainly a pitch.'
  }
  return `Held from the client: flagged as a sales pitch (${reason}).`
    + ' Forward it to the client if this is a real customer.'
}

/** The signal names behind a signals hold, for the held email. Built here so
 *  the route does not have to know which fields are scored. */
export function pitchSignalsFor(data: Record<string, unknown>): string[] {
  return pitchSignals(String(data.message ?? ''))
}
