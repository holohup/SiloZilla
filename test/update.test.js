import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

const read = path => readFileSync(path, 'utf8')
function write(path, body) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, body)
}

function sandbox(t) {
  let cli = resolve('src/cli.js')
  const root = mkdtempSync(join(tmpdir(), 'silozilla test '))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, 'home')
  const project = join(root, 'app')
  const upstream = join(root, 'upstream')
  for (const dir of [home, project, upstream]) mkdirSync(dir)
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
    HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1',
    GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0', DISABLE_TELEMETRY: '1'
  }
  const git = (...args) => execFileSync('git', args, { cwd: upstream, env })
  git('init', '-q', '-b', 'main')
  git('config', '--global', 'url.' + upstream.replaceAll('\\', '/') + '.insteadOf', 'https://github.com/mattpocock/skills.git')

  function publish(names, version) {
    const skills = names.map(name => './skills/engineering/' + name)
    write(join(upstream, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'mattpocock-skills', skills }))
    for (const name of [...names, 'unpublished']) {
      write(join(upstream, 'skills/engineering', name, 'SKILL.md'),
        `---\nname: ${name}\ndescription: Example skill\n---\n${version}\n`)
    }
    git('add', '.')
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.org', 'commit', '-qm', version)
  }
  function releaseGuide(name) {
    const release = join(root, 'release')
    if (!existsSync(release)) {
      for (const path of ['src', 'docs', 'skills', 'package.json', 'AGENTS.md']) {
        cpSync(path, join(release, path), { recursive: true })
      }
      symlinkSync(resolve('node_modules'), join(release, 'node_modules'), 'junction')
    }
    const source = guideNames.find(file => existsSync(join(release, 'docs', file)))
    if (source !== name) renameSync(join(release, 'docs', source), join(release, 'docs', name))
    cli = join(release, 'src/cli.js')
  }
  function run(...args) {
    const result = spawnSync(process.execPath, ['--no-experimental-fetch', cli, ...args], { cwd: project, env, encoding: 'utf8', timeout: 30000 })
    assert.ifError(result.error)
    return { code: result.status, output: result.stdout + result.stderr }
  }
  function update(...args) {
    const { code, output } = run(...args)
    assert.equal(code, 0, output)
    return output
  }
  return { project, home, publish, run, update, releaseGuide }
}

test('one command follows changes in the published set and keeps project settings', t => {
  const { project, publish, update } = sandbox(t)
  const skill = name => join(project, '.agents/skills', name, 'SKILL.md')
  write(join(project, 'AGENTS.md'), 'Local rules\n')
  write(join(project, 'docs/about-project.md'), 'Local settings')
  publish(['one', 'old'], 'first')
  update('--project')
  assert.match(read(skill('old')), /first/)
  assert.ok(!existsSync(skill('unpublished')))
  publish(['one', 'new'], 'second')
  update()
  assert.match(read(skill('one')), /second/)
  assert.match(read(skill('new')), /second/)
  assert.ok(!existsSync(skill('old')))
  assert.equal(read(join(project, 'docs/about-project.md')), 'Local settings')
  assert.match(read(join(project, 'AGENTS.md')), /^Local rules\n.*docs\/silozilla/s)
  assert.equal(read(join(project, 'docs/silozilla', bundledGuide)), template)
  assert.ok(existsSync(skill('silozilla')))
})

test('a user installation stays shared while SiloZilla stays in each project', t => {
  const { home, project, publish, update, run } = sandbox(t)
  const skill = (root, name) => join(root, '.agents/skills', name, 'SKILL.md')
  mkdirSync(join(home, '.claude'))
  publish(['one'], 'first')
  update('--global')
  publish(['one', 'two'], 'second')
  update()
  assert.match(read(skill(home, 'one')), /second/)
  assert.match(read(join(home, '.claude/skills/two/SKILL.md')), /second/)
  assert.ok(!existsSync(skill(project, 'one')))
  assert.ok(!existsSync(skill(home, 'silozilla')))
  assert.ok(existsSync(skill(project, 'silozilla')))
  assert.ok(existsSync(join(project, '.claude/skills/silozilla/SKILL.md')))
  update('--project')
  publish(['one', 'two'], 'third')
  const both = run()
  assert.notEqual(both.code, 0)
  assert.match(both.output, /--project.*--global/)
  assert.match(read(skill(project, 'one')), /second/)
  assert.match(read(skill(home, 'one')), /second/)
  update('--global')
  assert.match(read(skill(home, 'one')), /third/)
  assert.match(read(skill(project, 'one')), /second/)
})

