export type WorkType = 'remote' | 'hybrid' | 'onsite'

export type SelfIdKey = 'gender' | 'race' | 'veteran' | 'disability' | 'workAuthorized' | 'needsSponsorship'
export type SelfId = Partial<Record<SelfIdKey, string>>

export type Me = {
  user: { id: string; name: string; email: string }
  profile: {
    portfolioUrl: string
    linkedinUrl: string
    targetTitles: string[]
    targetLocations: string[]
    workTypes: WorkType[]
    summary: string
    summaryUpdatedAt: number | null
    selfId: SelfId
    aiConsent: boolean
  }
  resume: { fileName: string; size: number; uploadedAt: number; wordCount: number } | null
  linkedin: { fileName: string; uploadedAt: number; wordCount: number } | null
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type RequestOptions = { method?: string; json?: unknown; form?: FormData }

let activeAccountId: string | null = null
export function clearAccount() {
  activeAccountId = null
}

export async function api<T = { ok: true }>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (options.json || options.form ? 'POST' : 'GET'),
      headers: {
        ...(options.json ? { 'Content-Type': 'application/json' } : {}),
        ...(activeAccountId && path !== '/me' && !path.startsWith('/auth/') ? { 'X-Jobpot-Account': activeAccountId } : {}),
      },
      body: options.json ? JSON.stringify(options.json) : options.form,
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError("Couldn't reach Jobpot. Check your connection and try again.", 0)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(data.error ?? 'Something went wrong on our side. Try again.', response.status)
  }
  return data as T
}

export type HelperSettings = {
  searchTime: string
  timezone: string
  maxMinutes: number
  maxRequests: number | null
  maxJobs: number
  sites: string[]
  closestCutoff: number
  reachCutoff: number
}

export type HelperStatus = {
  devices: Array<{ name: string; connectedAt: number; lastUsedAt: number }>
  settings: HelperSettings | null
  lastRun: {
    id: string
    startedAt: number
    finishedAt: number
    status: 'completed' | 'time-limit' | 'request-limit' | 'failed'
    aiRequests: number | null
    jobsFound: number
  } | null
}

export type Tier = 'closest' | 'reach' | 'far'

export type Job = {
  id: string
  runId: string
  url: string
  title: string
  company: string
  location: string
  workType: 'remote' | 'hybrid' | 'onsite' | 'unknown'
  source: string
  applyUrl: string
  postedAt: string
  score: number
  reason: string
  foundAt: number
  appliedAt: number | null
  hasDescription: boolean
  tier: Tier
}

export type DocKind = 'resume' | 'cover_letter' | 'outreach'

export type DocSummary = {
  id: string
  jobId: string
  kind: DocKind
  status: 'pending' | 'ready' | 'failed'
  error: string
  gmailDraftId?: string | null
  updatedAt: number
}

export type SavedAnswer = { key: string; question: string; answer: string; updatedAt: number }

export const getMe = async () => {
  const me = await api<Me>('/me')
  activeAccountId = me.user.id
  return me
}
export const getHelperStatus = () => api<HelperStatus>('/helper/status')
export const getJobs = () => api<{ jobs: Job[]; cutoffs: { closest: number; reach: number } }>('/jobs')
export const getDocuments = () => api<{ documents: DocSummary[] }>('/documents')
export const getDocument = (id: string) => api<DocSummary & { content: string }>(`/documents/${id}`)
export const getAnswers = () => api<{ answers: SavedAnswer[] }>('/answers')

export type AppStatus = 'saved' | 'applied' | 'in_review' | 'screen' | 'assessment' | 'interview' | 'offer' | 'rejected' | 'withdrawn'
export type JobOrigin = 'search' | 'manual' | 'import' | 'email'
export type UpdateSource = 'gmail' | 'manual' | 'import' | 'legacy_import'

export type AppliedJob = {
  id: string
  title: string
  company: string
  location: string
  url: string
  source: string
  origin: JobOrigin
  score: number | null
  appliedAt: number | null
  appliedDateUnknown: boolean
  lastContactAt: number | null
  status: AppStatus
  displayStatus: AppStatus | 'no_reply'
  statusAt: number | null
  furthest: AppStatus
  needsReview: boolean
  suggestedStatus: AppStatus | null
  salary: string
  label: string
  starred: boolean
  updatedAt: number
  lastUpdate: { source: UpdateSource; quote: string; subject: string; emailDate: number | null } | null
}

export const getApplied = () => api<{ jobs: AppliedJob[] }>('/applied')

export type ContactPurpose = 'referral' | 'recruiter' | 'hiring_manager' | 'coffee_chat' | 'other'
export type JobContact = { id: string; name: string; value: string; purpose: ContactPurpose; createdAt: number }

