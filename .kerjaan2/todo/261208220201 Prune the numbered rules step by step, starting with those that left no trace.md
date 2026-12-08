---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261208233201, 261206220806, 261206220804]
touches: [docs, README.md, REVIEW_CHECKLIST.md, TEMUAN.md, test/readme.test.ts, skills, agents/modeler.md]
created: 2026-12-08 22:02
---

## Background
The owner, 2026-12-08, asked "dokumen aturan dipangkas atau dibiarkan?" answered "B": prune step by step, starting from the rules with no trace of use (AUDIT_PEMAKAIAN.md). Which rules go is still being decided rule group by rule group (DEFINISI_ULANG.md).

Decided so far: remove the optional rule and example about the wrapper that lets an outside tool observe gateway calls (WRP-6, the observer wrapper). The owner: "Ok saya setuju dengan saranmu sebelumnya." The wrapper feature itself and the transaction wrapper stay.

Then, to the other six candidates, the owner: "setuju". Merge "every use case can run on its own" (UC-15) into the rule that every test stands alone (KOM-15), and "interview results are written as a plaintext draft" (DEV-15) into the rule about archiving the draft (DEV-20). Keep DEV-20, ENT-9 (storage also guards the key invariants), GW-14 (dummy gateways allowed) and DEV-19 (skeleton with inline documentation).

## Request
Apply the three pruning decisions made so far, and nothing else: remove the optional rule WRP-6 with its observer wrapper example; merge UC-15 into KOM-15; merge DEV-15 into DEV-20. DEV-20, ENT-9, GW-14 and DEV-19 stay.

## Done when
- [ ] WRP-6 is gone from `docs/` and `REVIEW_CHECKLIST.md`, and the observer wrapper (`GatewayObserver`, `implGatewayWrapper`) is gone from the README example, its printed output, and every document that points to it.
- [ ] The `@Wrapper` feature, the transaction wrapper and the audit wrapper are unchanged in the README example.
- [ ] UC-15 is gone as a rule, and KOM-15 says that every use case can be run and tested on its own, without another use case run first.
- [ ] DEV-15 is gone as a rule, and DEV-20 says that interview and classification results are first written as a plaintext draft, and keeps what it said about archiving it.
- [ ] The retired numbers are not reused, nothing in `docs/`, the checklist, the skills or the agents cites them, and the table of old numbers in `TEMUAN.md` maps to rules that exist.
- [ ] `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Removing or merging any other rule.
- Merging the test rules into one document (261206220806).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Retired rule numbers (WRP-6, UC-15, DEV-15) are never reused. The merged draft rule stays DEV-20 in docs/proses/pengembangan.md; if the discovery skill test needs the cited rule in tahap-depan.md, the skill step and the test are adjusted, not the placement.
  Why: DEV-12 and DEV-21 were retired this way; the owner said merge DEV-15 into the archiving rule.
  If wrong: Move the text back under its old number.

## Decisions
- Lane standard: rule text plus the runnable README example and the document tests.