for (const scope of ['project', 'global']) {
  test(`${scope} refresh preserves local edits and name collisions while updating other skills`, t => {
    const { project, home, publish, update } = sandbox(t)
    const root = scope === 'project' ? project : home
    const skill = name => join(root, '.agents/skills', name, 'SKILL.md')
    publish(['edit', 'retired', 'unchanged'], 'first')
    update('--' + scope)
    for (const name of ['edit', 'retired', 'mine']) write(skill(name), 'Local ' + name)
    write(join(project, 'docs/silozilla/how-to-write-code.md'), 'My style')
    publish(['edit', 'mine', 'unchanged'], 'second')
    const output = update()
    for (const name of ['edit', 'retired', 'mine']) assert.equal(read(skill(name)), 'Local ' + name)
    assert.match(output, /retired/)
    assert.match(read(skill('unchanged')), /second/)
    assert.equal(read(join(project, 'docs/silozilla/how-to-write-code.md')), 'My style')
    const lock = scope === 'project' ? join(project, 'skills-lock.json') : join(home, '.agents/.skill-lock.json')
    const before = read(lock)
    update()
    assert.equal(read(lock), before)
  })
}

test('a previously installed user skill with a Git tree ID follows upstream from a new project', t => {
  const { project, home, publish, update } = sandbox(t)
  publish(['previous'], 'before')
  const upstream = join(dirname(project), 'upstream')
  const folder = 'skills/engineering/previous'
  const hash = execFileSync('git', ['rev-parse', 'HEAD:' + folder], { cwd: upstream, encoding: 'utf8' }).trim()
  const path = join(home, '.agents/skills/previous/SKILL.md')
  write(path, read(join(upstream, folder, 'SKILL.md')))
  write(join(home, '.agents/.skill-lock.json'), JSON.stringify({
    version: 3,
    skills: { previous: {
      source: 'mattpocock/skills', sourceType: 'github', skillFolderHash: hash,
      skillPath: folder + '/SKILL.md'
    } }
  }))
  publish(['previous', 'next'], 'after')
  update()
  assert.match(read(path), /after/)
  assert.ok(existsSync(join(home, '.agents/skills/next/SKILL.md')))
  assert.ok(!existsSync(join(project, 'skills-lock.json')))
  mkdirSync(join(home, '.claude'))
  update()
  assert.ok(existsSync(join(home, '.claude/skills/next/SKILL.md')))
})

test('a missing plugin manifest leaves existing files in place', t => {
  const { project, publish, update, run } = sandbox(t)
  publish(['one'], 'first')
  update('--project')
  publish([], 'second')
  const { code, output } = run()
  assert.notEqual(code, 0)
  assert.match(output, /Cannot verify/)
  assert.match(read(join(project, '.agents/skills/one/SKILL.md')), /first/)
})

test('an update leaves symlinked project paths and their targets alone', { skip: process.platform === 'win32' }, t => {
  const { project, home, publish, run } = sandbox(t)
  publish(['one'], 'first')
  symlinkSync(home, join(project, 'docs'), 'dir')
  const result = run('--project')
  assert.notEqual(result.code, 0)
  assert.match(result.output, /symbolic link/)
  assert.ok(!existsSync(join(home, 'about-project.md')))
  assert.ok(!existsSync(join(project, 'skills-lock.json')))
})

