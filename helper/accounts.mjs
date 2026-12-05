import { AsyncLocalStorage } from 'node:async_hooks'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const ROOT = path.resolve(process.env.JOBPOT_ROOT ?? process.env.JOBPOT_HOME ?? path.join(os.homedir(), '.jobpot'))
const context = new AsyncLocalStorage()
const hash = value => crypto.createHash('sha256').update(value).digest('hex')

export function accountHome() {
  return context.getStore() ?? ROOT
}

export function withAccount(home, work) {
  if (home !== ROOT && (path.dirname(home) !== path.join(ROOT, 'accounts') || !/^[a-f0-9]{64}$/.test(path.basename(home)))) {
    throw new Error('Invalid Jobpot account folder.')
  }
  return context.run(home, work)
}

export function accountKey(config) {
  return hash(JSON.stringify([new URL(config.server).origin, config.userId]))
}

export function accountDirectory(config) {
  return path.join(ROOT, 'accounts', accountKey(config))
}

export function readAccount(home = accountHome()) {
  let text
  try {
    text = fs.readFileSync(path.join(home, 'config.json'), 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  const config = JSON.parse(text)
  if (!config?.token || !/^https?:$/.test(new URL(config.server).protocol)) {
    throw new Error('The saved Jobpot connection is invalid. Connect this account again in Profile.')
  }
  return config
}

export function listAccounts() {
  const homes = [ROOT]
  const directory = path.join(ROOT, 'accounts')
  if (fs.existsSync(directory)) {
    homes.push(...fs.readdirSync(directory).filter(name => /^[a-f0-9]{64}$/.test(name)).map(name => path.join(directory, name)))
  }
  return homes.flatMap(home => {
    const config = readAccount(home)
    return config ? [{ home, config, key: config.userId ? accountKey(config) : 'legacy' }] : []
  })
}

export function selectAccount(selector) {
  const accounts = listAccounts()
  const inherited = process.env.JOBPOT_ROOT && process.env.JOBPOT_HOME
    ? accounts.find(account => account.home === path.resolve(process.env.JOBPOT_HOME))
    : null
  if (process.env.JOBPOT_RUN_DIR && inherited) {
    if (selector && !inherited.key.startsWith(selector)) {
      throw new Error('This background task is restricted to its original Jobpot account.')
    }
    return inherited.home
  }
  if (selector) {
    const matches = accounts.filter(account => account.key.startsWith(selector))
    if (matches.length !== 1) throw new Error('Choose an account from: jobpot accounts')
    return matches[0].home
  }
  // Child agents and launchd inherit a fixed workspace, never whichever account was paired last.
  if (inherited) return inherited.home
  if (accounts.length > 1) throw new Error('More than one Jobpot account is connected. Run jobpot accounts, then add --account <id> to your command.')
  return accounts[0]?.home ?? ROOT
}

export function browserSession(name) {
  const home = accountHome()
  if (home === path.join(os.homedir(), '.jobpot')) return name
  return `${name}-${hash(home).slice(0, home === ROOT ? 8 : 12)}`
}

export function accountEnvironment() {
  return { JOBPOT_ROOT: ROOT, JOBPOT_HOME: accountHome() }
}

export const workspace = {
  get home() { return accountHome() },
  get config() { return path.join(accountHome(), 'config.json') },
  get bin() { return path.join(accountHome(), 'bin') },
  get runs() { return path.join(accountHome(), 'runs') },
  get logs() { return path.join(accountHome(), 'logs') },
  get tmp() { return path.join(accountHome(), 'tmp') },
  get browserProfile() { return path.join(accountHome(), 'browser-profile') },
  get lastRun() { return path.join(accountHome(), 'last-run.json') },
  get runLock() { return path.join(accountHome(), 'run.lock') },
  get scheduleLabel() { return accountHome() === ROOT ? 'com.jobpot.daily' : `com.jobpot.daily.${path.basename(accountHome())}` },
  get scheduleFile() { return path.join(os.homedir(), 'Library', 'LaunchAgents', `${this.scheduleLabel}.plist`) },
}

export function verifyAccountAccess(header, origin, accounts = listAccounts(), now = Date.now()) {
  let tickets
  try {
    tickets = JSON.parse(header ?? '')
  } catch {
    throw new Error('Update the Jobpot website and helper, then reconnect this account in Profile.')
  }
  if (!Array.isArray(tickets) || tickets.length > 5) throw new Error('Invalid Jobpot account permission. Refresh and try again.')
  for (const ticket of tickets) {
    if (!ticket || typeof ticket.accountId !== 'string' || !Number.isSafeInteger(ticket.expiresAt) ||
        ticket.expiresAt <= now || ticket.expiresAt > now + 120_000 || !/^[a-f0-9]{64}$/.test(ticket.signature ?? '')) continue
    for (const account of accounts) {
      if (new URL(account.config.server).origin !== origin) continue
      if (account.config.userId && account.config.userId !== ticket.accountId) continue
      const secret = hash(account.config.token)
      if (hash(secret) !== ticket.connection) continue
      const payload = JSON.stringify(['jobpot-local-v1', origin, ticket.connection, ticket.accountId, ticket.expiresAt])
      const expected = crypto.createHmac('sha256', secret).update(payload).digest()
      if (crypto.timingSafeEqual(expected, Buffer.from(ticket.signature, 'hex'))) return { ...account, userId: ticket.accountId }
    }
  }
  throw new Error('This Jobpot account is not connected on this computer. Open Profile and connect it; other accounts will stay separate.')
}
