# Quick Deploy

Repository-local adoption of [Canonical Quick Deploy v1.1](https://github.com/dotsthewarlock/labs-library/blob/main/workflow/STANDARD.md#quick-deploy--canonical-contract-v11). This replaces the repository-local v1.0 behavioral policy. The canonical contract owns eligibility, gate timing, execution, recovery and acceptance. This repository retains its own application contracts and stricter local constraints.

## Local release boundaries
- Eligible standalone low-risk applications only, with isolated paths and known recoverable baseline. No production credentials, financial transactions, sensitive server-side storage, destructive data operations or irreversible migrations.
- Owner-approved procedural release enforcement applies here; verify actual GitHub rules and required checks before promotion, preserve them, and never claim GitHub-enforced protection where absent. No bypass. Use exact candidate identity and expected-head non-force promotion; preserve unrelated applications and frozen editions.
- GitHub Pages deployment and approved public live-asset identity verification are the delivery path for hosted applications. Use existing compatible hosted validation paths, trusted synthetic fixtures and applicable evidence. Preserve least privilege and container security HOLD. No new infrastructure or owner-local QA.
- Guarded corrective deployment and rollback require authority within the scoped GO; restore only affected known-good content and verify deployment. No implicit future release authority, downstream migration or canonical governance changes.

Follow the canonical contract for a complete authorized release cycle, checkpoint evidence and prospective measurement. User operational smoke testing is separate from mandatory AI-managed engineering acceptance.
