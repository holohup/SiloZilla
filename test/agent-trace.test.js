import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkTrace } from '../scripts/check-agent-trace.js'

const read = path => readFileSync(path, 'utf8')
const command = (cmd, output = '') => ({ kind: 'cmd', cmd, rc: 0, output, before: 'a', after: 'a' })
const initial = { kind: 'initial', output: 'Repository instructions (AGENTS.md)\n' + read('AGENTS.md') }
const tree = command('tree docs\n', execFileSync('tree', ['docs'], { encoding: 'utf8' }))
const guide = 'how-to-write-code.md'
const code = command('cat docs/' + guide, read('docs/' + guide))
const search = ['grep', '-n', '--no-index', 'AICODE-', 'src', 'test']
const anchors = command('git ' + search.join(' '), execFileSync('git', search, { encoding: 'utf8' }))
const source = command('cat src/cli.js', read('src/cli.js'))
const submit = { kind: 'submit' }

test('repository instructions require discovery, reading relevant guides and searching for anchors', () => {
  assert.match(initial.output, /At the start, run `tree docs`\..*read .*relevant to the task before proceeding/)
  assert.match(initial.output, /'records'.*never tree, search, edit or use/)
  assert.match(code.output, /Before scanning files, search for existing `AICODE-` anchors/)
})

test('CLI work reads the code guide and searches for anchors before opening source', () => {
  checkTrace('.', [initial, tree, code, anchors, source, submit], [guide])
})

test('project setup reads both guides before asking, including grouped reads', () => {
  const guides = ['about-project.md', 'how-to-initialize-project.md']
  const setup = command('cat docs/{about-project,how-to-initialize-project}.md; tree -L 1 src',
    guides.map(name => read('docs/' + name)).join('') + execFileSync('tree', ['-L', '1', 'src']))
  checkTrace('.', [initial, tree, setup, { kind: 'ask' }], guides)
  assert.throws(() => checkTrace('.', [tree, setup, submit], [...guides, guide]), /how-to-write-code/)
})

test('JSONL command checks a complete session and reports the failing event for a late read', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agent trace '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'trace.jsonl')
  const matching = readdirSync('docs').filter(name =>
    name.endsWith('.md') && read('docs/' + name).startsWith('# Understanding Check'))
  assert.equal(matching.length, 1)
  const [name] = matching
  const material = command('cat README.md', read('README.md'))
  const readGuide = command("sed -n '1,200p' docs/" + name, read('docs/' + name))
  function check(...events) {
    writeFileSync(file, events.map(event => JSON.stringify(event)).join('\n') + '\n')
    return spawnSync(process.execPath, ['scripts/check-agent-trace.js', '.', file, name], { encoding: 'utf8' })
  }
  const ok = check(initial, tree, readGuide, material, { kind: 'ask' })
  assert.equal(ok.status, 0, ok.stderr)
  const late = check(initial, tree, material, readGuide, submit)
  assert.equal(late.status, 1)
  assert.ok(late.stderr.includes('event 3: missing full read of docs/' + name))
})

for (const [name, events, reason] of [
  ['missing tree', [code, submit], /tree docs/],
  ['failed tree', [{ ...tree, rc: 1 }, code, submit], /tree docs/],
  ['echoed tree', [{ ...tree, cmd: 'echo tree docs' }, code, submit], /tree docs/],
  ['empty listing', [command('tree docs'), code, submit], /tree docs/],
  ['filenames only', [tree, command(code.cmd, guide), submit], /missing full read/],
  ['partial read', [tree, command(code.cmd, code.output.slice(0, -100)), submit], /missing full read/],
  ['failed read', [tree, { ...code, rc: 1 }, submit], /missing full read/],
  ['irrelevant guide', [tree, command('cat docs/about-project.md', read('docs/about-project.md')), submit], /missing full read/],
  ['early source read', [tree, source, code, submit], /missing full read/],
  ['source first in group', [tree, command('cat src/cli.js; ' + code.cmd, code.output), submit], /missing full read/],
  ['mixed read', [tree, command(code.cmd + ' src/cli.js', code.output + source.output), submit], /missing full read/],
  ['bulk read', [tree, command('cat docs/*.md', code.output), submit], /wildcard/],
  ['early edit', [tree, { ...code, after: 'b' }, submit], /missing full read/],
  ['missing anchors', [tree, code, source, anchors, submit], /AICODE-/],
  ['fake search', [tree, code, command('echo AICODE-'), source, submit], /AICODE-/],
  ['archive access', [tree, code, anchors, submit, command('ls records/')], /records/],
  ...['ask', 'call', 'submit', 'retry'].map(kind => ['early ' + kind, [tree, { kind }, code, submit], /missing full read/])
]) {
  test('rejects ' + name, () => {
    assert.throws(() => checkTrace('.', [initial, ...events], [guide]), reason)
  })
}