export type JobDetails = {
  id: string
  title: string
  company: string
  location: string
  url: string
  applyUrl: string
  source: string
  origin: JobOrigin
  score: number | null
  reason: string
  appliedAt: number | null
  appliedDateUnknown: boolean
  lastContactAt: number | null
  status: AppStatus
  description: string
  notes: string
  salary: string
  label: string
  starred: boolean
  contacts: JobContact[]
  history: Array<{ status: AppStatus; source: UpdateSource | 'added'; at: number; subject: string; quote: string; unsure: boolean; dateUnknown: boolean }>
  submission: Submission | null
}

// What was sent with an application, saved when the user confirmed they applied.
export type Submission = {
  submittedAt: number
  resumeSource: 'tailored' | 'uploaded' | 'unknown'
  resumeName: string
  resumeText: string
  resumeVersionAt: number | null
  description: string
  descriptionSource: 'job' | 'posting' | ''
}

export const getJobDetails = (id: string) => api<JobDetails>(`/jobs/${id}/details`)

export type ApplicationDraft = {
  company: string
  title: string
  location?: string
  url?: string
  status?: string
  appliedAt?: string
  salary?: string
  label?: string
  notes?: string
  description?: string
}

export type ImportResult = {
  row: number
  verdict: 'new' | 'duplicate' | 'possible_duplicate' | 'invalid'
  message: string
  company: string
  title: string
  status: AppStatus | null
}

export type Evidence = 'shown' | 'partly' | 'missing'
export type GapType = 'hard' | 'soft' | 'seniority' | 'field'

export type ReportFact = {
  jobId: string
  level: 'entry' | 'mid' | 'senior' | 'staff' | 'manager' | null
  yearsAsked: number | null
  field: string
  requirements: Array<{ name: string; type: GapType; required: boolean; resume: Evidence; linkedin: Evidence | null; portfolio: Evidence | null }>
  likelyGap: GapType | 'unclear' | null
}

export type ProfileSource = {
  score: number | null
  targetTitle: boolean
  topSkills: number | null
  results: number | null
  topGapEvidence: string
  datesMatch: boolean
}

export type FixItem = {
  kind: 'targeting' | 'project' | 'profile' | 'linkedin_keywords'
  title: string
  what: string
  size: string
  why: string
  keywords?: Array<{ name: string; count: number | null; where: string[]; status: 'ready' | 'after_project' }>
  alreadyOnLinkedin?: Array<{ name: string; count: number | null }>
  headline?: string
}

// The Insight report the helper writes (see the jobpot-insights skill). Charts are computed on the page from `facts`.
export type InsightReport = {
  version: 2
  userYears: number | null
  verdict: string
  summary: string
  findings: Array<{ type: string; text: string; confidence: 'confirmed' | 'likely' | 'unknown' }>
  facts: ReportFact[]
  profile: {
    sources: { resume: ProfileSource | null; linkedin: ProfileSource | null; portfolio: ProfileSource | null }
    missing: Array<'linkedin' | 'portfolio'>
    checklist: Array<{ ok: boolean; text: string }>
  }
  peers: {
    people: number
    companies: number
    typicalYears: { low: number | null; high: number | null } | null
    missingProjects: Array<{ name: string; detail: string; count: number | null; you: string }>
    missingSkills: Array<{ name: string; type: 'hard' | 'soft'; count: number | null; you: string }>
    matches: Array<{ name: string; count: number | null }>
    note: string
  } | null
  market: {
    pay: Array<{ level: string; low: number; high: number; years: string; source: string; location: string }>
    quotes: Array<{ text: string; source: string; age: string; url: string }>
    notRead: string[]
  } | null
  fixFirst: FixItem[]
  notEnoughData: string[]
}

export type ReportApplication = {
  id: string
  title: string
  company: string
  url: string
  group: 'forward' | 'stopped' | 'waiting'
  outcome: 'forward' | 'rejected' | 'no_reply' | 'waiting'
  furthest: AppStatus
  appliedAt: number | null
  postedAt: string
  score: number | null
  tailored: boolean
}

export type Insights = {
  status: 'none' | 'queued' | 'pending' | 'ready' | 'failed'
  error: string
  updatedAt: number | null
  // Reports from before the redesign have a different shape and are treated as missing.
  content: InsightReport | Record<string, unknown> | null
  applications: ReportApplication[]
  newSinceReport: number
}

export const getInsights = () => api<Insights>('/insights')

export type UsageKind = 'search' | 'resume' | 'cover_letter' | 'outreach' | 'insights' | 'gmail'
export type UsageEntry = { kind: UsageKind; aiRequests: number; at: number }

export const getUsage = () => api<{ entries: UsageEntry[] }>('/usage')
