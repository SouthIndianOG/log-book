import { db } from './schema'

/**
 * Normalises a label to Title-Case (e.g. "laparoscopic hysterectomy" -> "Laparoscopic Hysterectomy")
 */
export function toTitleCase(str: string): string {
  if (!str) return ''
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .split(' ')
    .map((word) => {
      // Preserve acronyms like LSCS, NVD, TIFFA, MTP, USG, D&C, MVA, PPH, ECV, LAVH, TLH, OCPs, PPIUCD, IUD, HPV, VIA, IUI
      if (/^(lscs|nvd|tifff?a|mtp|usg|d&c|mva|pph|ecv|lavh|tlh|ocps|ppiucd|iud|hpv|via|iui|hpe|gdm|nt|htn|dm|pih|pcos|tsh|hiv|ckd|ihd|rhd|sle|apla|dvt|uti|tb|cs|vd|ivf|icsi)$/i.test(word)) {
        return word.toUpperCase()
      }
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

export const SEED_PROCEDURES = {
  Obstetric: [
    'LSCS',
    'NVD',
    'Instrumental delivery (Vacuum)',
    'Instrumental delivery (Forceps)',
    'Breech delivery',
    'PPH management',
    'Manual removal of placenta',
    'Cervical encerclage',
    'ECV',
    'Hysterotomy',
  ],
  'Gynaecological – Laparoscopic': [
    'Laparoscopic hysterectomy (TLH)',
    'Laparoscopic hysterectomy (LAVH)',
    'Laparoscopic myomectomy',
    'Laparoscopic ovarian cystectomy',
    'Laparoscopic salpingectomy',
    'Laparoscopic salpingo-oophorectomy',
    'Laparoscopic adhesiolysis',
    'Diagnostic laparoscopy',
    'Laparoscopic endometriosis excision',
    'Laparoscopic pelvic floor repair',
  ],
  'Gynaecological – Open / Vaginal': [
    'Abdominal hysterectomy',
    'Abdominal myomectomy',
    'Hysteroscopy (diagnostic)',
    'Hysteroscopy (operative)',
    'D&C',
    'MVA',
    'Colposcopy',
    'Vulvectomy',
    'Anterior colporrhaphy',
    'Posterior colporrhaphy',
    'Fothergill repair',
    'Vaginal hysterectomy',
  ],
}

export const SEED_FACILITIES = ['GH Hadagali', 'V Care Hospital', 'Sai Hospital', 'Ananya Hospital']

export const SEED_COMORBIDITIES = [
  'Hypertension (HTN)',
  'Diabetes (DM)',
  'GDM',
  'Hypothyroidism',
  'Anaemia',
  'PIH / Pre-eclampsia',
  'Asthma',
  'Obesity',
  'PCOS',
  'Heart disease',
  'Epilepsy',
  'Previous abdominal surgery',
]

/**
 * Title-cases a facility name, keeping the acronym whitelist ("GH Hadagali"
 * stays as typed when it is already a known seed).
 */
export function normaliseFacility(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const seed = SEED_FACILITIES.find((f) => f.toLowerCase() === trimmed.toLowerCase())
  if (seed) return seed
  return toTitleCase(trimmed)
}

/**
 * Generic autocomplete: curated seeds first, then distinct values already in
 * the local DB (case-insensitively deduped), ranked prefix match first then by
 * usage count desc. `normalise` is applied to DB values so variants merge.
 */
export function buildAutocomplete(
  seeds: string[],
  dbValues: string[],
  query = '',
  normalise: (v: string) => string = toTitleCase,
): string[] {
  const counts = new Map<string, number>()
  const display = new Map<string, string>()
  for (const seed of seeds) {
    const key = seed.trim().toLowerCase()
    if (key && !display.has(key)) display.set(key, seed)
  }
  for (const raw of dbValues) {
    if (!raw || !raw.trim()) continue
    const formatted = normalise(raw)
    const key = formatted.toLowerCase()
    if (!display.has(key)) display.set(key, formatted)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const keys = Array.from(display.keys())
  const q = query.trim().toLowerCase()
  const matched = q ? keys.filter((k) => k.includes(q)) : keys
  const rank = (k: string) => (q && k.startsWith(q) ? 0 : 1)
  // Array.sort is stable, so seeds keep their curated order within a tie.
  matched.sort((a, b) => rank(a) - rank(b) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
  return matched.map((k) => display.get(k)!)
}

/** Facility names used anywhere in the app (cases, OPD log, payment tracker). */
export async function getAutocompleteFacilities(query = ''): Promise<string[]> {
  const [cases, opd, visits] = await Promise.all([
    db.cases.toArray(),
    db.opd_entries.toArray(),
    db.hospital_visits.toArray(),
  ])
  const values = [
    ...cases.map((c) => c.facility ?? ''),
    ...opd.map((o) => o.facility ?? ''),
    ...visits.map((v) => v.hospital),
  ]
  return buildAutocomplete(SEED_FACILITIES, values, query, normaliseFacility)
}

export async function getAutocompleteComorbidities(query = ''): Promise<string[]> {
  const cases = await db.cases.toArray()
  const values = cases.flatMap((c) => c.comorbidities ?? [])
  return buildAutocomplete(SEED_COMORBIDITIES, values, query)
}

export const SEED_REFERRAL_REASONS = [
  'Needs ICU care',
  'Needs NICU care',
  'Needs blood / blood products',
  'Needs specialist care',
  'Complicated case',
  'Patient request',
]

/** Higher centres cases were referred to before (no curated list - it grows from use). */
export async function getAutocompleteReferralCentres(query = ''): Promise<string[]> {
  const cases = await db.cases.toArray()
  return buildAutocomplete([], cases.map((c) => c.referred_to ?? ''), query, normaliseFacility)
}

export async function getAutocompleteReferralReasons(query = ''): Promise<string[]> {
  const cases = await db.cases.toArray()
  return buildAutocomplete(SEED_REFERRAL_REASONS, cases.map((c) => c.referral_reason ?? ''), query)
}

/**
 * Maps a typed procedure to one stored spelling: the curated seed spelling
 * when it matches case-insensitively ("lscs" -> "LSCS"), else title-case.
 */
export function canonicalProcedure(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ')
  if (!trimmed) return ''
  const lower = trimmed.toLowerCase()
  const seed = Object.values(SEED_PROCEDURES)
    .flat()
    .find((s) => s.toLowerCase() === lower)
  return seed ?? toTitleCase(trimmed)
}

/**
 * Merges seeded procedure list with case-insensitive unique entries from local DB `cases.procedure`.
 */
export async function getAutocompleteProcedures(query = ''): Promise<string[]> {
  const allSeedValues = Object.values(SEED_PROCEDURES).flat()
  const dbCases = await db.cases.toArray()

  // Case-insensitive deduplication using lowerCase key mapping
  const seenMap = new Map<string, string>()

  // 1. Add seeds first
  for (const seed of allSeedValues) {
    const key = seed.toLowerCase().trim()
    if (!seenMap.has(key)) {
      seenMap.set(key, seed)
    }
  }

  // 2. Add existing DB procedures
  for (const c of dbCases) {
    if (c.procedure && c.procedure.trim()) {
      const formatted = toTitleCase(c.procedure)
      const key = formatted.toLowerCase()
      if (!seenMap.has(key)) {
        seenMap.set(key, formatted)
      }
    }
  }

  const allDistinct = Array.from(seenMap.values())
  const q = query.trim().toLowerCase()
  if (!q) return allDistinct

  return allDistinct.filter((item) => item.toLowerCase().includes(q))
}
