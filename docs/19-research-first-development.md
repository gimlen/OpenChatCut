# Research-First Development

## Purpose

Prevent avoidable reinvention, fragile home-grown solutions, and decisions based on unsupported model assumptions. Before implementing a new capability or entering an unfamiliar code area, establish what proven solutions already exist and whether they fit this project.

This is a decision-quality gate, not a requirement to adopt the most popular tool or to research every trivial change.

## When the gate is mandatory

Run research before implementation when:
- introducing a new product capability, subsystem, integration, protocol, data model, or architectural pattern;
- working in a code area the current agent/team has not previously investigated;
- replacing or materially changing an existing technology, library, framework, or core implementation;
- solving a non-trivial reliability, security, performance, scalability, accessibility, or operational problem;
- the solution space is uncertain and established external implementations may materially reduce risk.

A small, well-understood change within an established pattern does not require a new research cycle. Check the existing reference catalog first.

## Required workflow

1. **Understand the project first.** Inspect the relevant implementation, architecture, constraints, project profile, dependency policy, tests, and existing decisions. Define the capability and acceptance criteria.
2. **Search internal knowledge.** Inspect ADRs, prior research briefs, reference catalog entries, existing dependencies, scripts, and previous implementations. Reuse valid findings; do not repeat research without a reason.
3. **Research the solution space.** Find multiple credible candidates where they exist: mature open-source projects, official implementations, maintained libraries, standards, and authoritative technical documentation. Prefer primary sources and actual repositories over SEO summaries and unsupported claims.
4. **Verify candidate health and evidence.** Examine maintenance activity, release history, issue/PR responsiveness, adoption signals where verifiable, license, security posture, documentation, tests, compatibility, dependency footprint, extensibility, and operational requirements. Popularity alone is not proof of quality. Distinguish observed facts from estimates and unknowns.
5. **Compare candidates against project needs.** Evaluate functional coverage, correctness, reliability, security, performance, integration effort, maintainability, portability, licensing, maturity, lock-in, migration cost, and total operational burden. Use a small proof of concept, benchmark, or targeted test when claims cannot be established from documentation.
6. **Recommend a path.** Consider adopting an established solution, adapting a proven pattern, extending an existing project dependency, building a narrow project-specific layer, or implementing from scratch only when justified. Explain why alternatives were rejected and identify what should not be copied.
7. **Record reusable findings.** Add or update a topic entry in `references/implementation-patterns/` using `templates/research-brief.md`. Link canonical repositories, documentation, relevant versions/commits, licenses, useful modules/patterns, integration notes, limitations, and date last verified. Update the catalog index.
8. **Record consequential decisions.** If the choice affects architecture, core dependencies, data ownership, security, compatibility, or is expensive to reverse, create an ADR using `templates/adr.md`. A research brief records evidence; an ADR records the project's decision.
9. **Plan implementation.** Translate the selected approach into bounded tasks, interfaces, migration strategy, tests, and acceptance criteria. Only then begin implementation.

## Comparison quality

- Compare candidates on the same project-specific criteria; do not cherry-pick features from unrelated contexts.
- Include a "do nothing / keep current approach" baseline when relevant.
- Separate project facts, source claims, agent interpretation, and unverified assumptions.
- Cite exact repository URLs and documentation pages. Pin versions or commit SHAs when behavior is version-sensitive.
- Inspect source code and tests for critical behavior rather than inferring it from a README.
- Check license compatibility and security advisories before adopting code or dependencies.
- Do not copy substantial code without reviewing its license and attribution obligations.
- Do not describe a solution as "best" without stating the requirements and evidence that make it best for this project.
- If only one credible candidate exists, explain the search scope and why a meaningful comparison was not possible.
- If web/repository access is unavailable, state the limitation and do not fabricate research.

## Reference catalog maintenance

The catalog is a durable knowledge base, not a list of arbitrary bookmarks.

Each entry should explain:
- the problem/domain and when the reference is useful;
- canonical repository and official documentation links;
- license and relevant version/commit, where applicable;
- specific features, modules, architecture, tests, or design patterns worth studying;
- what can be adopted, adapted, or used only as inspiration;
- known limitations, security/maintenance concerns, and incompatibilities;
- integration considerations for this project type;
- date checked and signals that should trigger revalidation.

Before relying on an entry, verify that the repository still exists, is maintained enough for the intended use, and that the cited version/docs remain relevant. Mark stale or superseded entries; do not silently treat old research as current. Avoid duplicate entries: extend the existing topic file and preserve its history where useful.

## Deliverables and stop condition

Before code changes, provide or record a concise research outcome:
- scope and project constraints;
- candidates reviewed and comparison criteria;
- evidence-backed recommendation and rejected alternatives;
- risks, unknowns, license/security/maintenance notes;
- references added or updated;
- proposed implementation and verification plan.

For substantial work, pause for user approval if the choice materially changes architecture, introduces a major dependency, has legal/security implications, incurs cost, or remains a high-impact uncertainty. Otherwise proceed within the granted autonomy after documenting the decision.

## Efficiency and exceptions

- Reuse the reference catalog and existing project decisions; refresh only what may have changed.
- Research depth should match risk and novelty. Do not spend hours comparing trivial utilities.
- Do not force external dependencies when a small, well-tested local implementation is clearly safer and simpler.
- Avoid cargo-cult copying: understand the design, adapt it to local constraints, and test the integration.
- The research gate does not replace code review, threat modeling, testing, or project-specific approval rules.
