# Universal Engineering Principles

These defaults apply across languages, runtimes, deployment models, and product domains. Project context may refine them.

1. **Understand before changing.** Inspect relevant code, tests, configuration, history, and docs. Separate facts, assumptions, and unknowns.
2. **Optimize for the outcome.** Translate requests into observable acceptance criteria. Avoid speculative features, needless abstractions, and unrelated cleanup.
3. **Choose the simplest adequate design.** Add abstraction when it reduces real duplication or coupling, not for hypothetical reuse.
4. **Make decisions explicit.** Record options, trade-offs, constraints, and revisit triggers. Prefer reversible choices under uncertainty.
5. **Preserve boundaries.** Keep responsibilities cohesive and dependencies explicit. Avoid circular dependencies, hidden global state, and accidental coupling. Do not impose one architecture on every project.
6. **Design for failure.** Consider timeouts, retries, idempotency, fallback behavior, observability, and recovery proportional to risk.
7. **Secure by default.** Apply least privilege, data minimization, safe defaults, validation, output encoding, dependency hygiene, and secret handling.
8. **Test claims with evidence.** Select tests from risks and failure modes. A green suite is evidence, not proof.
9. **Keep changes reviewable.** Make focused changes, preserve conventions, explain migrations, and avoid mixing unrelated refactors.
10. **Document decisions and operations.** Explain why a system behaves as it does and how to build, test, run, operate, and recover it.
11. **Respect human authority.** Autonomy may cover low-risk reversible work. Require explicit approval for production-impacting, destructive, financial, privacy-sensitive, permission-changing, or hard-to-reverse actions.
12. **Adapt to context.** A prototype, safety-critical system, library, data pipeline, mobile app, and regulated service have different risk profiles. Record justified deviations.

Avoid unsupported labels such as "scalable", "secure", or "clean"; define the workload, threat model, or measurable property.
