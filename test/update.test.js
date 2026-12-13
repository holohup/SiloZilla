import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

const cli = resolve('src/cli.js')
const read = path => readFileSync(path, 'utf8')
function write(path, body) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, body)
}

function sandbox(t) {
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
  return { project, home, publish, run, update }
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
  assert.ok(existsSync(join(project, 'docs/silozilla/understanding-check.md')))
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
