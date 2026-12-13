import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export const stat = path => lstatSync(path, { throwIfNoEntry: false })

export function checkPath(path, root = process.cwd()) {
  for (let p = resolve(path); p !== root && p !== dirname(p); p = dirname(p)) {
    if (stat(p)?.isSymbolicLink()) throw Error(`Refusing to write through a symbolic link at ${p}`)
  }
}

export function readJson(path, fallback) {
  return stat(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback
}

// AICODE-NOTE: skills 1.10.1 stores Git tree IDs in older global locks and
// SHA-256 over sorted, LF-normalized files in project and fallback locks.
export function matchesLock(dir, expected) {
  if (!expected) return false
  const files = []
  function gitId(type, bytes) {
    return createHash('sha1').update(`${type} ${bytes.length}\0`).update(bytes).digest()
  }
  function tree(path, prefix) {
    const entries = []
    for (const item of readdirSync(path, { withFileTypes: true })) {
      const file = join(path, item.name)
      const name = prefix + item.name
      let mode, id
      if (item.isDirectory()) {
        mode = '40000'
        id = tree(file, name + '/')
      } else if (item.isFile()) {
        mode = stat(file).mode & 0o111 ? '100755' : '100644'
        let data = readFileSync(file)
        if (!data.includes(0)) data = Buffer.from(data.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')
        files.push({ name: Buffer.from(name), data })
        id = gitId('blob', data)
      } else {
        throw Error(`Cannot verify ${file}`)
      }
      const key = Buffer.from(item.name + (item.isDirectory() ? '/' : ''))
      entries.push({ key, bytes: Buffer.concat([Buffer.from(`${mode} ${item.name}\0`), id]) })
    }
    entries.sort((a, b) => Buffer.compare(a.key, b.key))
    return gitId('tree', Buffer.concat(entries.map(e => e.bytes)))
  }
  const gitHash = tree(dir, '').toString('hex')
  if (expected.length === 40) return gitHash === expected
  const hash = createHash('sha256')
  for (const { name, data } of files.sort((a, b) => Buffer.compare(a.name, b.name))) {
    hash.update(name).update(`\0${data.length}\0`).update(data)
  }
  return hash.digest('hex') === expected
}
