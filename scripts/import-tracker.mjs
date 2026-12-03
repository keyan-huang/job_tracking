#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalUrl } from '../helper/url.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = 'legacy_tracker'
const STATUS = { Saved: 'saved', Applied: 'applied', 'Recruiter screen': 'screen', Interview: 'interview', Offer: 'offer', Rejected: 'rejected', Withdrawn: 'withdrawn' }
const PURPOSE = { Referral: 'referral', 'Coffee chat': 'coffee_chat', Recruiter: 'recruiter', Other: 'other' }
const FIELDS = new Set(['id', 'company', 'role', 'location', 'salary', 'contact', 'url', 'status', 'applied', 'lastHeard', 'description', 'notes', 'events', 'history', 'contacts', 'industry', 'starred'])
const sha = value => createHash('sha256').update(value).digest('hex')
const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)
const id = (...parts) => `tracker-${sha(JSON.stringify(parts))}`
const literal = value => value === null ? 'NULL' : typeof value === 'number' ? String(value) : `CAST(X'${Buffer.from(value, 'utf8').toString('hex')}' AS TEXT)`
const identifier = value => {
  if (!/^[a-zA-Z_]\w*$/.test(value)) throw new Error('The database has an unsupported table or column name.')
  return `"${value}"`
}
const privateJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })

function requirePrivate(file) {
  let existing = path.resolve(file)
  while (!fs.existsSync(existing)) existing = path.dirname(existing)
  existing = fs.realpathSync(existing)
  while (true) {
    if (fs.existsSync(path.join(existing, '.git'))) throw new Error('Use a private folder outside every Git repository.')
    const parent = path.dirname(existing)
    if (parent === existing) break
    existing = parent
  }
}

function database(file, output, readonly = true) {
  return (sql, json = true) => {
    const result = spawnSync('sqlite3', [...(readonly ? ['-readonly'] : []), ...(json ? ['-json'] : []), file], {
      input: `.bail on\nPRAGMA foreign_keys = ON;\n${sql}\n`,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
    if (result.status !== 0 || result.error) {
      fs.writeFileSync(path.join(output, 'database-error.private.log'), `${result.error?.stack ?? ''}\n${result.stderr}\n${result.stdout}`, { mode: 0o600 })
      throw new Error('A database operation failed. See database-error.private.log in the private output folder.')
    }
    return json && result.stdout.trim() ? JSON.parse(result.stdout) : []
  }
}

function snapshot(read) {
  const out = {}
  for (const { name } of read("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name;")) {
    const columns = read(`PRAGMA table_info(${identifier(name)});`)
    const primary = columns.filter(column => column.pk).sort((a, b) => a.pk - b.pk)
    if (!primary.length) throw new Error('A table has no stable primary key; stop before importing.')
    const encode = column => `json_array(typeof(${identifier(column.name)}), hex(${identifier(column.name)}))`
    const rows = read(`SELECT json_array(${primary.map(encode).join(',')}) AS k, json_array(${columns.map(encode).join(',')}) AS v FROM ${identifier(name)};`)
    out[name] = new Map(rows.map(row => [row.k, sha(row.v)]))
  }
  return out
}

function checkPreserved(before, after, added) {
  if (stable(Object.keys(before)) !== stable(Object.keys(after))) throw new Error('Verification failed: database tables changed unexpectedly.')
  for (const [table, rows] of Object.entries(before)) {
    if (after[table].size !== rows.size + (added[table]?.length ?? 0)) throw new Error('Verification failed: an unexpected row was added or removed.')
    for (const [key, hash] of rows) {
      if (after[table].get(key) !== hash) throw new Error('Verification failed: an existing record changed.')
    }
  }
}

function timestamp(value, row, field) {
  if (value === '') return null
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new Error(`Source row ${row} has an unsupported ${field}; review it privately first.`)
  }
  const at = Date.parse(value)
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const check = new Date(Date.UTC(year, month - 1, day))
  if (!Number.isSafeInteger(at) || check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`Source row ${row} has an invalid ${field}; review it privately first.`)
  }
  return at
}

