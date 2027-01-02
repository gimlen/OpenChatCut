# System Architecture of the Playbook

## Purpose
A portable operating model for AI-assisted engineering across software domains and stacks. This is a reusable standard, not an application starter or a prescribed architecture.

## Instruction layers
| Layer | Contents | Loading |
|---|---|---|
| Universal core | Safety, engineering principles, autonomy, evidence, ownership | Always available |
| Project profile | Product, users, constraints, architecture, stack, commands, risks | Project/task startup |
| Workflows | Intake, task lifecycle, architecture, review, testing, release | When relevant |
| Skills | Specialized repeatable procedures | On demand |
| Roles | Responsibility and delegation contracts | When delegating |
| Tool adapters | Codex, Claude Code, Copilot, browser chat, MCP, CI mappings | For active environment |
| Templates | ADRs, briefs, reports, project profiles, checkpoints, tool contracts | When creating artifacts |
| Evaluation fixtures | Representative tasks, expected behaviors, hard-fail conditions, grading | When validating the playbook |
| Deterministic controls | CI, permissions, hooks, branch protection, policy engines | Enforced outside the model |

A natural-language instruction guides behavior; it does not enforce an invariant. Use tests, access controls, hooks, and protected branches for stronger guarantees.

## Operational feedback loop
1. Define task outcome, acceptance criteria, risk, and execution mechanism.
2. Plan and implement with bounded ownership and permissions.
3. Verify with tests and retained evidence.
4. Evaluate independently where risk or subjectivity warrants it.
5. Convert consequential reproducible failures into evaluation fixtures.
6. Update the correct policy/workflow/skill/adapter/control layer and re-run relevant cases.

## Canonical sources
- Universal policy: `docs/`.
- Portable on-demand skills: `.agents/skills/`.
- Project-specific facts: the adopting project's profile and local instructions.
- Tool syntax: adapters, not universal policy.
- Evaluation fixtures: `evals/`.
- Research links: `references/`.

Avoid duplicating policy. Link to canonical rules; if platform conventions require copies, identify one source of truth and validate synchronization.

## Adoption
1. Pin a release or commit.
2. Copy or reference universal files.
3. Create a project profile using project intake.
4. Add only the platform adapters that are supported.
5. Enable deterministic controls appropriate to project risk.
6. Run a small baseline evaluation on representative tasks.
7. Revisit when architecture, team, or risk changes.

## Portability limits
No filename or skill mechanism is guaranteed across all clients. Some auto-load instructions; others require manual context or configuration. Test actual client behavior. A bootstrap file is a fallback entrypoint, not a claim of universal auto-discovery.
