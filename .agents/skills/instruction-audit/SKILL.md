---
name: instruction-audit
description: Audit an AI engineering instruction set, skill library, or project guidance for clarity, contradictions, duplication, portability, context cost, missing controls, and testability. Use when reviewing or maintaining agent instructions.
---

# Instruction Audit

1. Identify the canonical source of each policy and workflow.
2. Map always-loaded instructions, on-demand skills, adapters, templates, and deterministic controls.
3. Check each instruction for audience, scope, trigger, required behavior, evidence, and exception path.
4. Find contradictions, duplicated rules, stale references, unsupported platform assumptions, and ambiguous authority.
5. Check whether security-critical requirements are enforced outside the prompt where possible.
6. Review skill names/descriptions for discoverability and frontmatter validity.
7. Assess context cost and remove content that is not needed at startup.
8. Identify missing project types, workflows, approval gates, and verification paths.
9. Propose the smallest changes that improve reliability; avoid adding rules without a demonstrated failure mode.
10. Recommend regression cases for important expected behaviors.

## Output
- Scope and files reviewed
- Instruction architecture map
- Findings by severity with evidence
- Duplications/contradictions
- Portability and enforcement gaps
- Prioritized recommendations
- Proposed regression cases

Do not claim universal compatibility without testing the target clients.