test('legacy edits move once and survive the next refresh, even after an earlier install', t => {
  const { project, publish, update } = sandbox(t)
  const old = join(project, 'docs/how-to-write-code.md')
  const moved = join(project, 'docs/silozilla/how-to-write-code.md')
  const original = 'My local rules\r\n'
  write(old, original)
  write(join(project, 'docs/how-to-write-specs.md'), read('docs/how-to-write-specs.md'))
  publish(['one'], 'first')
  update('--project')
  assert.ok(!existsSync(old))
  assert.equal(read(moved), original)
  assert.ok(!existsSync(join(project, 'docs/how-to-write-specs.md')))
  assert.equal(read(join(project, 'docs/silozilla/how-to-write-specs.md')), read('docs/how-to-write-specs.md'))
  write(join(project, 'docs/how-to-write-specs.md'), 'Previously customized specs')
  update()
  assert.equal(read(join(project, 'docs/silozilla/how-to-write-specs.md')), 'Previously customized specs')
  assert.ok(!existsSync(join(project, 'docs/how-to-write-specs.md')))
  const lock = read(join(project, 'silozilla-lock.json'))
  update()
  assert.equal(read(moved), original)
  assert.equal(read(join(project, 'docs/silozilla/how-to-write-specs.md')), 'Previously customized specs')
  assert.equal(read(join(project, 'silozilla-lock.json')), lock)
})

test('two independently edited copies stop the update before any changes', t => {
  const { project, publish, run } = sandbox(t)
  const a = join(project, 'docs/how-to-write-specs.md')
  const b = join(project, 'docs/silozilla/how-to-write-specs.md')
  write(a, 'older project edits')
  write(b, 'newer project edits')
  publish(['one'], 'first')
  const result = run('--project')
  assert.notEqual(result.code, 0)
  assert.match(result.output, /docs\/how-to-write-specs.md/)
  assert.match(result.output, /docs\/silozilla\/how-to-write-specs.md/)
  assert.equal(read(a), 'older project edits')
  assert.equal(read(b), 'newer project edits')
  assert.ok(!existsSync(join(project, 'skills-lock.json')))
  assert.ok(!existsSync(join(project, 'AGENTS.md')))
})

test('moving guides retargets links in both directions and keeps one copy of the shared rules', t => {
  const { project, publish, update } = sandbox(t)
  const file = path => join(project, path)
  const old = 'docs/how-to-write-code.md'
  const target = 'docs/silozilla/how-to-write-code.md'
  const rules = read('AGENTS.md')
  write(file(old), [
    'My rules', '[Stack](about-project.md#build)', '[Tracker](./agents/issue-tracker.md)',
    '[Specs](how-to-write-specs.md)', '[Image](../pic.png)', '[External](https://example.org/docs/how-to-write-code.md)',
    'Use `docs/how-to-write-specs.md`.'
  ].join('\n'))
  write(file('docs/how-to-write-specs.md'), read('docs/how-to-write-specs.md'))
  write(file('docs/agents/issue-tracker.md'), '[See](../how-to-write-code.md#local)')
  write(file('README.md'), '[Code](./docs/how-to-write-code.md#local "Title")\n[spec]: docs/how-to-write-specs.md')
  write(file('AGENTS.md'), rules + '\n## Project rules\nRead `docs/how-to-write-code.md` first.\n')
  write(file('CLAUDE.md'), rules + '\nUse docs/how-to-write-code.md for development.\n')
  publish(['one'], 'first')
  update()
  assert.equal(read(file(target)), [
    'My rules', '[Stack](../about-project.md#build)', '[Tracker](../agents/issue-tracker.md)',
    '[Specs](how-to-write-specs.md)', '[Image](../../pic.png)', '[External](https://example.org/docs/how-to-write-code.md)',
    'Use `docs/silozilla/how-to-write-specs.md`.'
  ].join('\n'))
  assert.equal(read(file('docs/agents/issue-tracker.md')), '[See](../silozilla/how-to-write-code.md#local)')
  assert.equal(read(file('README.md')), '[Code](./docs/silozilla/how-to-write-code.md#local "Title")\n[spec]: docs/silozilla/how-to-write-specs.md')
  assert.ok(read(file('AGENTS.md')).includes('## Project rules\nRead `' + target + '` first.'))
  assert.ok(read(file('CLAUDE.md')).includes('Use ' + target + ' for development.'))
  assert.ok(read(file('CLAUDE.md')).includes('@AGENTS.md'))
  for (const path of ['AGENTS.md', 'CLAUDE.md']) assert.doesNotMatch(read(file(path)), /Use Matt Pocock Skills/)
  assert.equal(read(file('docs/silozilla/shared-instructions.md')), rules)
  assert.match(update(), /0 files written, 0 removed/)
})

