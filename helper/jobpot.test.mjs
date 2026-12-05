import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { matchesYCombinatorQuery, readYCombinatorDescription, readYCombinatorJobs } from './ycombinator.mjs'

const script = fileURLToPath(new URL('./jobpot.mjs', import.meta.url))

async function fixture(t, maxRequests, { insightsJobs = [], insightsRequested = false, profileError = false, gmailJobs = [], discoveryEnabled = true } = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'jobpot-budget-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const bin = path.join(home, 'bin')
  await mkdir(bin)
  const invocation = path.join(home, 'copilot-args.json')
  await writeFile(path.join(bin, 'copilot'), `#!${process.execPath}
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
writeFileSync(process.env.JOBPOT_TEST_INVOCATION, JSON.stringify(process.argv.slice(2)))
if (process.env.JOBPOT_TEST_CONTEXT) {
  const profile = spawnSync(process.execPath, [${JSON.stringify(script)}, 'profile'], { encoding: 'utf8' })
  if (profile.status !== 0) throw new Error(profile.stderr)
  writeFileSync(path.join(process.env.JOBPOT_HOME, 'agent-context.json'), JSON.stringify({
    home: process.env.JOBPOT_HOME, copilotHome: process.env.COPILOT_HOME, profile: JSON.parse(profile.stdout),
  }))
}
if (process.env.JOBPOT_TEST_EMAIL_EXTRACTIONS) {
  const extractions = JSON.parse(process.env.JOBPOT_TEST_EMAIL_EXTRACTIONS)
  const prompt = process.argv[process.argv.indexOf('-p') + 1]
  const items = [...prompt.matchAll(/^\\[(\\d+)\\] Possible application confirmation\\nFrom:[^\\n]*\\nSubject: ([^\\n]*)/gm)]
    .map(match => ({ ...extractions[match[2]], index: Number(match[1]) }))
  console.log(JSON.stringify({ type: 'assistant.message', data: { content: '===BEGIN===\\n' + JSON.stringify(items) + '\\n===END===' } }))
} else if (process.env.JOBPOT_TEST_REPLY) console.log(JSON.stringify({ type: 'assistant.message', data: { content: process.env.JOBPOT_TEST_REPLY } }))
console.log(JSON.stringify({ type: 'result', usage: { premiumRequests: 2 } }))
`, { mode: 0o755 })
  const browserInvocation = path.join(home, 'browser-args.jsonl')
  await writeFile(path.join(bin, 'playwright-cli'), `#!${process.execPath}
import { appendFileSync } from 'node:fs'
const args = process.argv.slice(2)
appendFileSync(process.env.JOBPOT_TEST_BROWSER, JSON.stringify(args) + '\\n')
if (args.includes('eval')) {
  if (process.env.JOBPOT_TEST_BROWSER_CLOSED) process.exit(1)
  console.log(process.env.JOBPOT_TEST_YC_RESULTS ?? 'null')
}
`, { mode: 0o755 })
  await writeFile(path.join(bin, 'caffeinate'), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
  const routes = []
  const uploads = []
  const insightsUpdates = []
  const requests = []
  const gmailApplications = []
  const gmailUsage = []
  const revoked = new Set()
  let paired = 0
  const server = http.createServer(async (req, res) => {
    routes.push(`${req.method} ${req.url}`)
    requests.push({ route: `${req.method} ${req.url}`, authorization: req.headers.authorization, account: req.headers['x-jobpot-account'] })
    const userId = req.headers.authorization === 'Bearer placeholder-token' ? 'example-account-a' : 'example-account-b'
    res.setHeader('Content-Type', 'application/json')
    if (revoked.has(req.headers.authorization)) {
      res.writeHead(401)
      res.end(JSON.stringify({ error: 'This computer was disconnected.' }))
      return
    }
    if (req.method === 'GET' && req.url === '/api/helper/profile') {
      if (profileError) {
        res.writeHead(503)
        res.end(JSON.stringify({ error: 'The profile is temporarily unavailable. Try again.' }))
        return
      }
      res.end(JSON.stringify({
        name: userId,
        summary: 'A placeholder profile for an isolated test.',
        settings: { searchTime: '09:00', maxMinutes: 1, maxRequests, maxJobs: 2, sites: ['company-pages'] },
      }))
    } else if (req.method === 'GET' && req.url === '/api/helper/identity') {
      res.end(JSON.stringify({ userId, name: userId }))
    } else if (req.method === 'POST' && req.url === '/api/helper/pair') {
      res.end(JSON.stringify({ userId: 'example-account-b', token: `paired-placeholder-${++paired}` }))
    } else if (req.method === 'GET' && req.url === '/api/helper/apply/autofill') {
      res.end(JSON.stringify({ accountName: userId, email: `${userId}@example.com`, resumeText: '', answers: [], targetLocations: [] }))
    } else if (req.method === 'GET' && req.url === '/api/helper/gmail/applied') {
      res.end(JSON.stringify({ jobs: gmailJobs, discoveryEnabled }))
    } else if (req.method === 'GET' && req.url === '/api/helper/gmail/google-client') {
      res.end(JSON.stringify({ clientId: 'placeholder-client', clientSecret: 'placeholder-secret' }))
    } else if (req.method === 'POST' && req.url === '/api/helper/gmail/applications') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      let added = 0
      for (const application of body.applications) {
        if (gmailApplications.some(item => item.messageKey === application.messageKey)) continue
        gmailApplications.push(application)
        gmailJobs.push({ id: `gmail-${gmailJobs.length}`, company: application.company, title: application.title, appliedAt: application.emailDate, status: 'applied' })
        added++
      }
      res.end(JSON.stringify({ added }))
    } else if (req.method === 'POST' && req.url === '/api/helper/usage') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      gmailUsage.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      res.end(JSON.stringify({ ok: true }))
    } else if (req.method === 'POST' && req.url === '/api/helper/gmail/statuses') {
      res.end(JSON.stringify({ changed: 0 }))
    } else if (req.method === 'POST' && req.url === '/api/helper/runs') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      uploads.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      res.end(JSON.stringify({ added: 0, skipped: 0 }))
    } else if (req.method === 'GET' && req.url === '/api/helper/insights') {
      res.end(JSON.stringify({ applications: insightsJobs }))
    } else if (req.method === 'POST' && req.url === '/api/helper/insights') {
      res.end(JSON.stringify({ claimed: insightsRequested }))
      insightsRequested = false
    } else if (req.method === 'PUT' && req.url === '/api/helper/insights') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      insightsUpdates.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      res.end(JSON.stringify({ ok: true }))
    } else {
      res.writeHead(404)
      res.end(JSON.stringify({ error: 'Unexpected test request.' }))
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.closeAllConnections()
    server.close(error => error ? reject(error) : resolve())
  }))
  const { port } = server.address()
  await writeFile(path.join(home, 'config.json'), JSON.stringify({
    server: `http://127.0.0.1:${port}`,
    token: 'placeholder-token',
  }), { mode: 0o600 })

  function start(args = [], { command = 'run', env = {} } = {}) {
    const child = spawn(process.execPath, [script, command, ...args], {
      env: {
        ...process.env,
        JOBPOT_HOME: home,
        JOBPOT_NO_LAUNCHD: '1',
        COPILOT_HOME: path.join(home, 'copilot-source'),
        JOBPOT_TEST_INVOCATION: invocation,
        JOBPOT_TEST_BROWSER: browserInvocation,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    t.after(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => { stdout += chunk })
    child.stderr.on('data', chunk => { stderr += chunk })
    const done = once(child, 'close').then(([exitCode]) => ({ exitCode, stdout, stderr }))
    return { child, done }
  }
  const run = (args, options) => start(args, options).done
  return { home, invocation, browserInvocation, routes, uploads, insightsUpdates, requests, revoked, gmailApplications, gmailUsage, start, run }
}

async function gmailFixture(t, messages, options) {
  const f = await fixture(t, null, options)
  await writeFile(path.join(f.home, 'gmail.json'), JSON.stringify({ email: 'placeholder@example.com', refreshToken: 'placeholder-refresh' }))
  const mock = path.join(f.home, 'gmail-fetch.mjs')
  const requests = path.join(f.home, 'mail-requests.jsonl')
  await writeFile(mock, `
import { appendFileSync } from 'node:fs'
const original = globalThis.fetch
const messages = ${JSON.stringify(messages)}
const realNow = Date.now.bind(Date)
let elapsed = 0
if (process.env.JOBPOT_TEST_EXPIRE_GMAIL) Date.now = () => realNow() + elapsed
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input))
  if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'placeholder-access', expires_in: 3600 })
  if (url.hostname !== 'gmail.googleapis.com') return original(input, options)
  appendFileSync(${JSON.stringify(requests)}, url.pathname + url.search + '\\n')
  if (url.pathname === '/gmail/v1/users/me/messages') {
    if (process.env.JOBPOT_TEST_EXPIRE_GMAIL) elapsed = 2 * 60 * 1000
    const discovery = url.searchParams.get('q').includes('{')
    const page = Number(url.searchParams.get('pageToken') ?? 0)
    const selected = discovery ? messages.slice(page * 20, (page + 1) * 20) : []
    return Response.json({ messages: selected.map(message => ({ id: message.id })),
      ...(discovery && messages.length > (page + 1) * 20 ? { nextPageToken: String(page + 1) } : {}) })
  }
  const id = url.pathname.split('/').at(-1)
  const message = messages.find(message => message.id === id)
  if (!message) throw new Error('Unexpected mocked Gmail request')
  return Response.json({ internalDate: String(message.at), payload: { mimeType: 'text/plain',
    headers: [{ name: 'Subject', value: message.subject }, { name: 'From', value: 'Example Hiring <hiring@example.com>' }],
    body: { data: Buffer.from(message.text).toString('base64url') } } })
}
`)
  const check = (extractions, reply) => f.run(['check'], { command: 'gmail', env: {
    NODE_OPTIONS: `--import=${mock}`,
    ...(extractions ? { JOBPOT_TEST_EMAIL_EXTRACTIONS: JSON.stringify(extractions) } : { JOBPOT_TEST_REPLY: reply ?? '' }),
  } })
  return { ...f, check, mailRequests: requests, gmailEnv: { NODE_OPTIONS: `--import=${mock}` } }
}

function confirmation(number = 1) {
  const company = `Example Studio ${number}`
  const title = 'Product Designer'
  const text = `Thank you for applying for ${title} at ${company}. We received your application.`
  const subject = `Application received ${number}`
  return {
    message: { id: `message-${number}`, subject, text, at: Date.now() - 24 * 60 * 60 * 1000 },
    extraction: { confirmed: true, confidence: 'high', company, title, quote: text.split('. ')[0] + '.' },
  }
}

test('Gmail discovery adds a missing application from 90-day confirmations and does not reread it', { timeout: 10000 }, async t => {
  const { message, extraction } = confirmation()
  const f = await gmailFixture(t, [message])
  const result = await f.check({ [message.subject]: extraction })
  assert.equal(result.exitCode, 0, result.stderr)
  assert.match(result.stdout, /1 applications added/)
  assert.equal(f.gmailApplications.length, 1)
  assert.equal(f.gmailApplications[0].company, extraction.company)
  assert.equal(f.gmailApplications[0].title, extraction.title)
  assert.equal(f.gmailApplications[0].emailDate, message.at)
  assert.match(f.gmailApplications[0].messageKey, /^[a-f0-9]{64}$/)
  assert.deepEqual(f.gmailUsage, [{ kind: 'gmail', aiRequests: 2 }])
  const state = JSON.parse(await readFile(path.join(f.home, 'gmail.json'), 'utf8'))
  assert.equal(state.discoverySeen[message.id], message.at)
  const firstUrl = new URL((await readFile(f.mailRequests, 'utf8')).split('\n')[0], 'https://gmail.googleapis.com')
  const after = Number(firstUrl.searchParams.get('q').match(/after:(\d+)/)[1])
  assert.ok(Math.abs(Date.now() - after * 1000 - 90 * 24 * 60 * 60 * 1000) < 10_000)
  await rm(f.invocation)
  const again = await f.check({ [message.subject]: extraction })
  assert.equal(again.exitCode, 0, again.stderr)
  assert.equal(f.gmailApplications.length, 1)
  assert.equal(existsSync(f.invocation), false, 'already processed confirmations must not spend another AI call')
})

test('Gmail discovery paginates confirmations and rejects uncertain or invented details', { timeout: 15000 }, async t => {
  const examples = Array.from({ length: 22 }, (_, index) => confirmation(index + 1))
  const extractions = Object.fromEntries(examples.map(({ message, extraction }) => [message.subject, extraction]))
  extractions[examples[20].message.subject].confidence = 'low'
  extractions[examples[21].message.subject].company = 'Invented Employer'
  const f = await gmailFixture(t, examples.map(example => example.message))
  const result = await f.check(extractions)
  assert.equal(result.exitCode, 0, result.stderr)
  assert.equal(f.gmailApplications.length, 20)
  assert.equal(f.gmailUsage.length, 2)
  assert.match(result.stdout, /2 confirmations skipped/)
  assert.match(await readFile(f.mailRequests, 'utf8'), /pageToken=1/)
})

test('Gmail discovery reports unreadable AI output, logs its usage and leaves the email retryable', { timeout: 10000 }, async t => {
  const { message, extraction } = confirmation()
  const f = await gmailFixture(t, [message])
  const invalid = await f.check(null, 'not a readable analysis')
  assert.equal(invalid.exitCode, 1)
  assert.match(invalid.stderr, /email analysis couldn't be read/)
  assert.deepEqual(f.gmailUsage, [{ kind: 'gmail', aiRequests: 2 }])
  assert.equal(f.gmailApplications.length, 0)
  assert.equal(JSON.parse(await readFile(path.join(f.home, 'gmail.json'), 'utf8')).discoverySeen, undefined)
  const retry = await f.check({ [message.subject]: extraction })
  assert.equal(retry.exitCode, 0, retry.stderr)
  assert.equal(f.gmailApplications.length, 1)
})

test('Gmail discovery preserves existing status checks against a website without discovery support', { timeout: 10000 }, async t => {
  const f = await gmailFixture(t, [], { discoveryEnabled: false })
  const result = await f.check({})
  assert.equal(result.exitCode, 0, result.stderr)
  assert.match(result.stdout, /Checking existing application statuses only/)
  assert.equal(existsSync(f.invocation), false)
  assert.equal(f.gmailApplications.length, 0)
})

test('Gmail discovery respects the daily deadline and does not start more AI after time runs out', { timeout: 10000 }, async t => {
  const { message } = confirmation()
  const f = await gmailFixture(t, [message])
  const result = await f.run([], { env: { ...f.gmailEnv, JOBPOT_TEST_EXPIRE_GMAIL: '1' } })
  assert.equal(result.exitCode, 0, result.stderr)
  assert.match(result.stdout, /discovery paused at the search time limit/)
  assert.equal(existsSync(f.invocation), false)
  assert.equal(f.gmailApplications.length, 0)
  assert.equal(f.uploads[0].status, 'time-limit')
  const state = JSON.parse(await readFile(path.join(f.home, 'gmail.json'), 'utf8'))
  assert.equal(state.lastResult.discoveryPending, true)
  assert.equal(state.discoveryCheckedAt, undefined)
})

const hash = value => crypto.createHash('sha256').update(value).digest('hex')

function accessTicket(config, userId, expiresAt = Date.now() + 60_000) {
  const secret = hash(config.token)
  const connection = hash(secret)
  const payload = JSON.stringify(['jobpot-local-v1', config.server, connection, userId, expiresAt])
  return { connection, accountId: userId, expiresAt, signature: crypto.createHmac('sha256', secret).update(payload).digest('hex') }
}

async function twoAccounts(f) {
  const first = { ...JSON.parse(await readFile(path.join(f.home, 'config.json'), 'utf8')), userId: 'example-account-a' }
  const second = { ...first, userId: 'example-account-b', token: 'second-placeholder-token' }
  const key = config => hash(JSON.stringify([config.server, config.userId]))
  const secondHome = path.join(f.home, 'accounts', key(second))
  await mkdir(path.join(secondHome, 'bin'), { recursive: true })
  for (const command of ['copilot', 'playwright-cli', 'caffeinate']) {
    await copyFile(path.join(f.home, 'bin', command), path.join(secondHome, 'bin', command))
  }
  await writeFile(path.join(f.home, 'config.json'), JSON.stringify(first))
  await writeFile(path.join(secondHome, 'config.json'), JSON.stringify(second))
  return { first, second, secondHome, firstKey: key(first), secondKey: key(second) }
}

async function localService(f) {
  const service = f.start([], { command: 'serve', env: { JOBPOT_PORT: '0', JOBPOT_TEST_BROWSER_CLOSED: '1' } })
  const address = await new Promise((resolve, reject) => {
    let output = ''
    service.child.stdout.on('data', chunk => {
      output += chunk
      const match = output.match(/listening on 127\.0\.0\.1:(\d+)/)
      if (match) resolve(`http://127.0.0.1:${match[1]}`)
    })
    service.child.once('error', reject)
    service.child.once('exit', code => reject(new Error(`Helper exited before readiness: ${code}`)))
  })
  const request = (config, userId, route, body, tickets = [accessTicket(config, userId)]) => fetch(`${address}${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Origin: config.server, 'X-Jobpot-Access': JSON.stringify(tickets),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { ...service, request }
}

test('account isolation routes simultaneous applications and Gmail to separate workspaces', { timeout: 15000 }, async t => {
  const f = await fixture(t, null)
  const { first, second, secondHome } = await twoAccounts(f)
  for (const [home, email] of [[f.home, 'alpha@example.com'], [secondHome, 'beta@example.com']]) {
    await writeFile(path.join(home, 'gmail.json'), JSON.stringify({ refreshToken: 'placeholder-not-used', email }))
  }
  const service = await localService(f)
  const statuses = await Promise.all([
    service.request(first, first.userId, '/gmail/status').then(response => response.json()),
    service.request(second, second.userId, '/gmail/status').then(response => response.json()),
  ])
  assert.deepEqual(statuses.map(status => status.email), ['alpha@example.com', 'beta@example.com'])
  const applied = await Promise.all([first, second].map(config =>
    service.request(config, config.userId, '/apply', { url: 'https://example.com/job', resume: null }),
  ))
  assert.deepEqual(applied.map(response => response.status), [200, 200])
  const requests = f.requests.filter(request => request.route.endsWith('/apply/autofill'))
  assert.deepEqual(new Set(requests.map(request => request.account)), new Set([first.userId, second.userId]))
  const calls = (await readFile(f.browserInvocation, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  const opened = calls.filter(args => args.includes('open'))
  assert.equal(opened.length, 2)
  assert.notEqual(opened[0][0], opened[1][0], 'accounts must not share a browser session')
  assert.deepEqual(new Set(opened.map(args => args.find(arg => arg.startsWith('--profile=')))),
    new Set([`--profile=${path.join(f.home, 'browser-profile')}`, `--profile=${path.join(secondHome, 'browser-profile')}`]))
  service.child.kill('SIGTERM')
  await service.done
})

test('account isolation rejects missing, expired, forged and unpaired permissions before autofill', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const { first, second } = await twoAccounts(f)
  const service = await localService(f)
  const valid = accessTicket(first, first.userId)
  for (const tickets of [
    [], [accessTicket(first, first.userId, Date.now() - 1)],
    [{ ...valid, accountId: second.userId }],
    [accessTicket({ ...first, token: 'unpaired-placeholder' }, 'example-account-c')],
  ]) {
    const response = await service.request(first, first.userId, '/apply', { url: 'https://example.com/job' }, tickets)
    assert.equal(response.status, 403)
    assert.ok((await response.json()).error)
  }
  assert.equal(f.requests.some(request => request.route.endsWith('/apply/autofill')), false)
  assert.equal(existsSync(f.browserInvocation), false)
  service.child.kill('SIGTERM')
  await service.done
})

test('account isolation refuses ambiguous CLI work and pins child agents to the selected profile', { timeout: 15000 }, async t => {
  const f = await fixture(t, null)
  const { firstKey, secondKey, secondHome } = await twoAccounts(f)
  const ambiguous = await f.run()
  assert.equal(ambiguous.exitCode, 1)
  assert.match(ambiguous.stderr, /More than one Jobpot account/)
  assert.equal(existsSync(f.invocation), false)
  const pinned = { JOBPOT_ROOT: f.home, JOBPOT_RUN_DIR: path.join(f.home, 'placeholder-run') }
  const switched = await f.run(['--account', secondKey], { command: 'profile', env: pinned })
  assert.equal(switched.exitCode, 1)
  assert.match(switched.stderr, /restricted to its original/)
  const administration = await f.run([], { command: 'accounts', env: pinned })
  assert.equal(administration.exitCode, 1)
  assert.match(administration.stderr, /Background tasks can only/)
  for (const [key, home] of [[firstKey, f.home], [secondKey, secondHome]]) {
    const result = await f.run(['--account', key], { env: { JOBPOT_TEST_CONTEXT: '1' } })
    assert.equal(result.exitCode, 0, result.stderr)
    if (!existsSync(path.join(home, 'agent-context.json'))) {
      const [run] = await readdir(path.join(home, 'runs'))
      assert.fail(`${result.stdout}\n${await readFile(path.join(home, 'runs', run, 'agent.log'), 'utf8')}`)
    }
  }
  for (const [home, name] of [[f.home, 'example-account-a'], [secondHome, 'example-account-b']]) {
    const context = JSON.parse(await readFile(path.join(home, 'agent-context.json'), 'utf8'))
    assert.equal(context.home, home)
    assert.equal(context.profile.name, name)
    assert.ok(context.copilotHome.startsWith(`${path.join(home, 'runs')}${path.sep}`))
  }
})

test('account isolation preserves the existing workspace when pairing and re-pairing a second account', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const firstBefore = JSON.parse(await readFile(path.join(f.home, 'config.json'), 'utf8'))
  await writeFile(path.join(f.home, 'gmail.json'), JSON.stringify({ email: 'alpha@example.com', refreshToken: 'placeholder' }))
  const pair = () => f.run(['ABCD-EFGH', '--server', firstBefore.server], { command: 'pair' })
  assert.equal((await pair()).exitCode, 0)
  const first = JSON.parse(await readFile(path.join(f.home, 'config.json'), 'utf8'))
  assert.equal(first.token, firstBefore.token)
  assert.equal(first.userId, 'example-account-a')
  const key = hash(JSON.stringify([first.server, 'example-account-b']))
  const secondHome = path.join(f.home, 'accounts', key)
  assert.equal(existsSync(path.join(secondHome, 'gmail.json')), false, 'must not copy the other account Gmail connection')
  await mkdir(path.join(secondHome, 'browser-profile'))
  await writeFile(path.join(secondHome, 'browser-profile', 'placeholder'), 'second-account-login')
  assert.equal((await pair()).exitCode, 0)
  assert.equal(await readFile(path.join(secondHome, 'browser-profile', 'placeholder'), 'utf8'), 'second-account-login')
  assert.equal(JSON.parse(await readFile(path.join(secondHome, 'config.json'), 'utf8')).token, 'paired-placeholder-2')
  assert.equal(JSON.parse(await readFile(path.join(f.home, 'gmail.json'), 'utf8')).email, 'alpha@example.com')
})

test('account isolation does not assign unowned legacy files to a newly paired account', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const config = JSON.parse(await readFile(path.join(f.home, 'config.json'), 'utf8'))
  await rm(path.join(f.home, 'config.json'))
  await writeFile(path.join(f.home, 'gmail.json'), JSON.stringify({ email: 'legacy@example.com', refreshToken: 'placeholder' }))
  const result = await f.run(['ABCD-EFGH', '--server', config.server], { command: 'pair' })
  assert.equal(result.exitCode, 0, result.stderr)
  const key = hash(JSON.stringify([config.server, 'example-account-b']))
  const newHome = path.join(f.home, 'accounts', key)
  assert.equal(existsSync(path.join(newHome, 'config.json')), true)
  assert.equal(existsSync(path.join(newHome, 'gmail.json')), false)
  assert.equal(existsSync(path.join(f.home, 'config.json')), false)
  assert.equal(JSON.parse(await readFile(path.join(f.home, 'gmail.json'), 'utf8')).email, 'legacy@example.com')
})

test('account isolation clears a deleted legacy account without erasing or stopping the second account', { timeout: 15000 }, async t => {
  const f = await fixture(t, null)
  const { first, second, secondHome } = await twoAccounts(f)
  for (const home of [f.home, secondHome]) {
    await mkdir(path.join(home, 'browser-profile'))
    await writeFile(path.join(home, 'browser-profile', 'placeholder'), 'placeholder-login')
  }
  const service = await localService(f)
  f.revoked.add(`Bearer ${first.token}`)
  const response = await service.request(first, first.userId, '/forget', {})
  assert.equal(response.status, 200, JSON.stringify(await response.json()))
  assert.equal(existsSync(path.join(f.home, 'config.json')), false)
  assert.equal(existsSync(path.join(f.home, 'browser-profile')), false)
  assert.equal(existsSync(path.join(secondHome, 'config.json')), true)
  assert.equal(existsSync(path.join(secondHome, 'browser-profile', 'placeholder')), true)
  const secondPing = await service.request(second, second.userId, '/ping')
  assert.equal(secondPing.status, 200)
  assert.equal((await secondPing.json()).accountId, second.userId)
  service.child.kill('SIGTERM')
  await service.done
})

for (const scenario of ['ready', 'no request', 'profile failure', 'no jobs']) {
  test(`server-requested insights: ${scenario}`, { timeout: 10000 }, async t => {
    const f = await fixture(t, null, {
      insightsJobs: scenario === 'no jobs' ? [] : [{
        id: 'example-job', key: 'example-job:stopped', title: 'Product Designer', company: 'Example Co',
        group: 'stopped', outcome: 'rejected', furthestStage: 'applied', fitScore: null, employerFeedback: '', url: '', description: '',
      }],
      insightsRequested: scenario !== 'no request',
      profileError: scenario === 'profile failure',
    })
    const service = f.start([], {
      command: 'serve',
      env: {
        JOBPOT_PORT: '0',
        JOBPOT_TEST_REPLY: '===BEGIN===\n' + JSON.stringify({
          verdict: 'Not enough data yet: 1 application has an outcome, so 4 more are needed.',
          summary: 'Ignored for small reports.',
          findings: [{ type: 'seniority', text: 'Ignored for small reports.', confidence: 'likely' }],
          facts: [{ jobId: 'example-job', yearsAsked: 5, likelyGap: 'soft', requirements: [{ name: 'Design systems', type: 'hard', resume: 'partly' }] }],
          profile: { sources: { resume: { score: 70, targetTitle: true } }, checklist: [{ ok: false, text: 'Add a measured result.' }] },
          peers: { people: 3 },
          fixFirst: [
            { kind: 'targeting', title: 'Aim for roles asking 3–5 years' },
            { kind: 'profile', title: 'Add a measured result', size: '5 minutes' },
            { kind: 'linkedin_keywords', title: 'Add these keywords to LinkedIn' },
          ],
        }) + '\n===END===',
      },
    })
    const deadline = Date.now() + 5000
    const finished = () => scenario === 'no request'
      ? f.routes.includes('POST /api/helper/insights')
      : f.insightsUpdates.some(update => update.status === 'ready' || update.status === 'failed')
    while (!finished() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    service.child.kill('SIGTERM')
    const result = await service.done
    assert.ok(finished(), result.stderr || result.stdout)
    if (scenario === 'ready') {
      assert.deepEqual(f.insightsUpdates.map(update => update.status), ['pending', 'ready'])
      const ready = f.insightsUpdates.at(-1)
      assert.deepEqual(ready.jobIds, ['example-job:stopped'])
      assert.equal(ready.aiRequests, 2)
      // Fewer than 5 outcomes: only the profile check survives; soft-skill guesses without feedback become unclear;
      // LinkedIn keywords need a LinkedIn PDF.
      assert.equal(ready.content.summary, '')
      assert.deepEqual(ready.content.findings, [])
      assert.equal(ready.content.peers, null)
      assert.deepEqual(ready.content.fixFirst.map(item => item.kind), ['profile'])
      assert.equal(ready.content.facts[0].likelyGap, 'unclear')
      assert.deepEqual(ready.content.profile.missing, ['linkedin', 'portfolio'])
      const prompt = JSON.parse(await readFile(f.invocation, 'utf8'))
      assert.match(prompt[prompt.indexOf('-p') + 1], /jobpot applications/)
    } else {
      assert.equal(existsSync(f.invocation), false, 'must not start AI without a request and usable input')
      if (scenario === 'no request') assert.deepEqual(f.insightsUpdates, [])
      else {
        assert.equal(f.insightsUpdates.at(-1).status, 'failed')
        assert.match(f.insightsUpdates.at(-1).error, scenario === 'profile failure' ? /profile is temporarily unavailable/ : /no applications to analyze/)
      }
    }
  })
}

for (const { name, saved, args } of [
  { name: 'saved request ceiling', saved: 10, args: [] },
  { name: 'command-line request ceiling', saved: null, args: ['--max-requests', '10'] },
]) {
  test(`${name} blocks all AI work without converting requests to credits`, { timeout: 10000 }, async t => {
    const f = await fixture(t, saved)
    const result = await f.run(args)
    assert.equal(result.exitCode, 1)
    assert.match(result.stderr, /10-request limit cannot be guaranteed/)
    assert.match(result.stderr, /has not been raised or removed/)
    assert.equal(existsSync(f.invocation), false)
    assert.deepEqual(f.routes, ['GET /api/helper/profile'])
    assert.equal(f.uploads.length, 0)
    assert.equal(existsSync(path.join(f.home, 'runs')), false)
    assert.equal(existsSync(path.join(f.home, 'run.lock')), false)
    const lastRun = JSON.parse(await readFile(path.join(f.home, 'last-run.json'), 'utf8'))
    assert.equal(lastRun.outcome, 'blocked')
    assert.equal(lastRun.maxRequests, 10)
  })
}

test('invalid request overrides cannot silently remove a saved ceiling', { timeout: 10000 }, async t => {
  const f = await fixture(t, 10)
  for (const value of ['0', 'not-a-number']) {
    const result = await f.run(['--max-requests', value])
    assert.equal(result.exitCode, 1)
    assert.match(result.stderr, /whole number between 1 and 500/)
    assert.equal(existsSync(f.invocation), false)
  }
  assert.equal(f.uploads.length, 0)
})

test('explicitly uncapped searches preserve existing behavior and usage reporting', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const result = await f.run()
  assert.equal(result.exitCode, 0, result.stderr)
  assert.match(result.stdout, /Run completed/)
  const args = JSON.parse(await readFile(f.invocation, 'utf8'))
  assert.equal(args.includes('--max-ai-credits'), false)
  assert.equal(f.uploads.length, 1)
  assert.equal(f.uploads[0].status, 'completed')
  assert.equal(f.uploads[0].aiRequests, 2)
})

test('a one-off exception uses a separate credit ceiling without changing the saved request limit', { timeout: 10000 }, async t => {
  const f = await fixture(t, 10)
  const exception = await f.run(['--max-requests', 'none', '--max-ai-credits', '30'])
  assert.equal(exception.exitCode, 0, exception.stderr)
  const args = JSON.parse(await readFile(f.invocation, 'utf8'))
  assert.equal(args[args.indexOf('--max-ai-credits') + 1], '30')
  assert.equal(f.uploads.length, 1)

  const nextRun = await f.run()
  assert.equal(nextRun.exitCode, 1)
  assert.match(nextRun.stderr, /10-request limit cannot be guaranteed/)
  assert.equal(f.uploads.length, 1)
})

test('an invalid one-off credit ceiling is rejected before AI work', { timeout: 10000 }, async t => {
  const f = await fixture(t, 10)
  const result = await f.run(['--max-requests', 'none', '--max-ai-credits', '10'])
  assert.equal(result.exitCode, 1)
  assert.match(result.stderr, /at least 30 credits/)
  assert.equal(existsSync(f.invocation), false)
  assert.equal(f.uploads.length, 0)
})

for (const { name, connectionId } of [
  { name: 'older unscoped results', connectionId: undefined },
  { name: 'results from another connection', connectionId: 'another-connection' },
]) {
  test(`queued ${name} are kept locally instead of uploaded to the current account`, { timeout: 10000 }, async t => {
    const f = await fixture(t, null)
    const pending = path.join(f.home, 'runs', '2000-01-01T00-00-00-000Z')
    await mkdir(pending, { recursive: true })
    await writeFile(path.join(pending, 'run.json'), JSON.stringify({
      startedAt: 1, finishedAt: 2, maxJobs: 2, status: 'completed', aiRequests: 1, connectionId,
    }))
    await writeFile(path.join(pending, 'results.json'), '[]')
    await writeFile(path.join(pending, 'pending'), '')

    const result = await f.run()
    assert.equal(result.exitCode, 0, result.stderr)
    assert.match(result.stdout, /older or different Jobpot connection and were not uploaded/)
    assert.equal(f.uploads.length, 1)
    assert.equal(f.uploads[0].status, 'completed')
    assert.notEqual(f.uploads[0].startedAt, 1)
    assert.equal(existsSync(path.join(pending, 'pending')), true)
  })
}

test('a test helper only closes its own browser windows, never the real helper\'s', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  // forget deletes JOBPOT_HOME, so the browser log lives outside it.
  const outside = await mkdtemp(path.join(os.tmpdir(), 'jobpot-sessions-'))
  t.after(() => rm(outside, { recursive: true, force: true }))
  const log = path.join(outside, 'browser-args.jsonl')
  const result = await f.run([], { command: 'forget', env: { JOBPOT_TEST_BROWSER: log } })
  assert.equal(result.exitCode, 0, result.stderr)
  const real = ['jobpot', 'jobpot-apply', 'jobpot-docs', 'jobpot-gmail', 'jobpot-insights', 'jobpot-posting']
  const sessions = (await readFile(log, 'utf8')).trim().split('\n')
    .map(line => JSON.parse(line).find(arg => arg.startsWith('-s='))?.slice(3))
  assert.equal(sessions.length, real.length)
  for (const session of sessions) {
    assert.equal(real.includes(session), false, `closed the real "${session}" window`)
    assert.ok(real.some(name => session.startsWith(`${name}-`)))
  }
})

test('a description read during a search is saved with the job', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const runDir = path.join(f.home, 'run-check')
  await mkdir(runDir)
  await writeFile(path.join(runDir, 'run.json'), JSON.stringify({ startedAt: Date.now(), deadline: Date.now() + 60000, maxJobs: 5, sites: [] }))
  await writeFile(path.join(runDir, 'profile.json'), JSON.stringify({ seenUrls: [] }))
  await writeFile(path.join(runDir, 'results.json'), '[]')
  const description = `A placeholder posting. ${'Design and ship product flows. '.repeat(20)}`
  const env = { JOBPOT_RUN_DIR: runDir, JOBPOT_TEST_YC_RESULTS: JSON.stringify(description) }
  const read = await f.run(['https://example.com/jobs/101'], { command: 'describe', env })
  assert.equal(read.exitCode, 0, read.stderr)
  assert.match(read.stdout, /A placeholder posting/)
  const job = { title: 'Product Designer', company: 'Example Co', source: 'company-pages', url: 'https://example.com/jobs/101', score: 80, reason: 'Close match.' }
  const saved = await f.run(['add', JSON.stringify(job)], { command: 'result', env })
  assert.equal(saved.exitCode, 0, saved.stderr)
  const [result] = JSON.parse(await readFile(path.join(runDir, 'results.json'), 'utf8'))
  assert.equal(result.description, description.replace(/\s+/g, ' ').trim())
  assert.equal(existsSync(f.invocation), false)
})

function ycDocument(cards, { component = 'jobs/public/pages/JobsV2Page', text = '3 results', searched = true, title = 'YC jobs' } = {}) {
  return {
    title,
    body: { innerText: text },
    querySelector: selector => selector === '[data-page]'
      ? { getAttribute: () => JSON.stringify({ component, props: {} }) }
      : null,
    querySelectorAll: selector => {
      if (selector === 'button') return searched ? [{ textContent: 'Clear search' }] : []
      if (selector !== 'a[href]') return []
      return cards.map(card => ({
        getAttribute: () => `/jobs/${card.id}?ref=example`,
        querySelector: () => ({ textContent: card.title }),
        querySelectorAll: () => [card.company, 'A placeholder company.', `Full-time · ${card.location} · $100K`].map(textContent => ({ textContent })),
      }))
    },
  }
}

function readYcPage(document) {
  return JSON.parse(JSON.stringify(runInNewContext(`(${readYCombinatorJobs.toString()})()`, { document })))
}

test('Y Combinator reads public job cards with stable links and unknown posting dates', () => {
  const card = { id: 101, title: 'Senior Product Designer', company: 'Example Studio', location: 'Austin, TX, US' }
  const result = readYcPage(ycDocument([card, card, { ...card, id: 102, company: '' }]))
  assert.equal(result.state, 'ready')
  assert.equal(result.jobs.length, 1)
  assert.equal(result.skipped, 1)
  assert.equal(result.jobs[0].url, 'https://www.workatastartup.com/jobs/101')
  assert.equal(result.jobs[0].applyUrl, result.jobs[0].url)
  assert.equal(result.jobs[0].postedAt, '')
  assert.equal(result.jobs[0].company, 'Example Studio')
  assert.equal(result.jobs[0].location, 'Austin, TX, US')
})

test('Y Combinator distinguishes empty, loading, blocked, and changed pages', () => {
  assert.deepEqual(readYcPage(ycDocument([], { text: '0 results' })), { state: 'ready', jobs: [], skipped: 0 })
  assert.deepEqual(readYcPage(ycDocument([], { searched: false })), { state: 'loading' })
  assert.deepEqual(readYcPage(ycDocument([
    { id: 101, title: 'Unfiltered initial role', company: 'Example Studio', location: 'Austin, TX' },
  ], { text: 'Searching...' })), { state: 'loading' })
  assert.match(readYcPage(ycDocument([], { title: 'Security check' })).error, /blocked/)
  assert.match(readYcPage(ycDocument([], { component: 'SignInPage' })).error, /public search page/)
  assert.match(readYcPage(ycDocument([])).error, /changed format/)
  const unavailable = runInNewContext(`(${readYCombinatorDescription.toString()})()`, {
    document: ycDocument([], { component: 'SignInPage' }),
  })
  assert.match(unavailable.error, /Sign-in-only pages are not searched/)
})

test('Y Combinator narrows roles and locations while retaining explicit remote candidates for eligibility review', () => {
  const job = { title: 'Senior Product Designer', location: 'Austin, TX, US' }
  assert.equal(matchesYCombinatorQuery(job, 'product designer', 'Austin, TX'), true)
  assert.equal(matchesYCombinatorQuery({ ...job, title: 'Graphic Designer' }, 'Product Designer', 'Austin, TX'), false)
  assert.equal(matchesYCombinatorQuery({ ...job, location: 'Boston, MA, US' }, 'Product Designer', 'Austin, TX'), false)
  assert.equal(matchesYCombinatorQuery({ ...job, location: 'Remote (US)' }, 'Product Designer', 'Austin, TX'), true)
})

test('Y Combinator descriptions retain public experience and sponsorship requirements', () => {
  const data = {
    component: 'jobs/public/pages/JobDetailV2Page',
    props: {
      job: { title: 'Product Designer', location: 'Austin, TX, US', minExperience: '2+ years', sponsorsVisa: false, descriptionHtml: '<p>Build accessible products.</p>' },
      company: { name: 'Example Studio' },
    },
  }
  const result = runInNewContext(`(${readYCombinatorDescription.toString()})()`, {
    document: { title: 'Public YC job', querySelector: () => ({ getAttribute: () => JSON.stringify(data) }) },
    DOMParser: class {
      parseFromString() { return { body: { textContent: 'Build accessible products.' } } }
    },
  })
  assert.match(result.description, /Experience required: 2\+ years/)
  assert.match(result.description, /Visa sponsorship: not offered/)
  assert.match(result.description, /Posting date: not provided/)
  assert.match(result.description, /Build accessible products/)
})

test('Y Combinator is not contacted when disabled in the current run', { timeout: 10000 }, async t => {
  const f = await fixture(t, null)
  const runDir = path.join(f.home, 'source-check')
  await mkdir(runDir)
  await writeFile(path.join(runDir, 'profile.json'), JSON.stringify({ settings: { sites: ['linkedin'] } }))
  const result = await f.run(['ycombinator', 'Product Designer', 'Austin, TX'], {
    command: 'search', env: { JOBPOT_RUN_DIR: runDir },
  })
  assert.equal(result.exitCode, 1)
  assert.match(result.stderr, /Y Combinator is turned off/)
  assert.equal(existsSync(f.browserInvocation), false)
  assert.equal(existsSync(f.invocation), false)
})

test('Y Combinator search uses the public form, skips seen URLs, and labels matching jobs', { timeout: 15000 }, async t => {
  const f = await fixture(t, null)
  const runDir = path.join(f.home, 'source-check')
  await mkdir(runDir)
  await writeFile(path.join(runDir, 'profile.json'), JSON.stringify({
    settings: { sites: ['ycombinator'] },
    seenUrls: ['http://workatastartup.com/jobs/101?ref=old'],
  }))
  await writeFile(path.join(runDir, 'results.json'), '[]')
  const job = { title: 'Product Designer', company: 'Example Studio', location: 'Austin, TX, US', postedAt: '' }
  const result = await f.run(['ycombinator', 'Product Designer', 'Austin, TX'], {
    command: 'search',
    env: {
      JOBPOT_RUN_DIR: runDir,
      JOBPOT_TEST_YC_RESULTS: JSON.stringify({
        state: 'ready', skipped: 0,
        jobs: [
          { ...job, url: 'https://www.workatastartup.com/jobs/101' },
          { ...job, url: 'https://www.workatastartup.com/jobs/102' },
          { ...job, title: 'Graphic Designer', url: 'https://www.workatastartup.com/jobs/103' },
        ],
      }),
    },
  })
  assert.equal(result.exitCode, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.newJobs, 1)
  assert.equal(output.jobs[0].url, 'https://www.workatastartup.com/jobs/102')
  assert.equal(output.jobs[0].source, 'ycombinator')
  assert.match(output.notice, /does not provide posting dates/)
  const calls = (await readFile(f.browserInvocation, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  assert.ok(calls.some(args => args.includes('fill') && args.includes('Product Designer in Austin, TX') && args.includes('--submit')))
  assert.equal(existsSync(f.invocation), false)
  assert.equal(f.uploads.length, 0)
})