function validateRecord(row, index) {
  let record
  try {
    record = JSON.parse(row.data)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error(`Source row ${index} is not valid JSON.`)
  }
  if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).some(key => !FIELDS.has(key))) {
    throw new Error(`Source row ${index} has unsupported fields; review it privately first.`)
  }
  for (const key of ['id', 'company', 'role', 'location', 'salary', 'contact', 'url', 'status', 'applied', 'lastHeard', 'description', 'notes']) {
    if (typeof record[key] !== 'string') throw new Error(`Source row ${index} has an invalid ${key} field.`)
  }
  if (record.id !== row.id || !record.id || !record.company.trim() || !Object.hasOwn(STATUS, record.status)) {
    throw new Error(`Source row ${index} needs its identity, company, or status reviewed privately.`)
  }
  if (!Array.isArray(record.events) || record.events.length) throw new Error(`Source row ${index} has email events that need a separate preservation plan.`)
  if (record.history !== undefined && !Array.isArray(record.history)) throw new Error(`Source row ${index} has invalid history.`)
  if (record.contacts !== undefined && !Array.isArray(record.contacts)) throw new Error(`Source row ${index} has invalid contacts.`)
  if (record.industry !== undefined && typeof record.industry !== 'string') throw new Error(`Source row ${index} has an invalid label.`)
  if (record.starred !== undefined && typeof record.starred !== 'boolean') throw new Error(`Source row ${index} has an invalid star.`)
  if (record.url) {
    let url
    try {
      url = new URL(record.url)
    } catch {
      throw new Error(`Source row ${index} has an invalid job link.`)
    }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`Source row ${index} has an unsupported job link.`)
  }
  if (Buffer.byteLength(row.data, 'utf8') > 1_900_000) throw new Error(`Source row ${index} is too large to preserve in D1.`)
  return record
}

