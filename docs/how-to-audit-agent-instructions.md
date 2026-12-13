# How to audit agent instructions

Use this guide only when the user requests an audit of agent-facing text. Replace as much guidance as possible with executable constraints, then measure which remaining instructions earn their place in context.

## Inventory the repository

Snapshot all agent-facing prose, including root and nested `AGENTS.md` and `CLAUDE.md` files, `SKILL.md` files and their references, Cursor rules, architecture documents and Markdown specs. Record each path and its size in bytes. In shared documents, preserve requirements and decisions maintained for people.

Classify each statement by file and line range. Split statements that mix categories.

| Category | Action |
| --- | --- |
| Repeats code or types | Cite the authoritative definition and delete the duplicate. |
| Mechanically checkable | Replace the rule with a type, typed interface, compiler check, linter or test. |
| Requires expert judgement | Condense the decision and when it applies. Keep it as a candidate for evaluation. |

## Enforce before deleting

Wire each new check into the build or CI. Show that it catches a representative violation and passes on valid code before deleting the corresponding prose. Remove obsolete guidance and broken references. Reduce root instructions to decisions that automation cannot enforce.

## Plan the blind ablation

Choose one or two representative tasks from real repository work. Before any runs, record the exact prompts, objective scoring rubric, automated checks, stress tests, aggregation method and cutoff outside the trial workspaces. Specify how check failures affect scores.

For example, score each run out of ten and average the per-task medians. Keep the largest set that beats every smaller set by at least two points. Default to C if neither larger set qualifies.

Prepare three clean commits on the same base with the new checks in place. Verify that only the text under evaluation differs. Keep task inputs identical.

| Condition | Available guidance |
| --- | --- |
| A | Full original instructions, skills and supporting documents from the snapshot |
| B | Minimal root instructions plus domain-specific guidance only |
| C | Minimal root instructions alone, with no skills or additional agent documents |

## Run and score

Run three fresh, isolated attempts per task per condition in random order. Use the same model, settings, tools, dependencies and budget. Prevent access to other variants, prior conversations, solutions and grading materials.

Inspect each initial context and tool transcript for leakage. Track text injected into the system prompt, skill descriptions, explicit file reads and search excerpts separately. Mark unavailable evidence as unknown. Replace contaminated runs with fresh ones.

Diff each attempt against its own starting commit. Strip branch names, commit hashes, notes and identifying metadata from diffs and build artifacts. Shuffle them under anonymous IDs. Give a separate judge model only the task, rubric and anonymised outputs. Run the same automated checks and stress tests on every submission. Freeze scores before revealing conditions.

## Report and prune

Tabulate each task and condition with bytes available, context actually loaded where measurable, all three scores, median and check results. Show the aggregate scores and cutoff decision. List documents and skills never opened, flagging any injected automatically. Show where extra text helped or hurt and which failures recurred.

Apply the recorded cutoff and remove guidance that fails it. Limit conclusions to the tasks and sets tested. To attribute an effect to one file or rule, repeat the comparison varying only that item. If isolation or blind scoring was unavailable, report the gap and leave untested candidates undecided.

Turn recurring mistakes into tests or lint rules. Update the inventory with each decision, replacement check and final byte count. Rerun the checks and report the results.