test('nested guide copies and relative paths in instructions use the same destination', t => {
  const { project, publish, update } = sandbox(t)
  const file = path => join(project, path)
  const customized = 'Keep local guidance. Follow `../about-project.md` and `../how-to-write-code.md`.'
  write(file('docs/legacy/how-to-write-specs.md'), customized)
  write(file('docs/how-to-write-code.md'), read('docs/how-to-write-code.md'))
  write(file('docs/adr/decision.md'), 'Read `../legacy/how-to-write-specs.md` and [the rules](../how-to-write-code.md).')
  write(file('.github/copilot-instructions.md'), 'See `../docs/legacy/how-to-write-specs.md`.')
  write(file('docs/overview.md'), 'Start with `how-to-write-code.md`. External https://example.org/docs/how-to-write-code.md')
  publish(['one'], 'first')
  update()
  assert.equal(read(file('docs/silozilla/how-to-write-specs.md')),
    'Keep local guidance. Follow `../about-project.md` and `how-to-write-code.md`.')
  assert.ok(!existsSync(file('docs/legacy/how-to-write-specs.md')))
  assert.equal(read(file('docs/adr/decision.md')), 'Read `../silozilla/how-to-write-specs.md` and [the rules](../silozilla/how-to-write-code.md).')
  assert.equal(read(file('.github/copilot-instructions.md')), 'See `../docs/silozilla/how-to-write-specs.md`.')
  assert.equal(read(file('docs/overview.md')), 'Start with `silozilla/how-to-write-code.md`. External https://example.org/docs/how-to-write-code.md')
  assert.match(update(), /0 files written, 0 removed/)
})

const original = 'understanding-check.md'
const oldGuide = 'docs/silozilla/' + original
const checkGuide = 'how-to-check-user-understanding.md'
const quizGuide = 'how-to-quiz-the-user-on-their-understanding.md'

const guideNames = [original, checkGuide, quizGuide]
const bundledGuide = guideNames.find(file => existsSync(join('docs', file)))
const template = read(join('docs', bundledGuide))

test('installing the original guide leaves possible future names alone', t => {
  const { project, publish, update, releaseGuide } = sandbox(t)
  releaseGuide(original)
  write(join(project, 'docs', checkGuide), 'My checklist')
  write(join(project, 'docs/silozilla', quizGuide), 'My quiz')
  publish(['one'], 'first')
  update()
  assert.equal(read(join(project, oldGuide)), template)
  assert.equal(read(join(project, 'docs', checkGuide)), 'My checklist')
  assert.equal(read(join(project, 'docs/silozilla', quizGuide)), 'My quiz')
})

for (const missing of [false, true]) {
  test('a renamed guide redirects links and replaces its lock entry' + (missing ? ' even if missing' : ''), t => {
    const { project, publish, update, releaseGuide } = sandbox(t)
    const file = path => join(project, path)
    const target = 'docs/silozilla/' + checkGuide
    releaseGuide(original)
    const lock = () => JSON.parse(read(file('silozilla-lock.json'))).files
    publish(['one'], 'first')
    update()
    const digest = lock()[oldGuide]
    if (missing) rmSync(file(oldGuide))
    write(file('README.md'), '[Quiz](./' + oldGuide + '#finish)')
    write(file('AGENTS.md'), 'Read ' + oldGuide + ' first.')
    write(file('docs/agents/guide.md'), '[Quiz](../silozilla/understanding-check.md#finish)')
    releaseGuide(checkGuide)
    update()
    assert.ok(!existsSync(file(oldGuide)))
    assert.equal(read(file(target)), template)
    assert.equal(read(file('README.md')), '[Quiz](./' + target + '#finish)')
    assert.ok(read(file('AGENTS.md')).startsWith('Read ' + target + ' first.'))
    assert.equal(read(file('docs/agents/guide.md')), '[Quiz](../silozilla/' + checkGuide + '#finish)')
    assert.equal(lock()[oldGuide], undefined)
    assert.equal(lock()[target], digest)
    assert.match(update(), /0 files written, 0 removed/)
  })
}

