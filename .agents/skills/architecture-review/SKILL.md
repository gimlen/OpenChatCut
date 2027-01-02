---
name: architecture-review
description: Review an existing or proposed software architecture against requirements, quality attributes, boundaries, trade-offs, failure modes, and reversibility. Use before major design decisions or when architecture risk is unclear.
---

# Architecture Review

1. Read the project profile, architecture docs, relevant ADRs, and task brief.
2. Inspect implementation and deployment shape before judging design.
3. Separate observed facts, inferences, and unknowns.
4. Identify requirements and quality attributes driving the review.
5. Map components, interfaces, data ownership, dependencies, trust boundaries, and failure domains.
6. Identify coupling, duplication, unclear ownership, single points of failure, hidden state, and operational burden.
7. Compare a simpler alternative and the option of no change.
8. Evaluate migration, compatibility, rollback, security, privacy, performance, and cost.
9. Recommend prioritized actions with evidence, benefit, risk, and effort.
10. Create/update an ADR only for consequential decisions.

## Output
Scope/evidence; current-state summary; strengths; findings by impact; options/trade-offs; recommendation/assumptions; required tests/prototypes; open questions and revisit triggers.

Do not recommend a rewrite without showing why incremental change is insufficient.
