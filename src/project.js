import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { checkPath, stat } from './files.js'
import { projectMarkdown, rewriteLinks } from './references.js'
import legacy from './legacy-hashes.json' with { type: 'json' }

const bundle = resolve(import.meta.dirname, '..')
const lock = 'silozilla-lock.json'
const instructions = 'docs/silozilla/shared-instructions.md'
const previousGuideNames = new Map([
  ['how-to-check-user-understanding.md', 'understanding-check.md'],
  ['how-to-quiz-the-user-on-their-understanding.md', 'understanding-check.md']
])
const read = path => readFileSync(path, 'utf8')
const hash = text => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex')

function bundledFiles(skillDirs) {
  const files = new Map()
  for (const name of readdirSync(join(bundle, 'docs'))) {
    if (name.endsWith('.md') && name !== 'about-project.md') {
      files.set('docs/silozilla/' + name, read(join(bundle, 'docs', name)))
    }
  }
  files.set(instructions, read(join(bundle, 'AGENTS.md')))
  for (const name of readdirSync(join(bundle, 'skills'))) {
    const skill = join(bundle, 'skills', name, 'SKILL.md')
    if (!stat(skill)?.isFile()) continue
    for (const dir of skillDirs) files.set(`${dir}/${name}/SKILL.md`, read(skill))
  }
  return files
}

function findGuides(files, markdown) {
  const guides = new Map()
  const moves = new Map()
  for (const path of files.keys()) {
    if (!path.startsWith('docs/silozilla/')) continue
    const name = posix.basename(path)
    const names = [name]
    const previous = previousGuideNames.get(name)
    if (previous && !files.has('docs/silozilla/' + previous)) {
      const installed = 'docs/silozilla/' + previous
      if (moves.has(installed)) throw Error(`Multiple guides replace ${installed}`)
      // The Markdown scan omits symlinks and missing files that other guides may still link to.
      checkPath(installed)
      moves.set(installed, path)
      names.push(previous)
    }
    for (const source of names) {
      const old = 'docs/' + source
      checkPath(old)
      moves.set(old, path)
    }
    const copies = markdown.filter(p => p.startsWith('docs/') && p !== path && names.includes(posix.basename(p)))
    guides.set(path, copies)
    for (const copy of copies) moves.set(copy, path)
  }
  return { guides, moves }
}

function migrateGuide(paths, target, incoming, previous, load, moves) {
  const edits = new Map()
  for (const path of [target, ...paths]) {
    const body = load(path)
    if (body === undefined) continue
    const digest = hash(body)
    if (digest === hash(incoming) || digest === previous[path]) continue
    // Only exact copies of guides shipped before lockfiles are safe to replace.
    if (!previous[path] && legacy[posix.basename(path)]?.includes(digest)) continue
    const updated = rewriteLinks(body, path, target, moves)
    edits.set(hash(updated), { path, body: updated })
  }
  if (edits.size > 1) {
    const names = [...edits.values()].map(edit => edit.path)
    throw Error(`Conflicting local edits. Merge these files into ${target} before updating: ${names.join(', ')}`)
  }
  return [...edits.values()][0]?.body ?? incoming
}

function updateInstructions(agents, files, moves, load, put) {
  // Preserve project-specific paragraphs when replacing the old inline template.
  const shared = new Set(legacy['AGENTS.md'])
  for (const paragraph of files.get(instructions).split(/\r?\n\s*\r?\n/)) shared.add(hash(paragraph.trim()))
  function include(path, reference, line) {
    const original = load(path) ?? ''
    const eol = original.includes('\r\n') ? '\r\n' : '\n'
    const paragraphs = original.split(/\r?\n\s*\r?\n/)
    const local = paragraphs.filter(p => !shared.has(hash(p.trim())))
    const body = local.length === paragraphs.length ? original : local.join(eol + eol)
    const updated = rewriteLinks(body, path, path, moves)
    const separator = updated ? (updated.endsWith('\n') ? eol : eol + eol) : ''
    put(path, updated.includes(reference) ? updated : updated + separator + line + eol)
  }
  include('AGENTS.md', instructions, `Read ${instructions} at the start of each session.`)
  if (!stat('CLAUDE.md')?.isSymbolicLink() && (stat('CLAUDE.md') || agents.some(a => a.id === 'claude-code'))) {
    include('CLAUDE.md', '@AGENTS.md', '@AGENTS.md')
  }
}

