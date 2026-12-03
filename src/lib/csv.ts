import type { ApplicationDraft } from '../api'

// Reads a CSV file (Excel, Google Sheets, or another tracker's export) into rows of text.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim()))
}

type Field = keyof ApplicationDraft

// Column names Jobpot recognizes, matched without caring about case, spaces, or punctuation.
const COLUMNS: Array<[Field, string[]]> = [
  ['company', ['company', 'company name', 'employer', 'organization']],
  ['title', ['title', 'job title', 'role', 'position', 'job']],
  ['location', ['location', 'city', 'place']],
  ['url', ['url', 'link', 'job link', 'job url', 'posting', 'posting url']],
  ['status', ['status', 'stage']],
  ['appliedAt', ['applied', 'applied date', 'date applied', 'application date', 'applied on', 'date']],
  ['salary', ['salary', 'pay', 'compensation', 'salary range']],
  ['label', ['label', 'industry', 'tag', 'category']],
  ['notes', ['notes', 'note', 'comments']],
  ['description', ['description', 'job description', 'jd']],
]

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z]+/g, ' ').trim()

export const COLUMN_HELP = 'company, title (or role), location, link, status, applied date, salary, label (or industry), notes, description'

export function readApplications(text: string): { drafts: ApplicationDraft[]; found: Field[]; error: string } {
  const [header, ...rows] = parseCsv(text)
  if (!header) return { drafts: [], found: [], error: 'The file is empty.' }
  const index = new Map<Field, number>()
  header.forEach((name, i) => {
    const key = normalize(name)
    const match = COLUMNS.find(([, names]) => names.includes(key))
    if (match && !index.has(match[0])) index.set(match[0], i)
  })
  if (!index.has('company') || !index.has('title')) {
    return { drafts: [], found: [...index.keys()], error: 'The first row needs column names, including Company and Title (or Role).' }
  }
  const drafts = rows.map((cells) => {
    const draft: Record<string, string> = {}
    for (const [field, i] of index) draft[field] = (cells[i] ?? '').trim()
    return draft as ApplicationDraft
  })
  return { drafts, found: [...index.keys()], error: drafts.length ? '' : 'The file has column names but no applications.' }
}