test('a rename stops for conflicting edits, then carries the local version over a clean destination', t => {
  const { project, publish, run, update, releaseGuide } = sandbox(t)
  const file = path => join(project, path)
  const target = 'docs/silozilla/' + quizGuide
  releaseGuide(original)
  publish(['one'], 'first')
  update()
  const before = read(file('silozilla-lock.json'))
  write(file(oldGuide), 'My quiz [end](understanding-check.md#finish)')
  write(file(target), 'Another local version')
  publish(['one'], 'second')
  releaseGuide(quizGuide)
  const result = run()
  assert.notEqual(result.code, 0)
  assert.ok(result.output.includes(oldGuide) && result.output.includes(target))
  assert.equal(read(file(oldGuide)), 'My quiz [end](understanding-check.md#finish)')
  assert.equal(read(file(target)), 'Another local version')
  assert.equal(read(file('silozilla-lock.json')), before)
  assert.match(read(file('.agents/skills/one/SKILL.md')), /first/)

  write(file(target), template)
  update()
  assert.equal(read(file(target)), 'My quiz [end](' + quizGuide + '#finish)')
  assert.ok(!existsSync(file(oldGuide)))
  const { files } = JSON.parse(read(file('silozilla-lock.json')))
  assert.equal(files[oldGuide], undefined)
  assert.equal(files[target], JSON.parse(before).files[oldGuide])
  assert.match(update(), /0 files written, 0 removed/)
})

for (const local of ['docs/understanding-check.md', oldGuide]) {
  test(`a rename consolidates untracked copies and rebases links in the edits at ${local}`, t => {
    const { project, publish, update, releaseGuide } = sandbox(t)
    const file = path => join(project, path)
    const target = 'docs/silozilla/' + quizGuide
    const copies = [oldGuide, 'docs/understanding-check.md', 'docs/legacy/understanding-check.md']
    const link = local === oldGuide ? '../about-project.md' : 'about-project.md'
    for (const path of copies) write(file(path), path === local ? `Local [project](${link})` : template)
    write(file('docs/unrelated.md'), template)
    write(file('README.md'), 'See docs/understanding-check.md and docs/legacy/understanding-check.md.')
    publish(['one'], 'first')
    releaseGuide(quizGuide)
    update()
    assert.equal(read(file(target)), 'Local [project](../about-project.md)')
    assert.equal(read(file('README.md')), 'See ' + target + ' and ' + target + '.')
    assert.equal(read(file('docs/unrelated.md')), template)
    for (const path of copies) assert.ok(!existsSync(file(path)))
    assert.match(update(), /0 files written, 0 removed/)
  })
}

test('a rename refuses an untracked symlink at the old guide path', { skip: process.platform === 'win32' }, t => {
  const { project, home, publish, run, releaseGuide } = sandbox(t)
  write(join(home, 'private.md'), 'Private')
  mkdirSync(join(project, 'docs/silozilla'), { recursive: true })
  symlinkSync(join(home, 'private.md'), join(project, oldGuide))
  publish(['one'], 'first')
  releaseGuide(checkGuide)
  const result = run()
  assert.notEqual(result.code, 0)
  assert.match(result.output, /symbolic link/)
  assert.equal(read(join(home, 'private.md')), 'Private')
  assert.ok(!existsSync(join(project, 'docs/silozilla', checkGuide)))
  assert.ok(!existsSync(join(project, 'skills-lock.json')))
})
