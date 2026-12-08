---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-08 22:02
---

## Background
The owner, 2026-12-08, asked "dokumen aturan dipangkas atau dibiarkan?" answered "B": prune step by step, starting from the rules with no trace of use (AUDIT_PEMAKAIAN.md). Which rules go is still being decided rule group by rule group (DEFINISI_ULANG.md).

Decided so far: remove the optional rule and example about the wrapper that lets an outside tool observe gateway calls (WRP-6, the observer wrapper). The owner: "Ok saya setuju dengan saranmu sebelumnya." The wrapper feature itself and the transaction wrapper stay.

Then, to the other six candidates, the owner: "setuju". Merge "every use case can run on its own" (UC-15) into the rule that every test stands alone (KOM-15), and "interview results are written as a plaintext draft" (DEV-15) into the rule about archiving the draft (DEV-20). Keep DEV-20, ENT-9 (storage also guards the key invariants), GW-14 (dummy gateways allowed) and DEV-19 (skeleton with inline documentation).

## Request

## Done when
