import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const bin = fileURLToPath(new URL('../bin/locale-proof.js', import.meta.url))
const folder = mkdtempSync(join(tmpdir(), 'locale-proof-'))
after(() => rmSync(folder, { recursive: true }))

const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' })

writeFileSync(join(folder, 'en.json'), '{\n  "hi": "Hi {name}",\n  "bye": "Bye {name}"\n}')
writeFileSync(join(folder, 'it.json'), '{\n  "hi": "Ciao {nome}",\n  "bye": "Ciao"\n}')
writeFileSync(join(folder, 'fr.json'), '{\n  "bye": "Salut"\n}')

test('prints the file, line and rule, and fails on errors', () => {
  const { status, stdout } = run(folder)
  assert.equal(status, 1)
  assert.match(stdout, /it\.json \(it\)\n {2}2 {2}error {2}hi: .*\[placeholder\]/)
  assert.match(stdout, /3 files checked, 1 errors, 2 warnings/)
})

test('fails on warnings only with --strict', () => {
  const file = join(folder, 'fr.json')
  assert.equal(run(file).status, 0)
  assert.equal(run(file, '--strict').status, 1)
})

test('prints JSON and filters by rule', () => {
  assert.equal(JSON.parse(run(folder, '--json').stdout).length, 3)
  assert.deepEqual(JSON.parse(run(folder, '--json', '--rule', 'mixed-script').stdout), [])
})

test('explains wrong usage', () => {
  assert.equal(run().status, 2)
  assert.equal(run('--nope').status, 2)
  assert.match(run(join(folder, 'missing.json')).stderr, /Cannot read/)
})
