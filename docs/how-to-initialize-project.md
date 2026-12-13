# How to initialize a project

## Inspect and agree

Inspect the target's instructions, code, tests and existing skill configuration. Choose the applicable path below and agree the scope and completion criteria before making changes. Reuse decisions already agreed with the user.

### Greenfield: new product

Agree the product purpose, stack, layout, scenario runner and base branch for changes and PRs.

### Brownfield: existing product

Agree a staged adoption plan and confirm the base branch for changes and PRs. Retain the stack, layout and regressions unless their changes are agreed. A move into `src/` is a separate migration decision, not a framework requirement.

Distinguish observed behaviour from approved requirements; bring conflicts to the user. Adopt executable scenarios one capability at a time, preserving distinct regression coverage and context before retiring old material.

## Apply the agreed setup

1. Initialize Git if needed. Ensure Matt Pocock Skills is installed for the participating agents and configured for this repository using the [upstream instructions](https://github.com/mattpocock/skills). Reuse existing installation and configuration; installed skills alone do not mean the repository is configured.
2. The updater links `AGENTS.md` to the shared rules in `docs/silozilla/` and imports `AGENTS.md` from Claude Code's instructions when detected. Check each agent loads the rules.
3. Fill `docs/about-project.md` with the agreed project settings and verified commands.

## Projects with manually copied guides

The updater consolidates SiloZilla guides with matching filenames under `docs/` into `docs/silozilla/`. It recognizes earlier templates by their hashes. An edited or unknown copy takes precedence over the bundled guide, even when an earlier run already installed a clean copy at the destination. The lock records the bundled version so later updates keep protecting local edits.

If two local versions differ, the command stops before updating either SiloZilla or Matt Pocock Skills. Merge the edits into the indicated destination and remove the redundant copy before rerunning.

The updater adjusts Markdown links to moved guides and relative links inside them. It replaces recognized inline rules in `AGENTS.md` and `CLAUDE.md` with references, keeping project-specific instructions. Check the migration diff for references outside Markdown, such as build scripts. Project settings stay in `docs/about-project.md` and `docs/agents/`.

## Updating an existing installation

Run `npx --yes --allow-git=root github:holohup/SiloZilla#main` from the project root. npm 12 disables Git packages by default. The flag applies only to this command.

The updater reads [Matt's plugin list](https://github.com/mattpocock/skills/blob/main/.claude-plugin/plugin.json) at the same commit as the skills. A wildcard install also picks up work in progress. Skill content can change while the plugin version stays the same.

Keep `silozilla-lock.json` with the shared guides. The updater compares local contents with the last installed hashes before replacing or removing files. It reports edited guides, changed skill folders and conflicting names. Review and merge those by hand.

Matt's scope comes from the skills CLI lockfiles. Native marketplace plugins have their own update mechanism and are invisible to this detection. Avoid installing the same skills twice for one agent.

## Verify setup

Verify agent discovery, project configuration and the commands that are available. Report separately what is configured, what behaviour has executable coverage, and what remains to migrate; completed setup does not imply completed behaviour migration.
