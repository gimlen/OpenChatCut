# Engineering playbook adopted by OpenChatCut

## Provenance

- Source attachment: `New-main.zip`.
- SHA-256: `3ace52a8e53087955d19ca4ce8bf853ec98989965de31aa849c7dce143d45335`.
- The archive was inspected on 2026-12-29. It is a universal AI engineering playbook, not an OpenChatCut project template.

## Imported into this repository

The selected core documents, templates, and five skills below are derived from the archive and have been shortened or adapted for OpenChatCut. The skills preserve the original topics and triggers, but are not byte-for-byte copies. The project entry point is tailored to this codebase:

- `docs/00-system-architecture.md`
- `docs/01-universal-principles.md`
- `docs/03-architecture-decisions.md`
- `docs/04-task-lifecycle.md`
- `docs/06-parallel-development-and-git.md`
- `docs/07-testing-strategy.md`
- `docs/09-security-and-trust.md`
- `docs/19-research-first-development.md`
- `templates/adr.md`, `templates/research-brief.md`, and `templates/task-brief.md`
- Five adapted skills under `.agents/skills/`: architecture review, code review, instruction audit, technology research, and test planning.
- `BOOTSTRAP.md` — project-aware fallback instructions for clients that do not automatically load `AGENTS.md`.
- `references/implementation-patterns/` — durable, version-pinned research and implementation references.

`AGENTS.md` is an OpenChatCut-specific adaptation, not a verbatim copy of the archive's generic root instructions. The imported docs remain the canonical portable guidance; project-specific boundaries and current product conventions belong in `AGENTS.md` and the relevant OpenChatCut subsystem documents.

## Adoption rules

1. Load a skill only when its description matches the current task; do not force every skill into every session.
2. Keep universal policy, project facts, workflows, skills, templates, generated schemas, and deterministic CI controls separate.
3. Do not duplicate rules in multiple places. Link to the canonical document and update the project-specific entry point when the source of truth changes.
4. Re-check the actual branch, repository tree, tool availability, and client behavior. The archive's platform/tool recommendations are not guarantees about the current environment.
5. Treat examples and reference repositories as evidence to inspect, not as dependencies or permission to copy code.

## Deliberately not imported

The full ZIP is not mirrored file-for-file. ChatGPT/free-tool catalog material, browser-chat automation recipes, evaluation cases, and optional scanner/Playwright examples are not loaded as mandatory OpenChatCut rules. They can be adopted separately if a concrete project need appears. This avoids turning a project-specific engineering baseline into an unmaintained copy of unrelated platform guidance.
