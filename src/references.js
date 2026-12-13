import { readdirSync } from 'node:fs'
import { posix } from 'node:path'

const skip = new Set(['records', 'features', 'node_modules', 'vendor', 'dist', 'build', 'target'])
const instructionDirs = new Set(['.github', '.claude', '.codex', '.cursor', '.gemini'])

export function* projectMarkdown(dir = '.') {
  const entries = readdirSync(dir, { withFileTypes: true })
  if (dir !== '.' && entries.some(e => e.name === '.git')) return
  for (const entry of entries) {
    const name = entry.name
    const path = posix.join(dir, name)
    if (entry.isDirectory()) {
      if (skip.has(name) || (name.startsWith('.') && !instructionDirs.has(name))) continue
      if (dir === '.claude' && name === 'skills') continue
      yield* projectMarkdown(path)
    } else if (entry.isFile() && /\.(?:md|mdx|mdc|markdown)$/i.test(name)) {
      yield path
    }
  }
}

export function rewriteLinks(body, from, to, moves) {
  function redirect(url, prose = false) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(url)) return url
    const path = url.split(/[?#]/, 1)[0]
    const suffix = url.slice(path.length)
    if (path.startsWith('/')) return '/' + (moves.get(path.slice(1)) ?? path.slice(1)) + suffix
    const rootPath = path.replace(/^\.\//, '')
    if (prose && rootPath.startsWith('docs/')) {
      return moves.has(rootPath) ? path.replace(rootPath, moves.get(rootPath)) + suffix : url
    }
    const old = posix.join(posix.dirname(from), path)
    const target = moves.get(old) ?? moves.get(rootPath) ?? old
    if (prose && old === target && !path.startsWith('.') && path !== 'about-project.md') return url
    if (old === target && from === to) return url
    const relative = posix.relative(posix.dirname(to), target) || '.'
    const prefix = path.startsWith('./') && !relative.startsWith('.') ? './' : ''
    return prefix + relative + suffix
  }

  // Match links and paths in a single pass so a moved guide's links are only rebased once.
  const reference = /(\]\(\s*|^[ \t]*\[[^\]\n]+\]:\s*|\b(?:href|src)=["'])(?:<([^>\n]+)>|([^\s)"'<>]+))|(?<![\w/:.-])([\w./-]+\.md)\b/gim
  return body.replace(reference, (_, prefix, wrapped, bare, prose) => {
    if (prose) return redirect(prose, true)
    return prefix + (wrapped ? '<' + redirect(wrapped) + '>' : redirect(bare))
  })
}
