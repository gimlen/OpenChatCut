# Risk-Based Testing Strategy

Derive tests from requirements, architecture, and failure modes. A testing pyramid is a heuristic, not a universal quota.

## Test layers
- **Static:** formatting, lint, types, schemas, policy, dependency and secret scans.
- **Unit:** isolated business rules, algorithms, transformations, edge cases.
- **Component:** meaningful module with controlled dependencies.
- **Integration:** real interaction between components, persistence, queues, external adapters.
- **Contract:** compatibility of APIs, events, schemas, service expectations.
- **End-to-end:** critical journeys across the application boundary.
- **Smoke:** minimal high-signal checks for basic usability of a build/deployment.
- **Visual:** rendered UI comparison for stable, high-value states.
- **Accessibility:** automated checks plus keyboard/assistive-technology review as appropriate.
- **Performance/resilience:** latency, throughput, resource use, overload, timeouts, retries, recovery.
- **Security:** authorization, authentication, input handling, abuse, dependency/configuration risks.

Not every project needs every layer. The project profile explains chosen coverage and omissions.

## Test design
For each critical requirement define observable outcome; positive, negative, boundary, and failure cases; permissions/trust boundaries; data setup/cleanup and determinism; cheapest reliable test layer; retained evidence.

Prefer isolated deterministic tests, controlled clocks/randomness, stable fixtures, explicit cleanup, and event/state assertions over arbitrary sleeps.

## Test automation assets
Tests and reusable test helpers are maintained in the repository, organized by test layer and responsibility. Prefer the existing test framework, fixtures, and shared helpers. Do not repeatedly invent large inline PowerShell/shell test harnesses or ask the developer to paste long scripts into a terminal.

Before adding automation, inspect the existing test tree, scripts, package/task commands, and CI configuration. Extend the canonical runner where suitable. Put operational runners under the established `scripts/` structure and automated tests under `tests/` (or the project's established equivalents). Keep generated reports/screenshots/traces separate from source and apply retention rules.

Give developers concise commands to invoke checked-in test runners. A command is not evidence that a test passed; report actual execution status and attach or summarize the resulting evidence.

## Execution order
Fast static/focused unit checks; component/integration checks; targeted E2E/smoke; broader regression; visual/accessibility/performance/security/resilience checks by risk. Investigate flaky failures; do not hide them through endless reruns.

## Quality gates
Each gate needs an owner, pass/fail condition, and exception path. Coverage percentage is not test quality. Require stronger evidence for security-sensitive, data-destructive, financial, or production-critical changes.

## Reports
Record commit SHA, environment, tool/browser versions, commands, duration, passed/failed/skipped counts, retries/flakes, artifact links, and known gaps. Distinguish not run, blocked, failed, and passed.
