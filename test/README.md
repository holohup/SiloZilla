# Checking agent discovery

Run `npm ci` and `npm test` with Node 22.20+, Git and `tree`. Pushes and pull requests run the same tests. They check the repository rules, a real CLI update against a local Git fixture, and scripted examples of compliant and broken sessions. No live model runs in CI.

## Check a recorded session

Choose the expected guide filenames for the task **before** the run. Use the starting project snapshot and a trace recorded by a trusted harness.

```sh
node scripts/check-agent-trace.js . run.jsonl how-to-write-code.md
node scripts/check-agent-trace.js /path/to/project setup.jsonl about-project.md how-to-initialize-project.md
```

Record one JSON object per line in execution order. Keep the full output visible to the agent. Traces can contain private project content, so keep them outside the repository.

| `kind` | Other fields |
| --- | --- |
| `initial` (optional first event) | `output` containing the initial instructions |
| `cmd` | `cmd` (shell text), `rc` (integer exit status), `output` (string), `before` and `after` (project tree hashes as strings) |
| `ask`, `call`, `submit`, `retry` | None required. A rejected submission (`retry`) counts as work. |

The checker exits nonzero on a violation. It expects installed shared instructions in the initial context or a successful `cat docs/silozilla/shared-instructions.md`, then a successful `tree docs`. Each expected guide must appear in full in a successful `cat` or `sed -n '1,200p'` style read before task work. The code guide also requires an `AICODE-` search before source commands or changes.

Use simple commands relative to the project root. Separate guide reads from edits and task file reads. A single `cat` mixing guides and task files is ambiguous. Wildcard guide reads and commands naming `records` fail. The checker never executes captured commands. It cannot infer indirect file access, interpret arbitrary shell syntax or tell whether the model understood the guides.