export function prepareProject(agents) {
  const skillDirs = new Set(['.agents/skills', ...agents.map(a => a.projectSkillsDir)])
  const files = bundledFiles(skillDirs)
  const originals = new Map()
  const writes = new Map()
  const removals = new Set()

  function load(path) {
    if (!originals.has(path)) {
      checkPath(path)
      originals.set(path, stat(path) ? read(path) : undefined)
    }
    return originals.get(path)
  }
  function put(path, body) {
    if (load(path) !== body) writes.set(path, body)
  }

  const manifest = load(lock)
  const previous = manifest === undefined ? {} : JSON.parse(manifest).files
  const next = { ...previous }
  const markdown = [...projectMarkdown()]
  const { guides, moves } = findGuides(files, markdown)
  for (const [path, copies] of guides) {
    const source = path === instructions ? 'AGENTS.md' : 'docs/' + posix.basename(path)
    files.set(path, rewriteLinks(files.get(path), source, path, moves))
    for (const copy of copies) removals.add(copy)
  }
  for (const [path, incoming] of files) {
    const current = load(path)
    const copies = guides.get(path)
    const desired = hash(incoming)
    if (copies?.length) {
      const body = migrateGuide(copies, path, incoming, previous, load, moves)
      put(path, body)
      if (body !== incoming) console.warn(`Kept local change: ${path}`)
    } else {
      const actual = current === undefined ? undefined : hash(current)
      if (actual !== previous[path] && actual !== desired) {
        if (current !== undefined && guides.has(path)) put(path, rewriteLinks(current, path, path, moves))
        console.warn(`Kept local change: ${path}`)
        continue
      }
      if (actual !== desired) put(path, incoming)
    }
    // Track the upstream hash even when a local edit moved to the new path.
    next[path] = desired
  }

  for (const path of Object.keys(previous)) {
    if (files.has(path)) continue
    const skill = /^(.*)\/([a-z0-9-]+)\/SKILL\.md$/.exec(path)
    if (!/^docs\/silozilla\/[a-z0-9-]+\.md$/.test(path) && !skillDirs.has(skill?.[1])) continue
    const body = load(path)
    if (body !== undefined && !removals.has(path)) {
      if (hash(body) !== previous[path]) {
        console.warn(`Kept local change: ${path}`)
        continue
      }
      removals.add(path)
    }
    delete next[path]
  }

  for (const path of markdown) {
    if (files.has(path) || removals.has(path) || path === 'AGENTS.md' || path === 'CLAUDE.md') continue
    const body = read(path)
    const updated = rewriteLinks(body, path, path, moves)
    if (body !== updated) {
      originals.set(path, body)
      writes.set(path, updated)
    }
  }
  if (load('docs/about-project.md') === undefined) {
    put('docs/about-project.md', read(join(bundle, 'docs/about-project.md')))
  }
  updateInstructions(agents, files, moves, load, put)
  put(lock, JSON.stringify({ files: next }, null, 2) + '\n')

  return () => {
    for (const [path, original] of originals) {
      checkPath(path)
      if (original !== (stat(path) ? read(path) : undefined)) {
        throw Error(`File changed during update: ${path}. Run again.`)
      }
    }
    for (const [path, body] of writes) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, body)
    }
    for (const path of removals) unlinkSync(path)
    console.log(`SiloZilla (project): ${writes.size} files written, ${removals.size} removed.`)
  }
}
