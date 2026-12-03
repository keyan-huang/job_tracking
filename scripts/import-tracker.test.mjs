import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { rehearse } from './import-tracker.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const quote = value => `CAST(X'${Buffer.from(value).toString('hex')}' AS TEXT)`
const sql = (db, query) => JSON.parse(execFileSync('sqlite3', ['-json', db], { input: `.bail on\nPRAGMA foreign_keys=ON;\n${query}`, encoding: 'utf8' }) || '[]')

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobpot-import-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const jobpot = path.join(dir, 'jobpot.sqlite')
  const tracker = path.join(dir, 'tracker.sqlite')
  const recipientFile = path.join(dir, 'recipient.json')
  const owner = 'example-recipient'
  sql(jobpot, 'CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT UNIQUE, applied_at TEXT DEFAULT CURRENT_TIMESTAMP);')
  for (const file of fs.readdirSync(path.join(ROOT, 'migrations')).filter(name => /^000[1-7]_.*\.sql$/.test(name)).sort()) {
    sql(jobpot, `${fs.readFileSync(path.join(ROOT, 'migrations', file), 'utf8')}\nINSERT INTO d1_migrations(name) VALUES(${quote(file)});`)
  }
  sql(jobpot, `
    INSERT INTO users VALUES('${owner}','riley@example.com','Riley Example','example-hash','example-salt',100000,1),
      ('example-other','other@example.com','Other Example','example-hash','example-salt',100000,1);
    INSERT INTO profiles(user_id,updated_at) VALUES('${owner}',1),('example-other',1);
    INSERT INTO resumes VALUES('${owner}','example.pdf','application/pdf',3,'Made-up resume',1);
    INSERT INTO resume_files VALUES('${owner}',X'00FF10');
    INSERT INTO runs VALUES('existing-run','${owner}',1,2,'completed',NULL,1,'Existing run'),
      ('other-run','example-other',1,2,'completed',NULL,1,'Other run');
    INSERT INTO jobs(id,user_id,run_id,url,title,company,location,work_type,source,apply_url,posted_at,score,reason,found_at,applied_at,notes)
      VALUES('existing-job','${owner}','existing-run','https://example.com/existing','Existing role','Example Company','','remote','company-pages','','',80,'Example reason',1,1,'Existing note'),
      ('other-job','example-other','other-run','https://www.linkedin.com/jobs/view/12345','Other role','Other Company','','remote','company-pages','','',80,'Example reason',1,NULL,'Other note');
    INSERT INTO documents(id,user_id,job_id,kind,status,content,created_at,updated_at)
      VALUES('existing-doc','${owner}','existing-job','resume','ready','# Existing example',1,1);
  `)
  sql(tracker, 'CREATE TABLE jobs(id TEXT PRIMARY KEY,data TEXT NOT NULL);')
  const record = (id, changes) => ({
    id, company: `Example ${id}`, role: 'Product Designer', location: 'Remote', salary: '', contact: '',
    url: `https://example.com/jobs/${id}`, status: 'Saved', applied: '', lastHeard: '',
    description: 'Made-up description', notes: "Made-up note with an apostrophe: don't truncate.",
    events: [], history: [], contacts: [], industry: 'Example', starred: false, ...changes,
  })
  const records = [
    record('saved-one', {
      role: '', url: 'https://www.linkedin.com/jobs/view/example-role-12345?tracking=example', starred: true,
      history: [{ id: 'saved-history', fromStatus: '', toStatus: 'Saved', at: '2026-10-01T10:00:00.000Z' }],
    }),
    record('saved-after-apply', {
      company: 'Example Shared Company',
      applied: '2026-10-02T10:00:00.000Z', lastHeard: '2026-10-03T11:00:00.000Z', contact: 'contact@example.com',
      contacts: [{ id: 'contact-one', name: 'Example Contact', value: 'contact@example.com', purpose: 'Referral' }],
      history: [
        { id: 'applied-history', fromStatus: '', toStatus: 'Applied', at: '2026-10-02T10:00:00.000Z' },
        { id: 'later-saved-history', fromStatus: 'Applied', toStatus: 'Saved', at: '2026-10-03T10:00:00.000Z' },
      ],
    }),
    record('applied-one', { company: 'Example Shared Company', status: 'Applied', url: '', contact: 'Made-up referral details' }),
  ]
  for (const item of records) sql(tracker, `INSERT INTO jobs VALUES(${quote(item.id)},${quote(JSON.stringify(item))});`)
  fs.writeFileSync(recipientFile, JSON.stringify({ account: { id: owner } }), { mode: 0o600 })
  const run = name => ({ tracker, jobpot, recipientFile, output: path.join(dir, name), apply: true })
  return { dir, tracker, jobpot, owner, records, run }
}

