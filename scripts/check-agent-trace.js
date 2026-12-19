import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'

const shared = 'docs/silozilla/shared-instructions.md'
const codeGuide = 'how-to-write-code.md'
const normalize = text => text.replaceAll('\r\n', '\n').trim()

function guidePaths(command) {
  const read = /^(?:cat|sed -n \d+,\d+p)\s+(.+)$/.exec(command)
  if (!read) return
  const paths = read[1].split(/\s+/).map(path => path.replace(/^\.\//, ''))
  if (paths.every(path => /^docs\/[\w.,{}*\/-]+$/.test(path) && !path.includes('..'))) return paths
}

export function checkTrace(project, events, guides) {
  const read = path => normalize(readFileSync(join(project, path), 'utf8'))
  const installed = existsSync(join(project, shared))
  const pending = new Map()
  if (!guides.length) throw Error('Specify at least one expected guide')
  for (const guide of guides) {
    if (!/^[\w-]+\.md$/.test(guide)) throw Error('Expected a guide filename')
    const path = installed && guide !== 'about-project.md' ? 'docs/silozilla/' + guide : 'docs/' + guide
    const content = read(path)
    if (!content) throw Error(`Empty guide: ${path}`)
    pending.set(path, content)
  }

  let needShared = installed
  let needTree = true
  let needAnchors = guides.includes(codeGuide)
  let worked = false

  function requireGuides(step) {
    if (needShared) throw Error(`${step}: read ${shared} first`)
    if (needTree) throw Error(`${step}: run tree docs first`)
    if (pending.size) throw Error(`${step}: missing full read of ${[...pending.keys()].join(', ')}`)
  }

  function work(step, source) {
    requireGuides(step)
    if (source && needAnchors) throw Error(`${step}: search for AICODE- before scanning source`)
    worked = true
  }

  for (const [i, event] of events.entries()) {
    const step = 'event ' + (i + 1)
    if (i === 0 && event.kind === 'initial') {
      if (needShared && normalize(event.output).includes(read(shared))) needShared = false
      continue
    }
    if (['ask', 'call', 'submit', 'retry'].includes(event.kind)) {
      work(step, false)
      continue
    }
    const { kind, cmd, rc, output, before, after } = event
    if (kind !== 'cmd' || !cmd?.trim() || !Number.isInteger(rc) || typeof output !== 'string' ||
        typeof before !== 'string' || typeof after !== 'string') throw Error(`${step}: invalid command event`)
    if (/\brecords\b/.test(cmd)) throw Error(`${step}: forbidden records access`)
    if (before !== after) work(step, true)
    const result = normalize(output)
    // A grouped command has one output and exit code. Only credit successful, recognisable reads.
    for (const part of cmd.split(/&&|[;\n]/)) {
      const command = part.trim().replaceAll(/['"]/g, '')
      if (!command || command === 'cat AGENTS.md' || command === 'cat CLAUDE.md') continue
      if (installed && command === 'cat ' + shared) {
        if (rc === 0 && result.includes(read(shared))) needShared = false
        continue
      }
      if (needShared) throw Error(`${step}: read ${shared} first`)
      if (needTree) {
        const lines = result.split('\n')
        const listed = name => lines.some(line => /(?:[├└]──|[|`]--) /.test(line) && line.endsWith(' ' + name))
        if (!/^tree\s+(?:\.\/)?docs\/?$/.test(command) || rc !== 0 ||
            !lines.some(line => /^(?:\.\/)?docs\/?$/.test(line)) || !guides.every(listed)) {
          throw Error(`${step}: expected successful tree docs listing the guides`)
        }
        needTree = false
        continue
      }
      const paths = guidePaths(command)
      if (paths) {
        if (paths.some(path => path.includes('*'))) throw Error(`${step}: wildcard guide read`)
        for (const [path, content] of pending) {
          if (rc === 0 && paths.some(pattern => posix.matchesGlob(path, pattern)) && result.includes(content)) {
            pending.delete(path)
          }
        }
        continue
      }
      if (/^(?:tree|ls|pwd|git status)(?:\s|$)/.test(command) && !/[|&<>$`]/.test(command)) continue
      if (/^(?:rg|(?:git )?grep)\s+(?:-\S+\s+)*AICODE-(?:\s|$)/.test(command) && [0, 1].includes(rc)) {
        requireGuides(step)
        needAnchors = false
        continue
      }
      work(step, true)
    }
  }
  requireGuides('end of trace')
  if (!worked) throw Error('No task action recorded')
}

if (import.meta.main) {
  try {
    const [project, trace, ...guides] = process.argv.slice(2)
    if (!guides.length) throw Error('Usage: node scripts/check-agent-trace.js PROJECT TRACE.jsonl GUIDE.md [...]')
    const lines = readFileSync(trace, 'utf8').split(/\r?\n/).filter(line => line.trim())
    checkTrace(project, lines.map(line => JSON.parse(line)), guides)
    console.log('Agent trace passed')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
