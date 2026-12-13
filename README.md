# Shared product, development and QA workspace

![SiloZilla: a cheerful Godzilla stomping silos labelled Product, Dev, and QA](assets/silozilla.png)

A thin framework over [Matt Pocock Skills](https://github.com/mattpocock/skills) that keeps product owners, developers and QA aligned through shared domain language and approved `.feature` scenarios. Scenarios become executable E2E specifications; code and ADRs preserve implementation and architectural decisions. This template adds collaboration and simplicity rules to the skills' engineering workflows.

**Dependencies:** Git and `tree`. The updater uses Node.js 22.20+ and npm. The application stack and scenario runner are chosen per project.

## How it works

Product, development and QA often keep separate descriptions of the same feature. Intent gets lost in handoffs, domain terms drift, and tests can end up checking something different from what the product owner meant. SiloZilla gives all three roles one shared workspace: a common domain language and approved `.feature` files that preserve both the intent and the examples of expected behaviour.

```mermaid
flowchart TD
    P["Product owner + agent: clarify intent and examples"]
    S["Approved .feature files: shared executable specification"]
    D["Developer + agent: agree architecture and plan the work"]
    T["Development: bind scenarios to E2E tests and implement with TDD"]
    Q["QA: verify behaviour and explore missing cases"]
    P --> S --> D --> T --> Q
    S -. "same scenarios" .-> Q
    D -. "unclear or changed behaviour" .-> P
    Q -. "missing or ambiguous cases" .-> P
```

1. **Agree the behaviour.** The agent grills the product owner about who needs the feature, why, its scope and concrete examples, then gets the owner's approval of the `.feature` scenarios.
2. **Plan the implementation.** Grill the developer against those scenarios: architecture, testable public interfaces and task breakdown. Link the plan and tickets to the approved scenarios.
3. **Make the agreement executable.** Connect scenarios to the product through step bindings and implement with TDD. Tests exercise observable product behaviour through UI, CLI or external API. Unit tests need explicit user approval for their scope.
4. **Verify and refine.** QA reads the original intent and runs the same scenarios, then explores gaps. Missing, ambiguous or changed behaviour goes back to the product owner for agreement before scenarios change.

The lasting specification stays in `features/<capability>/<slug>.feature`, versioned with the code. Feature descriptions preserve the product intent after temporary plans and tickets are removed. See the [collaboration workflow](docs/how-to-write-specs.md).

## Getting started

From the project root, run the same command for installation and updates.

```sh
npx --yes --allow-git=root github:holohup/SiloZilla#main
```

This runs the latest code from this repository. [npm 12 requires a per-command opt-in for Git packages](https://docs.npmjs.com/cli/v12/using-npm/config/#allow-git). On older npm versions you can omit `--allow-git=root`. After installation, agents that support skills can also run `/silozilla` or `$silozilla`.

SiloZilla always installs its guides and update skill in this project. The command detects [skills CLI](https://github.com/vercel-labs/skills) installations of Matt Pocock Skills and refreshes the published set in place. **Global updates affect all projects sharing that installation.** To select a scope explicitly, append `--project` or `--global`. If both exist the command requires a choice. On a fresh install it asks, defaulting to the project in non-interactive sessions.

On older projects the same command [moves existing guides](docs/how-to-initialize-project.md#projects-with-manually-copied-guides) into `docs/silozilla/`, preserves local edits and updates Markdown references. If two copies contain different local edits, it stops before making changes.

Review the migration diff and commit the project files and lockfiles together. On first adoption, ask your agent to follow [the project initialization guide](docs/how-to-initialize-project.md) to configure the tracker, domain docs and project commands.

## Sources and acknowledgements

- [Matt Pocock Skills](https://github.com/mattpocock/skills) supplies the engineering workflows this framework builds on
- [FerroxLabs/agents-md](https://github.com/FerroxLabs/agents-md) containing valuable instructions, copyright Sean Donahoe
- [Karpathy-inspired coding guidelines](https://github.com/multica-ai/andrej-karpathy-skills), for simplicity and surgical-changes rules
- [Rinat Abdullin’s materials](https://abdullin.com/) are the source of the `AICODE-` convention, executable specs and other ideas used here