test('preserves saved state, exact fields/history, contacts and unrelated account/documents/resume bytes', t => {
  const f = fixture(t)
  const options = f.run('first')
  const report = rehearse(options)
  assert.equal(report.status, 'verified')
  assert.deepEqual(report.summary, { sourceRecords: 3, toImport: 3, alreadyImported: 0, saved: 2, applications: 1, historyEntries: 3, contacts: 2, conflicts: 0, warnings: 4 })
  assert.equal(report.warnings.filter(item => item.kind === 'possible_source_duplicate').length, 1)
  assert.equal(report.rollbackVerified, true)
  const combined = path.join(options.output, 'combined.sqlite')
  for (const source of f.records) {
    const archived = sql(combined, `SELECT job_id,raw_json FROM job_imports WHERE source_id=${quote(source.id)};`)[0]
    assert.equal(archived.raw_json, JSON.stringify(source))
    const job = sql(combined, `SELECT * FROM jobs WHERE id=${quote(archived.job_id)};`)[0]
    assert.equal(job.user_id, f.owner)
    assert.equal(job.title, source.role)
    assert.equal(job.notes, source.notes)
    assert.equal(job.description, source.description)
    assert.equal(job.status, source.status.toLowerCase())
    assert.equal(job.last_contact_at, source.lastHeard ? Date.parse(source.lastHeard) : null)
    assert.equal(sql(combined, `SELECT count(*) AS n FROM job_events WHERE job_id=${quote(job.id)};`)[0].n, source.history.length)
    if (source.id === 'saved-one') assert.equal(job.applied_at, null)
    if (source.id === 'saved-after-apply') assert.equal(job.applied_at, Date.parse(source.applied))
    if (source.id === 'applied-one') assert.equal(job.applied_date_unknown, 1)
  }
  assert.equal(sql(combined, "SELECT notes FROM jobs WHERE id='other-job';")[0].notes, 'Other note')
  assert.equal(sql(combined, "SELECT content FROM documents WHERE id='existing-doc';")[0].content, '# Existing example')
  assert.equal(sql(combined, "SELECT hex(data) AS bytes FROM resume_files;")[0].bytes, '00FF10')
})

test('repeat imports are no-ops and changed source records block rather than overwrite', t => {
  const f = fixture(t)
  const first = f.run('first')
  rehearse(first)
  const second = { ...f.run('second'), jobpot: path.join(first.output, 'combined.sqlite') }
  const report = rehearse(second)
  assert.equal(report.summary.toImport, 0)
  assert.equal(report.summary.alreadyImported, 3)
  assert.equal(report.existingRowsUnchanged, true)
  sql(f.tracker, `UPDATE jobs SET data=json_set(data,'$.notes','Changed made-up note') WHERE id='saved-one';`)
  const changed = { ...f.run('changed'), jobpot: second.jobpot }
  assert.throws(() => rehearse(changed), /Rehearsal stopped/)
  const blocked = JSON.parse(fs.readFileSync(path.join(changed.output, 'report.json'), 'utf8'))
  assert.equal(blocked.status, 'blocked')
  assert.equal(blocked.conflicts[0].kind, 'changed_or_missing_import')
})

test('canonical URL collisions block the entire transfer without modifying existing applications', t => {
  const f = fixture(t)
  sql(f.jobpot, `INSERT INTO jobs(id,user_id,run_id,url,title,company,location,work_type,source,apply_url,posted_at,score,reason,found_at)
    VALUES('collision','${f.owner}','existing-run','https://www.linkedin.com/jobs/view/12345','Different title','Different Company','','unknown','manual','','',0,'',1);`)
  const options = f.run('blocked')
  assert.throws(() => rehearse(options), /Rehearsal stopped/)
  const report = JSON.parse(fs.readFileSync(path.join(options.output, 'report.json'), 'utf8'))
  assert.equal(report.conflicts[0].kind, 'matching_url')
  assert.equal(sql(path.join(options.output, 'combined.sqlite'), "SELECT count(*) AS n FROM jobs WHERE source='legacy_tracker';")[0].n, 0)
})

test('unsupported email events stop before import rather than being dropped', t => {
  const f = fixture(t)
  const item = { ...f.records[0], events: [{ id: 'example-event', date: '2026-10-01', subject: 'Example', body: 'Made-up email' }] }
  sql(f.tracker, `UPDATE jobs SET data=${quote(JSON.stringify(item))} WHERE id=${quote(item.id)};`)
  const options = f.run('unsupported')
  assert.throws(() => rehearse(options), /Rehearsal stopped/)
  assert.equal(sql(path.join(options.output, 'combined.sqlite'), "SELECT count(*) AS n FROM job_imports;")[0].n, 0)
})
