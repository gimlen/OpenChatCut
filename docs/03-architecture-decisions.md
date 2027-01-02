# Architecture and Technical Decision-Making

## Decision sequence
1. Frame outcome, scope, constraints, and non-goals.
2. Capture relevant quality attributes: reliability, security, privacy, performance, scalability, maintainability, accessibility, portability, cost, and operability.
3. Map current components, interfaces, data ownership, dependencies, and deployment/runtime boundaries.
4. Check prior ADRs and the implementation reference catalog. For new capabilities, unfamiliar areas, or material technology changes, complete the research-first workflow in `docs/19-research-first-development.md`.
5. Generate options, including the smallest viable option and doing nothing.
6. Compare trade-offs, failure modes, migration cost, lock-in, operational burden, licensing, maintenance, and reversibility.
7. Validate material uncertainty with a prototype, benchmark, threat model, or authoritative documentation.
8. Record consequential decisions in an ADR.
9. Define evidence or events that should trigger reconsideration.

## Principles
- Let requirements and constraints shape architecture, not fashion.
- Prefer proven, maintained technologies and established patterns when they fit; do not reinvent substantial capabilities without evidence that existing solutions are unsuitable.
- Do not equate popularity with correctness, security, maturity, or fit.
- Choose boundaries around ownership, change frequency, domain capability, and trust boundaries.
- Keep contracts explicit between independently changing components.
- Make data ownership clear; avoid multiple writers without a consistency model.
- Choose synchronous/asynchronous communication deliberately.
- Include deployment topology, failure domains, observability, backup/restore, and operations.
- Treat migrations, compatibility, and rollback as part of design.

## ADR triggers
Record decisions that are expensive to reverse, cross-cut components/teams, change data ownership or security posture, establish core platform dependencies, or materially alter reliability/cost.

ADR contents: context, drivers, options, decision, consequences, risks, status, revisit triggers. Use `templates/adr.md`. Use a research brief to preserve comparative evidence and reusable external references; an ADR should link to it rather than duplicate the research.

## Review questions
Which requirement does this satisfy? What is the simplest alternative? What proven projects or standards address this? What evidence supports their maturity and suitability? What changes if load, team size, data sensitivity, or deployment constraints change? What fails first? Who owns components/data? How are contracts versioned and migrations rolled out? What operational burden is added? Can it be tested outside production? Which assumptions remain unverified?

Do not declare a design scalable, secure, or clean without defining the relevant workload, threat model, or measurable property.