export function rehearse({ tracker, jobpot, recipientFile, output, apply = false }) {
  if (![tracker, jobpot, recipientFile, output].every(value => typeof value === 'string' && value)) {
    throw new Error('Provide --tracker, --jobpot, --recipient-file, and a new private --output folder.')
  }
  for (const file of [tracker, jobpot, recipientFile, output]) requirePrivate(file)
  if (fs.existsSync(output)) throw new Error('Choose a new output folder; existing folders are never overwritten.')
  for (const file of [tracker, jobpot]) {
    if (!fs.statSync(file).isFile() || fs.existsSync(`${file}-wal`)) throw new Error('Use complete, checkpointed SQLite backup files.')
  }
  fs.mkdirSync(output, { mode: 0o700 })
  const report = { status: 'checking', source: SOURCE, createdAt: new Date().toISOString(), warnings: [], conflicts: [] }
  const reportFile = path.join(output, 'report.json')
  try {
    const inputHashes = { tracker: sha(fs.readFileSync(tracker)), jobpot: sha(fs.readFileSync(jobpot)) }
    const receipt = JSON.parse(fs.readFileSync(recipientFile, 'utf8'))
    const userId = receipt.account?.id
    if (typeof userId !== 'string' || !userId) throw new Error('The private recipient receipt needs account.id.')
    const copy = path.join(output, 'combined.sqlite')
    fs.copyFileSync(jobpot, copy, fs.constants.COPYFILE_EXCL)
    fs.chmodSync(copy, 0o600)
    const readSource = database(tracker, output)
    const read = database(copy, output)
    const write = database(copy, output, false)
    if (read(`SELECT count(*) AS n FROM users WHERE id=${literal(userId)};`)[0].n !== 1) throw new Error('The confirmed recipient was not found in the Jobpot backup.')
    const applied = new Set(read('SELECT name FROM d1_migrations;').map(row => row.name))
    report.migrations = []
    for (const file of fs.readdirSync(path.join(ROOT, 'migrations')).filter(name => /^\d+_.+\.sql$/.test(name)).sort()) {
      if (applied.has(file)) continue
      write(`BEGIN IMMEDIATE;\n${fs.readFileSync(path.join(ROOT, 'migrations', file), 'utf8')}\nINSERT INTO d1_migrations(name) VALUES (${literal(file)});\nCOMMIT;`, false)
      report.migrations.push(file)
    }
    const before = snapshot(read)
    const existing = read(`SELECT id, url, title, company FROM jobs WHERE user_id=${literal(userId)};`)
    const urls = new Map(existing.map(row => [canonicalUrl(row.url), row.id]))
    const roleKey = row => `${row.company.trim().toLowerCase()}\n${(row.title ?? row.role).trim().toLowerCase()}`
    const roles = new Map(existing.map(row => [roleKey(row), row.id]))
    const sourceRoles = new Map()
    const previous = new Map(read(`SELECT source_id, source_sha256, job_id FROM job_imports WHERE user_id=${literal(userId)} AND source=${literal(SOURCE)};`).map(row => [row.source_id, row]))
    const added = { runs: [], jobs: [], job_events: [], job_contacts: [], job_imports: [] }
    const rows = readSource('SELECT id, data FROM jobs ORDER BY id;')
    const now = Date.now()
    let reused = 0
    const runId = `added-${userId}`
    for (const [index, raw] of rows.entries()) {
      const record = validateRecord(raw, index + 1)
      const sourceHash = sha(stable(record))
      const prior = previous.get(record.id)
      if (prior) {
        if (prior.source_sha256 !== sourceHash || !existing.some(job => job.id === prior.job_id)) {
          report.conflicts.push({ sourceId: record.id, kind: 'changed_or_missing_import' })
        } else reused++
        continue
      }
      const jobId = id(userId, record.id)
      const url = record.url ? canonicalUrl(record.url) : `jobpot:added/${jobId}`
      if (urls.has(url) || (record.role.trim() && roles.has(roleKey(record)))) {
        report.conflicts.push({ sourceId: record.id, kind: urls.has(url) ? 'matching_url' : 'possible_same_role', existingId: urls.get(url) ?? roles.get(roleKey(record)) })
        continue
      }
      urls.set(url, jobId)
      if (record.role.trim()) {
        const role = roleKey(record)
        if (sourceRoles.has(role)) report.warnings.push({ sourceId: record.id, kind: 'possible_source_duplicate', otherSourceId: sourceRoles.get(role) })
        else sourceRoles.set(role, record.id)
      }
      const status = STATUS[record.status]
      const actualApplied = timestamp(record.applied, index + 1, 'application date')
      const lastContact = timestamp(record.lastHeard, index + 1, 'last-contact date')
      const historyIds = new Set()
      const history = (record.history ?? []).map(event => {
        if (!event || Object.keys(event).some(key => !['id', 'fromStatus', 'toStatus', 'at'].includes(key)) ||
            typeof event.id !== 'string' || !event.id || historyIds.has(event.id) ||
            !(event.fromStatus === '' || Object.hasOwn(STATUS, event.fromStatus)) || !Object.hasOwn(STATUS, event.toStatus)) {
          throw new Error(`Source row ${index + 1} has unsupported or repeated history.`)
        }
        historyIds.add(event.id)
        const at = timestamp(event.at, index + 1, 'history date')
        if (at === null) throw new Error(`Source row ${index + 1} has history without a date.`)
        return { id: id(userId, record.id, 'history', event.id), user_id: userId, job_id: jobId, status: STATUS[event.toStatus], source: 'legacy_import', email_date: null, subject: '', quote: '', confidence: 'high', created_at: at }
      })
      const latest = [...history].sort((a, b) => b.created_at - a.created_at)[0]
      if (latest && latest.status !== status) throw new Error(`Source row ${index + 1} has a current status that differs from its latest history.`)
      if (!record.role.trim()) report.warnings.push({ sourceId: record.id, kind: 'missing_title' })
      if (actualApplied === null && status !== 'saved') report.warnings.push({ sourceId: record.id, kind: 'unknown_application_date' })
      if (actualApplied !== null && status === 'saved') report.warnings.push({ sourceId: record.id, kind: 'saved_with_application_date' })
      added.jobs.push({
        id: jobId, user_id: userId, run_id: runId, url, title: record.role, company: record.company,
        location: record.location, work_type: 'unknown', source: SOURCE, apply_url: '', posted_at: '', score: 0, reason: '',
        found_at: now, applied_at: actualApplied ?? (status === 'saved' ? null : now), status,
        status_at: latest?.created_at ?? null, needs_review: 0, origin: 'import',
        applied_date_unknown: Number(actualApplied === null && status !== 'saved'),
        description: record.description, notes: record.notes, salary: record.salary, label: record.industry ?? '',
        starred: Number(record.starred === true), last_contact_at: lastContact,
      })
      added.job_events.push(...history)
      const contactIds = new Set()
      const contacts = (record.contacts ?? []).map(contact => {
        if (!contact || Object.keys(contact).some(key => !['id', 'name', 'value', 'purpose'].includes(key)) ||
            typeof contact.id !== 'string' || !contact.id || contactIds.has(contact.id) ||
            typeof contact.name !== 'string' || typeof contact.value !== 'string' || !contact.value.trim() || !Object.hasOwn(PURPOSE, contact.purpose)) {
          throw new Error(`Source row ${index + 1} has unsupported or repeated contacts.`)
        }
        contactIds.add(contact.id)
        return { id: id(userId, record.id, 'contact', contact.id), user_id: userId, job_id: jobId, name: contact.name, value: contact.value, purpose: PURPOSE[contact.purpose], created_at: now }
      })
      if (record.contact.trim() && !contacts.some(contact => contact.value.trim() === record.contact.trim())) {
        contacts.push({ id: id(userId, record.id, 'original-contact'), user_id: userId, job_id: jobId, name: '', value: record.contact, purpose: 'other', created_at: now })
      }
      added.job_contacts.push(...contacts)
      added.job_imports.push({ id: id(userId, record.id, 'source'), user_id: userId, job_id: jobId, source: SOURCE, source_id: record.id, source_sha256: sourceHash, raw_json: raw.data, imported_at: now })
    }
    if (added.jobs.length) {
      const run = read(`SELECT user_id, status FROM runs WHERE id=${literal(runId)};`)[0]
      if (run && (run.user_id !== userId || run.status !== 'added')) throw new Error('The import run conflicts with an existing run.')
      if (!run) added.runs.push({ id: runId, user_id: userId, started_at: now, finished_at: now, status: 'added', ai_requests: null, jobs_found: 0, note: 'Applications added by hand or imported' })
    }
    report.recipientId = userId
    report.inputHashes = inputHashes
    report.addedIds = Object.fromEntries(Object.entries(added).map(([table, entries]) => [table, entries.map(row => row.id)]))
    report.summary = { sourceRecords: rows.length, toImport: added.jobs.length, alreadyImported: reused, saved: added.jobs.filter(row => row.status === 'saved').length, applications: added.jobs.filter(row => row.status !== 'saved').length, historyEntries: added.job_events.length, contacts: added.job_contacts.length, conflicts: report.conflicts.length, warnings: report.warnings.length }
    report.status = report.conflicts.length ? 'blocked' : 'planned'
    privateJson(reportFile, report)
    if (report.conflicts.length) throw new Error('Duplicate or changed records need private review; nothing was imported.')
    const inserts = []
    for (const [table, entries] of Object.entries(added)) {
      for (const row of entries) {
        const sql = `INSERT INTO ${identifier(table)} (${Object.keys(row).map(identifier).join(',')}) VALUES (${Object.values(row).map(literal).join(',')});`
        if (Buffer.byteLength(sql, 'utf8') > 100_000) throw new Error('An import statement is too large for D1; use a bound-parameter transfer before launch.')
        inserts.push(sql)
      }
    }
    const plan = `PRAGMA foreign_keys = ON;\nBEGIN IMMEDIATE;\n${inserts.join('\n')}\nCOMMIT;\n`
    fs.writeFileSync(path.join(output, 'import.private.sql'), plan, { mode: 0o600 })
    if (!apply) return report
    write(plan, false)
    checkPreserved(before, snapshot(read), added)
    for (const [table, entries] of Object.entries(added)) {
      for (const expected of entries) {
        const actual = read(`SELECT * FROM ${identifier(table)} WHERE id=${literal(expected.id)};`)[0]
        if (!actual || Object.entries(expected).some(([key, value]) => actual[key] !== value)) throw new Error('Verification failed: an imported field changed.')
      }
    }
    if (read('PRAGMA integrity_check;')[0].integrity_check !== 'ok' || read('PRAGMA foreign_key_check;').length) throw new Error('Verification failed: database integrity or relationships need review.')
    const rollback = ['job_imports', 'job_contacts', 'job_events', 'jobs', 'runs'].flatMap(table =>
      added[table].map(row => `DELETE FROM ${identifier(table)} WHERE id=${literal(row.id)} AND user_id=${literal(userId)};`))
    const reverse = `PRAGMA foreign_keys = ON;\nBEGIN IMMEDIATE;\n${rollback.join('\n')}\nCOMMIT;\n`
    fs.writeFileSync(path.join(output, 'reverse.private.sql'), reverse, { mode: 0o600 })
    const rollbackCopy = path.join(output, 'rollback-check.sqlite')
    fs.copyFileSync(copy, rollbackCopy, fs.constants.COPYFILE_EXCL)
    fs.chmodSync(rollbackCopy, 0o600)
    database(rollbackCopy, output, false)(reverse, false)
    checkPreserved(before, snapshot(database(rollbackCopy, output)), {})
    if (sha(fs.readFileSync(tracker)) !== inputHashes.tracker || sha(fs.readFileSync(jobpot)) !== inputHashes.jobpot) throw new Error('An input backup changed during rehearsal; stop for review.')
    report.status = 'verified'
    report.existingRowsUnchanged = true
    report.rollbackVerified = true
    report.inputsUnchanged = true
    privateJson(reportFile, report)
    return report
  } catch (error) {
    fs.writeFileSync(path.join(output, 'error.private.log'), error instanceof Error ? error.stack : String(error), { mode: 0o600 })
    report.status = report.status === 'blocked' ? 'blocked' : 'failed'
    privateJson(reportFile, report)
    throw new Error('Rehearsal stopped. Review report.json and error.private.log in the private output folder.')
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = {}
  const names = { '--tracker': 'tracker', '--jobpot': 'jobpot', '--recipient-file': 'recipientFile', '--output': 'output' }
  try {
    for (let i = 2; i < process.argv.length; i++) {
      const flag = process.argv[i]
      if (flag === '--apply') options.apply = true
      else if (Object.hasOwn(names, flag) && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) options[names[flag]] = process.argv[++i]
      else throw new Error('Use --tracker, --jobpot, --recipient-file, --output, and optionally --apply.')
    }
    const report = rehearse(options)
    console.log(JSON.stringify({ status: report.status, ...report.summary, existingRowsUnchanged: report.existingRowsUnchanged, rollbackVerified: report.rollbackVerified }))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Rehearsal stopped; review the private output reports.')
    console.error('No live database was contacted.')
    process.exitCode = 1
  }
}
