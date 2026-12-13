import { createHash } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { checkPath, readJson, stat } from './files.js'

const bundle = resolve(import.meta.dirname, '..')
const lock = 'silozilla-lock.json'
const instructions = 'docs/silozilla/shared-instructions.md'
const read = path => readFileSync(path, 'utf8')
const hash = text => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex')

function bundledFiles(agents) {
  const files = new Map()
  for (const name of readdirSync(join(bundle, 'docs'))) {
    if (name.endsWith('.md') && name !== 'about-project.md') {
      files.set('docs/silozilla/' + name, read(join(bundle, 'docs', name)))
    }
  }
  files.set(instructions, read(join(bundle, 'AGENTS.md')))
  const targets = new Set(['.agents/skills', ...agents.map(a => a.projectSkillsDir)])
  for (const name of readdirSync(join(bundle, 'skills'))) {
    const skill = join(bundle, 'skills', name, 'SKILL.md')
    if (!stat(skill)?.isFile()) continue
    for (const dir of targets) files.set(`${dir}/${name}/SKILL.md`, read(skill))
  }
  return files
}

function include(path, reference, line) {
  const content = stat(path) ? read(path) : ''
  if (!content.includes(reference)) appendFileSync(path, (content ? '\n\n' : '') + line + '\n')
}

export function prepareProject(agents) {
  const files = bundledFiles(agents)
  const claude = !stat('CLAUDE.md')?.isSymbolicLink() &&
    (stat('CLAUDE.md') || agents.some(a => a.id === 'claude-code'))
  for (const path of [lock, 'AGENTS.md', 'docs/about-project.md', ...files.keys()]) checkPath(path)
  const previous = readJson(lock, { files: {} }).files
  const skillDirs = new Set(['.agents/skills', ...agents.map(a => a.projectSkillsDir)])
  const obsolete = Object.keys(previous).filter(path => {
    if (files.has(path)) return false
    if (/^docs\/silozilla\/[a-z0-9-]+\.md$/.test(path)) return true
    const match = /^(.*)\/([a-z0-9-]+)\/SKILL\.md$/.exec(path)
    return match && skillDirs.has(match[1])
  })
  for (const path of obsolete) checkPath(path)

  return () => {
    const next = { ...previous }
    let changes = 0
    for (const path of [...files.keys(), ...obsolete]) {
      const current = stat(path) ? hash(read(path)) : undefined
      const incoming = files.has(path) ? hash(files.get(path)) : undefined
      if (current !== previous[path] && current !== incoming) {
        console.warn(`Kept local change: ${path}`)
        continue
      }
      if (current !== incoming) {
        if (incoming) {
          mkdirSync(dirname(path), { recursive: true })
          writeFileSync(path, files.get(path))
        } else {
          unlinkSync(path)
        }
        changes++
      }
      if (incoming) next[path] = incoming
      else delete next[path]
    }
    if (!stat('docs/about-project.md')) {
      writeFileSync('docs/about-project.md', read(join(bundle, 'docs/about-project.md')))
    }
    include('AGENTS.md', instructions, `Read ${instructions} at the start of each session.`)
    if (claude) include('CLAUDE.md', '@AGENTS.md', '@AGENTS.md')
    const json = JSON.stringify({ files: next }, null, 2) + '\n'
    if (!stat(lock) || read(lock) !== json) writeFileSync(lock, json)
    console.log(`SiloZilla (project): ${changes} guide or skill files changed.`)
  }
}
