import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { matchesYCombinatorQuery, readYCombinatorDescription, readYCombinatorJobs } from './ycombinator.mjs'

const script = fileURLToPath(new URL('./jobpot.mjs', import.meta.url))

async function fixture(t, maxRequests) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'jobpot-budget-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const bin = path.join(home, 'bin')
  await mkdir(bin)
  const invocation = path.join(home, 'copilot-args.json')
  await writeFile(path.join(bin, 'copilot'), `#!${process.execPath}
import { writeFileSync } from 'node:fs'
writeFileSync(process.env.JOBPOT_TEST_INVOCATION, JSON.stringify(process.argv.slice(2)))
console.log(JSON.stringify({ type: 'result', usage: { premiumRequests: 2 } }))
`, { mode: 0o755 })
  const browserInvocation = path.join(home, 'browser-args.jsonl')
  await writeFile(path.join(bin, 'playwright-cli'), `#!${process.execPath}
import { appendFileSync } from 'node:fs'
const args = process.argv.slice(2)
appendFileSync(process.env.JOBPOT_TEST_BROWSER, JSON.stringify(args) + '\\n')
if (args.includes('eval')) console.log(process.env.JOBPOT_TEST_YC_RESULTS ?? 'null')
`, { mode: 0o755 })
  await writeFile(path.join(bin, 'caffeinate'), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
  const routes = []
  const uploads = []
  const server = http.createServer(async (req, res) => {
    routes.push(`${req.method} ${req.url}`)
    res.setHeader('Content-Type', 'application/json')
    if (req.method === 'GET' && req.url === '/api/helper/profile') {
      res.end(JSON.stringify({
        summary: 'A placeholder profile for an isolated test.',
        settings: { searchTime: '09:00', maxMinutes: 1, maxRequests, maxJobs: 2, sites: ['company-pages'] },
      }))
    } else if (req.method === 'POST' && req.url === '/api/helper/runs') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      uploads.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      res.end(JSON.stringify({ added: 0, skipped: 0 }))
    } else if (req.method === 'GET' && req.url === '/api/helper/insights') {
      res.end(JSON.stringify({ jobs: [], analyzedJobIds: [] }))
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

  async function run(args = [], { command = 'run', env = {} } = {}) {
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
    const [exitCode] = await once(child, 'close')
    return { exitCode, stdout, stderr }
  }
  return { home, invocation, browserInvocation, routes, uploads, run }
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
