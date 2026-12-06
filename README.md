# Quick Deploy

Repository-local rapid-publication policy v1.0 — owner approved.

Deliver useful, low-risk standalone applications quickly, while preserving correctness, privacy, recoverability and operational acceptance. This policy applies only to this repository. The [Labs Standard](https://github.com/dotsthewarlock/labs-library/blob/main/workflow/STANDARD.md) remains the reference for general engineering practice; this explicitly authorized local policy sets the eligible fast-path gate timing and procedural release model. It does not change canonical Labs governance.

## Q0 — Eligibility and authority

Use the fast path only when all conditions hold:

- Standalone, low-risk application with isolated paths, bounded changes and a known rollback baseline.
- No production credentials, financial transactions, sensitive server-side storage, destructive data operations or irreversible migrations.
- No material security, privacy or data-integrity risk from initial publication before browser acceptance.
- Essential permissions, deployment prerequisites and receiving-project contracts are known sufficiently to proceed safely.
- Explicit implementation and publication authority; one scoped authorization may cover the complete cycle, including guarded corrective release/rollback where explicitly included.

Otherwise use the normal risk-proportional Labs workflow. Reconcile existing mandatory pre-release gates explicitly before moving them; no automatic waiver or retroactive change to accepted evidence. Existing GitHub protections and required checks remain binding. Release enforcement here is owner-approved procedural enforcement, not a claim of GitHub-enforced protection. Never disable or bypass actual protections. Stop affected publication if a binding rule or unresolved material risk prevents safe release.

## Q1 — Rapid-publication cycle

Implement → cheap validation → authorized deployment → browser/live QA → accept or repair.

| Gate | Timing | Mandatory evidence |
| --- | --- | --- |
| G1 | Before publication | Eligibility, scope, ownership, exact baseline, essential prerequisites and unrelated-work preservation. |
| G2 | Before publication | Candidate syntax/structure, core logic and affected data contracts; targeted trusted synthetic fixtures. Reuse applicable exact evidence. |
| G3 | Before publication | Security/privacy boundaries, dependency identity and material advisory applicability; provider compatibility where failure could introduce material risk. No private data or secrets in public source/fixtures. |
| G4 | Before publication | Explicit authority, exact candidate and scope, expected-head non-force promotion, known baseline and verified rollback plan. Preserve actual GitHub enforcement. |
| G5 | After publication | Exact promoted revision, terminal deployment result and served-content/runtime availability verified. |
| G6 | After publication | Applicable browser interaction, responsive/accessibility and visual checks, failure/recovery and live integration smoke evidence. |
| G7 | After publication | Operational acceptance, or documented corrective release/guarded rollback and revalidation. |

G1–G4 must pass before publication. For an eligible release, G5–G7 remain mandatory for acceptance, not initial availability; identify the exact deferred checks and acceptance checkpoint before publication. No release may be labelled accepted while a mandatory check is outstanding. Report deployment separately from acceptance. Documentation-only changes need scope, content and consistency validation, not browser CI unless they affect the runtime.

Check prerequisites cheaply, batch coherent changes, reuse verified evidence where identity and contracts remain applicable, and do not repeat unaffected tests. Where practical, provision the hosted browser environment and run synthetic checks concurrently with Pages deployment; verify actual deployed behavior after publication. Prefer maintained Labs tooling and verified compatible headless-only provisioning with supported fallback. Use pinned reviewed actions/dependencies, least privilege, nonpersistent checkout credentials, disposable hosted runners, trusted synthetic inputs and bounded fixed endpoints/artifacts. No production data, arbitrary remote browsing or additional secrets in validation; live probes use only approved public data and endpoints. Preserve the container security hold. Do not introduce infrastructure solely to implement this policy.

Resolve ordinary failures autonomously within existing scope. On critical post-publication failure, stop affected acceptance and perform guarded rollback when authorized; otherwise seek minimum necessary authority. Rollback must restore the known-good affected content, preserve unrelated changes/history and use the current expected head. Verify deployment and relevant restored behavior. Never treat code rollback as data recovery. A noncritical failure requires proportionate repair and affected retest; do not accept until mandatory checks pass.

Maintain one authoritative checkpoint per active release: exact candidate, baseline, authority, eligibility, evidence, deferred gates, rollback, deployment result and next owner/action. Continue authorized work without redundant GO requests. For external waits, provide one checkpoint link, terminal condition and resume action; no assumed background execution.

## Q2 — Prospective measurement

Record only useful observations in the existing release checkpoint: authorization-to-deployment elapsed time, deployment-to-acceptance elapsed time, human continuation count, validation run count and provisioning duration, defects and rollback events. Distinguish observed measurements from estimates and note missing timestamps or evidence. Do not add tracking infrastructure or repeat historical validation to manufacture measurements. Review actual friction and quality after eligible releases; revise policy only with explicit authority and evidence.

## Boundaries

No automatic dependency upgrades, upstream governance edits, new infrastructure, speculative features or retroactive gate changes. Local application contracts and mandatory higher-risk safeguards remain intact. Publication of this policy does not authorize any future application implementation or release.
