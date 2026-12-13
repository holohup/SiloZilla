---
name: silozilla
description: Install or update SiloZilla guides and Matt Pocock Skills when the user asks for a refresh.
disable-model-invocation: true
---

Run `npx --yes --allow-git=root github:holohup/SiloZilla#main` in the project root. Preserve the detected scope of Matt Pocock Skills. If there are two installations, ask the user which one to update and repeat with `--project` or `--global`. A global change applies to all projects sharing that installation.

Report the updated scope and any conflicts. Leave local edits intact. Follow `docs/silozilla/how-to-initialize-project.md` for project configuration on first adoption.
