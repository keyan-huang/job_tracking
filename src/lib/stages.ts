import type { AppStatus, ContactPurpose } from '../api'

export const STATUS_LABELS: Record<AppStatus | 'no_reply', string> = {
  saved: 'Saved',
  applied: 'Applied',
  in_review: 'In review',
  screen: 'Recruiter screen',
  assessment: 'Assessment',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  no_reply: 'No reply (30+ days)',
}

// Order a user can pick from, and the filter order on the dashboard.
export const EDITABLE: AppStatus[] = ['saved', 'applied', 'in_review', 'screen', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn']
export const PIPELINE: Array<AppStatus | 'no_reply'> = [...EDITABLE.slice(0, 7), 'no_reply', 'rejected', 'withdrawn']

// The stages on the progress track, from first step to last.
export const STAGES: AppStatus[] = ['applied', 'in_review', 'screen', 'assessment', 'interview', 'offer']
export const STAGE_SHORT: Record<string, string> = {
  applied: 'Applied',
  in_review: 'Review',
  screen: 'Screen',
  assessment: 'Assessment',
  interview: 'Interview',
  offer: 'Offer',
}

export const CONTACT_LABELS: Record<ContactPurpose, string> = {
  referral: 'Referral',
  recruiter: 'Recruiter',
  hiring_manager: 'Hiring manager',
  coffee_chat: 'Coffee chat',
  other: 'Other',
}

export const SOURCE_TEXT: Record<string, string> = {
  gmail: 'from email',
  manual: 'set by you',
  import: 'imported',
  added: 'added by you',
  apply: 'applied in Jobpot',
  legacy_import: 'imported from tracker',
}

export function formatDay(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// YYYY-MM-DD in the user's own time zone, for date inputs.
export function dayValue(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const isWebLink = (value: string) => /^https?:\/\//i.test(value)
