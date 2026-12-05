import type { AppStatus, Evidence, GapType, InsightReport, ReportApplication } from '../api'

// Counts behind the Insight report's charts. They come from the applications (grouped by the server) and the
// per-job facts the AI extracted, never from numbers the AI wrote, so every chart adds up.

export const MIN_GROUP = 5
const DAY_MS = 24 * 60 * 60 * 1000
const STAGE_RANK: Record<AppStatus, number> = {
  saved: -1, applied: 0, in_review: 1, screen: 2, assessment: 3, interview: 4, offer: 5, rejected: 6, withdrawn: 7,
}

export function isReport(content: unknown): content is InsightReport {
  return Boolean(content) && (content as InsightReport).version === 2 && Array.isArray((content as InsightReport).facts)
}

export const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0)

export function groups(apps: ReportApplication[]) {
  const count = (outcome: ReportApplication['outcome']) => apps.filter((a) => a.outcome === outcome).length
  const forward = count('forward')
  const rejected = count('rejected')
  const noReply = count('no_reply')
  return { forward, rejected, noReply, stopped: rejected + noReply, waiting: count('waiting'), total: apps.length }
}

export function funnel(apps: ReportApplication[]) {
  const reached = (stage: AppStatus) => apps.filter((a) => STAGE_RANK[a.furthest] >= STAGE_RANK[stage]).length
  const g = groups(apps)
  return [
    { label: 'Applied', count: apps.length },
    { label: 'Heard back', count: g.forward + g.rejected },
    { label: 'Recruiter screen', count: reached('screen') },
    { label: 'Interview', count: reached('interview') },
    { label: 'Offer', count: reached('offer') },
  ]
}

export const interviews = (apps: ReportApplication[]) => apps.filter((a) => STAGE_RANK[a.furthest] >= STAGE_RANK.interview).length

export type GapKey = GapType | 'unclear'
export const GAP_LABELS: Record<GapKey, string> = {
  hard: 'Hard skills',
  seniority: 'Seniority',
  field: 'Field experience',
  soft: 'Soft skills',
  unclear: 'Unclear',
}

// The most likely gap for each stopped application, in a fixed order so colors stay the same.
export function gapMix(report: InsightReport, apps: ReportApplication[]) {
  const stopped = new Set(apps.filter((a) => a.group === 'stopped').map((a) => a.id))
  const counts: Record<GapKey, number> = { hard: 0, seniority: 0, field: 0, soft: 0, unclear: 0 }
  for (const f of report.facts) {
    if (stopped.has(f.jobId)) counts[f.likelyGap ?? 'unclear'] += 1
  }
  // Stopped applications the AI skipped count as unclear.
  const counted = Object.values(counts).reduce((a, b) => a + b, 0)
  counts.unclear += Math.max(0, stopped.size - counted)
  return { counts, total: stopped.size }
}

const BANDS = [
  { label: '0–2 years', min: 0, max: 2 },
  { label: '3–5 years', min: 3, max: 5 },
  { label: '6–8 years', min: 6, max: 8 },
  { label: '9+ years', min: 9, max: Infinity },
]

// How often applications moved forward, by the years of experience the job asked for.
export function yearBands(report: InsightReport, apps: ReportApplication[]) {
  const years = new Map(report.facts.map((f) => [f.jobId, f.yearsAsked]))
  const decided = apps.filter((a) => a.group !== 'waiting')
  return BANDS.map((band) => {
    const inBand = decided.filter((a) => {
      const y = years.get(a.id)
      return y != null && y >= band.min && y <= band.max
    })
    const forward = inBand.filter((a) => a.group === 'forward').length
    const you = report.userYears != null && report.userYears >= band.min && report.userYears <= band.max
    return { label: band.label, jobs: inBand.length, forward, rate: pct(forward, inBand.length), you }
  })
}

export function sixPlusShare(report: InsightReport, apps: ReportApplication[]) {
  const years = new Map(report.facts.map((f) => [f.jobId, f.yearsAsked]))
  return apps.filter((a) => (years.get(a.id) ?? -1) >= 6).length
}

// Traits compared between applications that moved forward and ones that stopped.
export function traits(report: InsightReport, apps: ReportApplication[]) {
  const years = new Map(report.facts.map((f) => [f.jobId, f.yearsAsked]))
  const fast = (a: ReportApplication) => {
    const posted = /^\d{4}-\d{2}-\d{2}/.test(a.postedAt) ? Date.parse(a.postedAt.slice(0, 10)) : NaN
    return a.appliedAt != null && !Number.isNaN(posted) && a.appliedAt - posted <= 3 * DAY_MS + DAY_MS / 2
  }
  const rows: Array<{ label: string; test: (a: ReportApplication) => boolean }> = [
    { label: 'Asked for 5 years or fewer', test: (a) => { const y = years.get(a.id); return y != null && y <= 5 } },
    { label: 'Sent a tailored résumé', test: (a) => a.tailored },
    { label: 'Applied within 3 days of posting', test: fast },
    { label: 'Fit score 75 or higher', test: (a) => (a.score ?? 0) >= 75 },
  ]
  const forward = apps.filter((a) => a.group === 'forward')
  const stopped = apps.filter((a) => a.group === 'stopped')
  return {
    forward: forward.length,
    stopped: stopped.length,
    rows: rows.map((r) => ({
      label: r.label,
      forward: pct(forward.filter(r.test).length, forward.length),
      stopped: pct(stopped.filter(r.test).length, stopped.length),
    })),
  }
}

function mode(values: Array<Evidence | null>): Evidence | null {
  const present = values.filter((v): v is Evidence => v != null)
  if (!present.length) return null
  const order: Evidence[] = ['shown', 'partly', 'missing']
  return order.reduce((best, v) => (present.filter((x) => x === v).length > present.filter((x) => x === best).length ? v : best), order[0])
}

// The most-asked hard and soft skills across every application, and where the user shows each.
export function topSkills(report: InsightReport, total: number, limit = 6) {
  const byName = new Map<string, { name: string; type: GapType; jobs: Set<string>; resume: Evidence[]; linkedin: Array<Evidence | null>; portfolio: Array<Evidence | null> }>()
  for (const f of report.facts) {
    for (const r of f.requirements) {
      if (r.type !== 'hard' && r.type !== 'soft') continue
      const key = r.name.toLowerCase()
      const entry = byName.get(key) ?? { name: r.name, type: r.type, jobs: new Set(), resume: [], linkedin: [], portfolio: [] }
      entry.jobs.add(f.jobId)
      entry.resume.push(r.resume)
      entry.linkedin.push(r.linkedin)
      entry.portfolio.push(r.portfolio)
      byName.set(key, entry)
    }
  }
  return [...byName.values()]
    .sort((a, b) => b.jobs.size - a.jobs.size)
    .slice(0, limit)
    .map((e) => ({
      name: e.name,
      type: e.type,
      count: e.jobs.size,
      share: pct(e.jobs.size, total),
      resume: mode(e.resume),
      linkedin: mode(e.linkedin),
      portfolio: mode(e.portfolio),
    }))
}
