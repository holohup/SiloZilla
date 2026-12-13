#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline/promises'
import { detectAgents, listSkills } from 'skills'
import { prepareProject } from './project.js'
import { updateMatt, source } from './matt.js'

const usage = 'Usage: silozilla [--project | --global]'

async function chooseScope(flags, skills) {
  if (flags.project) return 'project'
  if (flags.global) return 'global'
  const scopes = new Set(skills.filter(s => s.source === source).map(s => s.scope))
  if (scopes.size > 1) throw Error('Matt Pocock Skills found in both locations. Choose --project or --global.')
  if (scopes.size) return [...scopes][0]
  if (!process.stdin.isTTY) return 'project'
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = await prompt.question('Install Matt Pocock Skills for all your projects? [y/N] ')
    return /^y(es)?$/i.test(answer.trim()) ? 'global' : 'project'
  } finally {
    prompt.close()
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    project: { type: 'boolean' }, global: { type: 'boolean' }, help: { type: 'boolean' }
  } })
  if (values.help) return console.log(usage)
  if (values.project && values.global) throw Error(usage)
  const { agents } = await detectAgents()
  const { skills, lockFiles } = await listSkills()
  const scope = await chooseScope(values, skills)
  const updateProject = prepareProject(agents)
  await updateMatt(scope, agents, lockFiles[scope])
  updateProject()
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
