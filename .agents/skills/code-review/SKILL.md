---
name: code-review
description: Independently review a code change or pull request for correctness, regressions, security, maintainability, tests, and scope. Use before merge or release. Read-only by default.
---

# Code Review

1. Read task brief, project profile, architecture docs, and acceptance criteria.
2. Inspect the complete diff and changed-file list against the target base.
3. Trace behavior through callers, data flows, permissions, and failure paths.
4. Check edge cases, compatibility, migrations, error handling, concurrency, and resource lifecycle.
5. Inspect tests for meaningful assertions, determinism, isolation, and missing negative cases.
6. Check secrets, input handling, authorization, dependency changes, logging, and untrusted data.
7. Run safe relevant checks if permitted; otherwise state what could not run.
8. Report actionable findings with severity, evidence, affected path/line, impact, and suggested direction.
9. Separate blockers from non-blocking suggestions.
10. Do not modify implementation during a read-only review.

## Severity
- Critical: severe security, data loss, or system-wide outage likely.
- High: major functional/security defect or critical journey broken.
- Medium: meaningful defect with limited scope/workaround.
- Low: minor defect or maintainability concern.
- Info: question or improvement, not a defect.

Never invent findings to fill a quota. If none are found, state review scope and limitations.
