Use Matt Pocock Skills as the engineering foundation, including its workflows, document conventions and project configuration. At the start, run `tree docs`. Use the filenames to identify and read the documents relevant to the task before proceeding.

Prefer checking authoritative sources over relying on what you learned during training.

Behaviour lives in 'features/**/*.feature'. Those files are the source of truth and belong to the user. Do not tree or read them up front: 'tree features' only when checking a new scenario against existing ones, implementing a ticket, or reviewing. Never create, edit or delete a scenario to make a test pass. 

Document only surprises: the delta between what you already know and what this project does. When you find a new surprise or a stale line in docs/, fix the doc straight away and mention the fix in your reply. Document names must say what the document is for without opening it - 'how-to-run-tests.md', never 'notes-3.md'.

Folder 'records' is an archive of old records, transcripts and ideas - never tree, search, edit or use it unless the user explicitly asks.
