# OpenChatCut Bootstrap Instructions

Use this file when an AI coding client does not automatically load the repository's `AGENTS.md`.

1. Inspect the repository branch, HEAD, worktree status, and recent changes before making edits.
2. Read `AGENTS.md`, `README.md`, and `docs/engineering-playbook/README.md`.
3. Read the relevant OpenChatCut architecture docs, feature docs, ADRs, and focused skills in `.agents/skills/`.
4. State the product goal, the part of the current architecture involved, constraints, and facts versus assumptions.
5. Preserve established OpenChatCut boundaries: media asset storage, project store, timeline, Remotion renderer, Agent tools, and server plugin APIs.
6. For a new capability, unfamiliar code area, or material technical change, follow `docs/19-research-first-development.md` and update `references/implementation-patterns/` before coding.
7. Define observable acceptance criteria and an appropriate test plan before non-trivial implementation.
8. Use one task branch from a recorded base SHA. Do not write to `main`, force-push, merge, deploy, or change permissions without explicit authorization.
9. Inspect existing scripts and test runners before adding automation. Never claim a test or local command ran unless the output was observed.
10. Keep secrets server-side. Do not expose local paths, private reference audio, model weights, or generated media in Git or logs unnecessarily.
11. Keep local inference optional and paid/cloud services non-mandatory.
12. Report branch and commit, changed paths, decisions, checks actually run, checks not run, remaining risks, and the next owner action.

GitHub repository access is not local filesystem, terminal, GPU, or model-server access. Distinguish changes committed remotely from checks that require the owner's checkout and hardware.
