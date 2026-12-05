// Talks to the Jobpot helper running on this computer (helper/jobpot.mjs serve).
// VITE_HELPER_PORT is only set by the local preview (npm run dev:preview), so it talks to a separate test helper.
import { api } from '../api'

const HELPER_URL = `http://127.0.0.1:${import.meta.env.VITE_HELPER_PORT || 47821}`

export const HELPER_OFFLINE = import.meta.env.VITE_HELPER_PORT
  ? 'This preview needs its test helper. In your Jobpot folder, run: npm run preview:helper'
  : 'Jobpot needs its helper running on this computer. Open Terminal in your Jobpot folder and run: node helper/jobpot.mjs service install'

export class HelperOffline extends Error {
  constructor() {
    super('The Jobpot helper isn’t running on this computer.')
  }
}

type HelperAccess = { tickets: Array<{ connection: string; accountId: string; expiresAt: number; signature: string }> }
export const getHelperAccess = () => api<HelperAccess>('/helper/access')

async function localCall<T>(path: string, access: HelperAccess, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${HELPER_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'X-Jobpot-Access': JSON.stringify(access.tickets),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new HelperOffline()
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'The Jobpot helper hit a problem. Try again.')
  return data as T
}

async function call<T>(path: string, body?: unknown, permission?: HelperAccess): Promise<T> {
  const access = permission ?? await getHelperAccess()
  await checkConnection(access)
  return localCall<T>(path, access, body)
}

async function checkConnection(access: HelperAccess) {
  const ping = await localCall<{ version: number; accountId: string }>('/ping', access)
  if (ping.version !== 3 || !access.tickets.some(ticket => ticket.accountId === ping.accountId)) {
    throw new Error('Update the Jobpot helper before using this account. Run: node helper/jobpot.mjs service install')
  }
  return ping
}

export async function getComputerConnection() {
  return checkConnection(await getHelperAccess())
}

export async function helperOnline() {
  try {
    await getComputerConnection()
    return true
  } catch (error) {
    if (error instanceof HelperOffline) return false
    throw error
  }
}

export type ResumeFile = { name: string; type: string; base64: string }

export const openApplication = (url: string, resume: ResumeFile | null) => call('/apply', { url, resume })
export const saveTypedAnswers = () => call<{ saved: number }>('/answers', {})
export const readPosting = (url: string) => call<{ description: string }>('/posting', { url })
export const writeDocument = (documentId: string) => call(`/documents/${documentId}/generate`, {})
export const forgetComputer = (access: HelperAccess) => call('/forget', {}, access)

export async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export type GmailCheckResult = {
  emailsRead: number
  updates: number
  applicationsAdded?: number
  discoverySkipped?: number
  discoveryPending?: boolean
  discoveryUnavailable?: boolean
}

export type GmailStatus =
  | { connected: false }
  | {
      connected: true
      email: string
      lastCheckedAt: number | null
      lastResult: (GmailCheckResult & { unclear: number; aiRequests: number }) | null
    }

export const getGmailStatus = () => call<GmailStatus>('/gmail/status')
export const connectGmail = () => call<{ email: string }>('/gmail/connect', {})
export const checkGmail = () => call<GmailCheckResult>('/gmail/check', {})
export const disconnectGmail = () => call('/gmail/disconnect', {})
