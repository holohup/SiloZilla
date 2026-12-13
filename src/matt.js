import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { getSupportedAgents, installSkills, removeSkills, resolveSource } from 'skills'
import { checkPath, matchesLock, readJson, stat } from './files.js'

export const source = 'mattpocock/skills'
const plugin = 'mattpocock-skills'

export async function updateMatt(scope, agents, lockPath) {
  const global = scope === 'global'
  const root = global ? homedir() : process.cwd()
  const canonical = join(root, '.agents/skills')
  const targets = [
    getSupportedAgents().find(a => a.id === 'universal'),
    ...agents.filter(a => !global || a.globalSkillsDir)
  ]
  const dirs = new Set([canonical])
  const required = new Set([canonical])
  for (const agent of targets) {
    const dir = global ? agent.globalSkillsDir : resolve(agent.projectSkillsDir)
    dirs.add(dir)
    if (!agent.universal) required.add(dir)
  }
  for (const dir of dirs) checkPath(dir, root)
  checkPath(lockPath, root)
  const entries = readJson(lockPath, { skills: {} }).skills

  function safe(name) {
    const entry = entries[name]
    if (entry && (entry.source !== source || entry.skillName)) return false
    for (const dir of dirs) {
      const path = join(dir, name)
      const info = stat(path)
      if (!info) continue
      if (!entry) return false
      if (info.isSymbolicLink() && dir !== canonical && realpathSync(path) === join(canonical, name)) continue
      if (!info.isDirectory() || !matchesLock(path, entry.computedHash ?? entry.skillFolderHash)) return false
    }
    return true
  }

  const remote = await resolveSource(source, { ref: 'main' })
  try {
    const names = new Set(remote.skills.filter(s => s.pluginName === plugin).map(s => s.name))
    if (!names.size || !remote.source.commit) throw Error('Cannot verify the published Matt Pocock Skills set.')
    const previous = Object.keys(entries).filter(name => entries[name].source === source)
    const install = []
    const remove = []
    for (const name of new Set([...names, ...previous])) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || !safe(name)) {
        console.warn(`Kept local or unverified skill: ${name}`)
      } else if (!names.has(name)) {
        remove.push(name)
      } else if (entries[name]?.commit !== remote.source.commit || [...required].some(dir => !stat(join(dir, name)))) {
        install.push(name)
      }
    }
    const options = { scope, agents: targets.map(a => a.id), telemetry: false }
    if (install.length) {
      const result = await installSkills(remote, {
        ...options, skills: install, duplicates: 'error', symlinks: 'reject'
      })
      for (const failure of result.failed) throw Error(failure.message)
    }
    if (remove.length) {
      const result = await removeSkills(remove, options)
      for (const failure of result.failed) throw Error(failure.message)
    }
    console.log(`Matt Pocock Skills (${scope}) at ${remote.source.commit}: ${install.length} installed or updated, ${remove.length} removed.`)
  } finally {
    await remote.dispose()
  }
}
