---
name: test-planning
description: Create a risk-based verification plan for a software change, feature, system, or release. Use when acceptance criteria, test coverage, automation, or verification evidence must be designed.
---

# Test Planning

1. Read task brief, project profile, architecture boundaries, and existing tests.
2. Convert acceptance criteria into observable assertions.
3. Identify failure modes, edge cases, permissions, data boundaries, and external dependencies.
4. Select the cheapest reliable layer: static, unit, component, integration, contract, E2E, smoke, visual, accessibility, performance, resilience, or security.
5. Define fixtures, isolation, cleanup, deterministic clocks/randomness, and environment.
6. Prioritize critical paths and high-impact failures.
7. Identify manual checks and human approvals.
8. Specify exact commands, expected outcomes, artifacts, and pass/fail gates.
9. Note exclusions and why acceptable.
10. Produce a verification report for execution.

## Output
Requirement-to-test matrix; risk-ranked scenarios; automation/manual split; environment/data needs; commands/evidence; coverage gaps and residual risk.

Do not equate line coverage with correctness. Do not claim tests were executed when only a plan was produced.
