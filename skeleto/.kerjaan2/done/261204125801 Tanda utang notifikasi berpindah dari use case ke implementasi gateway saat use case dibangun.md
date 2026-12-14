---
type: bug
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261204091908]
touches: [docs/konsep/gateway.md, docs/README.md, REVIEW_CHECKLIST.md, skills/skeleto/SKILL.md, TEMUAN.md]
created: 2026-12-04 12:58
---

## Background

Aturan GW-18 (tiket 261204091908, sudah di main) membuat agent modeler menulis tanda utang terencana notifikasi (`// TechDebt Planned Notifications: ...`) di dalam kerangka use case yang prototipenya menampilkan notifikasi, dan menaruh tanda yang sama pada implementasi gateway notifikasi yang masih kosong. Reviewer tiket itu menemukan (follow-up F1) bahwa tidak ada aturan yang meminta tanda di use case dihapus ketika use case dibangun, sementara explorer menganggap use case yang memuat tanda utang terencana sebagai belum dibangun. Akibatnya use case yang selesai tetap tampil "belum dibangun" di viewer dan di halaman rencana.

Keputusan pemilik (2026-12-04): tanda itu berpindah saat use case dibangun. Agent yang membangun use case menulis panggilan gateway notifikasi, menghapus tanda dari use case, dan memasangnya pada implementasi gateway yang masih kosong.

## How to reproduce

1. Ambil kerangka use case yang diberi tanda utang terencana notifikasi oleh modeler.
2. Bangun isi use case itu, termasuk panggilan gateway notifikasi, tanpa menghapus tandanya.
3. Bangun viewer: use case itu tampil sebagai belum dibangun.

## Request

Setelah use case yang memicu notifikasi dibangun, tanda utang notifikasinya hanya ada pada implementasi gateway yang masih kosong, sehingga viewer menampilkan use case itu sebagai sudah dibangun dan utang notifikasinya tetap terhitung.

## Done when

- [x] (owner) Kalimat aturan tambahan di GW-18 disetujui pemilik.
- [x] GW-18 dan skill `skeleto` menyatakan bahwa tanda utang notifikasi dipindah dari use case ke implementasi gateway kosong saat use case dibangun.
- [x] Daftar periksa reviewer memuat pemeriksaan bahwa use case yang sudah dibangun tidak lagi memuat tanda utang notifikasi.
- [x] Keputusan tercatat di TEMUAN.md.

## Out of scope

Mengubah cara explorer mengenali use case yang belum dibangun.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Lane standard: rule text and checklist only; no blocker (GW-18 landed with 261204091908); a lower lane is the owner's call
- 2026-12-04 moved to todo: Owner asked to keep going (wave 2, 2026-12-04); all questions answered

## Manual checks
- M1 [ok] (item 1) 1. Open docs/konsep/gateway.md, GW-18, second paragraph after the code block.
  2. Read the added sentence about moving the marker. You should agree it states the rule you decided.
  Checked by owner, 2026-12-04

## Handoff
Text-only change: GW-18 (docs/konsep/gateway.md), skill skeleto, REVIEW_CHECKLIST GW-18 row (check column only, heading unchanged) and TEMUAN section 30 now say the Planned Notifications marker moves from the use case to the empty gateway implementation when the use case is built. Explorer untouched. Must not break: checklist rows matching practice headings word for word.

## Review
- 2026-12-04 standard, round 1, at 24d8585: passed.
  1: (owner) not blocking; M1 gives a cold-start path to the added GW-18 sentence (docs/konsep/gateway.md:247) and what to judge.
  2: GW-18 body (docs/konsep/gateway.md:247) and skills/skeleto/SKILL.md:75 state the builder removes the marker from the use case and puts it on the empty gateway impl. Premise holds: explorer read.ts:176 marks planned on /TechDebt Planned/. By reading (text-only).
  3: GW-18 checklist row adds the built-use-case check, heading unchanged; test/readme.test.ts 'REVIEW_CHECKLIST.md lists every rule ... heading word for word' plus skill/plugin tests: 52/52 pass via k2 test.
  4: TEMUAN.md section 30 records the 2026-12-04 decision, where it was written, and pending owner approval. By reading.
  note: agents/modeler.md:68 does not mention the move; fine, the modeler never builds use cases.
