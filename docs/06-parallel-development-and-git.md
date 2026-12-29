# Parallel Development and Git Workflow

Parallelism is safe only when ownership and integration boundaries are explicit.

## Before parallel work
1. Decompose the goal into independently verifiable work packages.
2. Define shared interfaces, schemas, API contracts, and migration ownership first.
3. Assign one primary writer per file or tightly coupled component.
4. Identify shared files that are coordinator-only.
5. Define branch names, base commit, acceptance criteria, and integration order.
6. Isolate test environments and mutable shared resources.

## Branch model
Use one short-lived branch per independently owned task/agent, from a recorded base commit. Keep commits focused. Do not force-push shared branches without coordination. Open a PR for review where supported. Rebase/merge only under the project's policy; never overwrite another agent's work silently.

Suggested names: `agent/<role-or-task>/<short-description>` or `feature/<ticket>-<short-description>`.

## Ownership
- One writer per path at a time.
- Shared contracts and migration files have an explicit owner.
- Changes outside assigned scope require coordination.
- Serialize overlapping changes to lockfiles, generated files, root configuration, and shared schemas.
- If overlap is unavoidable, one integrator applies the combined change.

## Integration
Check base freshness; inspect changed paths and diff; run targeted tests; integrate in dependency order; run cross-component tests; resolve conflicts semantically; verify the integrated tree. Green branches do not prove the combined result works.

## Browser-based AI clients
A browser chat may have GitHub access but no local shell, filesystem, or browser session. Distinguish repository operations, local operations the user must run, cloud CI results, and artifacts that must be attached. A handoff includes commit SHA, branch, exact command, environment, test result, artifact URL/path, and screenshots/logs. Never claim local execution based on repository access alone.

Use separate test databases, namespaces, ports, credentials, or fixtures for parallel jobs. Apply concurrency controls to deployments and mutable shared resources.
