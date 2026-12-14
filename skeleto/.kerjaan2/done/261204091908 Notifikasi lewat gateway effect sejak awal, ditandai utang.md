---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091902, 261204091904]
touches: [docs/konsep/gateway.md, docs/konsep/use-case.md, docs/proses/utang-teknis.md, docs/README.md, REVIEW_CHECKLIST.md, skills/skeleto/SKILL.md, agents/modeler.md, TEMUAN.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Pemilik memutuskan bahwa notifikasi sebagian ada di Core, tetapi ditandai TechDebt dulu. Selama menulis kode, agent harus tahu bahwa nanti perlu memanggil notifikasi. Usulan bentuk yang disepakati: use case memanggil gateway `kind` "effect" (misalnya `PublishContractEvent`) sejak awal, implementasi pertamanya kosong dan bertanda TechDebt. Ini memudahkan evolusi ke arsitektur event-driven bila nanti diputuskan: implementasi gateway diganti outbox atau broker, ditambah controller pendengar (consumer) yang memanggil use case notifikasi; use case-nya tidak berubah.

## Request

Aturan dan skill menetapkan bahwa use case yang kelak memicu notifikasi memanggil gateway effect sejak awal, dengan implementasi pertama kosong bertanda utang, sehingga beralih ke event-driven kelak tidak mengubah use case.

## Done when

- [x] (owner) Kalimat aturan tentang notifikasi lewat gateway effect bertanda utang disetujui pemilik.
- [x] Aturannya tertulis di dokumen konsep gateway atau use case, dengan contoh, dan menjelaskan jalur evolusinya ke outbox atau broker.
- [x] Skill `skeleto` mengetahuinya: agent yang membangun use case yang memicu notifikasi menulis panggilan gateway effect-nya, dengan implementasi kosong bertanda utang terencana.
- [x] Agent modeler menulis tanda utang terencana notifikasi (siapa diberi tahu tentang apa) di kerangka use case yang prototipenya menampilkan notifikasi, dengan bukti berkas dan baris, tanpa menulis gateway.
- [x] Bentuk gateway notifikasi (satu per entity) tertulis sebagai bawaan yang disarankan, bukan keharusan yang diperiksa mesin.
- [x] Keputusan tercatat di TEMUAN.md.

## Out of scope

Memilih broker atau outbox; membangun controller pendengar.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Which debt form marks the empty first implementation of the effect gateway? UTG-1 has three: gap '// TechDebt <id>: <question>', '// TechDebt Planned <layer>: <reason>', '// TechDebt Shortcut: <reason>'. Recommended: '// TechDebt Planned Notifications: <what is not sent yet>' on the empty implementation (the layer that pays it is notifications, and UTG-1 already uses Notifications as its layer example); a gap with an id only where the owner has not decided whether a notification is sent at all.
  → setuju (// TechDebt Planned Notifications: <apa yang belum dikirim> pada implementasi kosong; celah dengan id bila belum diputuskan apakah notifikasi dikirim) (owner, 2026-12-04)
- Q2 [answered] One effect gateway per what? Options: (a) one per entity, 'Publish<Entity>Event', taking the event name and the entity id, called once after each state move that notifies someone; (b) one per notification, e.g. 'NotifyContractAccepted'. Recommended: (a), as the ticket's example 'PublishContractEvent'; it matches the later swap to an outbox or broker (one topic per entity) and keeps the gateway list short.
  → Oke saya paham. Pilihan saya 'satu per entity'. (Konteks: pemilik setuju bentuk gateway notifikasi adalah keputusan rancangan aplikasi yang bisa diubah saat pengembangan; aturan menulis satu gateway effect per entity, Publish<Entity>Event, sebagai bawaan yang disarankan, bukan keharusan yang diperiksa mesin.) (owner, 2026-12-04)
- Q3 [answered] Which use cases does the modeler give the effect call? Recommended: those whose prototype shows a notification to someone other than the actor (push, inbox, email, SMS screen or dummy call), each with the prototype file and line as evidence in its report; where it is unclear, no call and a gap '// TechDebt <id>: Is <actor> notified when ...?'. Alternative: every command that moves a state.
  → Menurut saya sudah cukup aman: agent modeler menandai di kerangka di mana notifikasi dibutuhkan. (Modeler tidak menulis gateway; ia menulis // TechDebt Planned Notifications: <siapa diberi tahu tentang apa> di use case yang prototipenya menampilkan notifikasi, dengan bukti berkas dan baris; gateway effect ditulis agent yang membangun use case itu.) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] The rule is a new GW rule (GW-18) in docs/konsep/gateway.md with a cross-reference line in docs/konsep/use-case.md, its example a docs/ code block that is an excerpt of a real file or a whole file at a new path, and a row in docs/README.md and REVIEW_CHECKLIST.md.
  Why: GW-17 defines kind effect; lessons require docs code blocks to be excerpts or whole files
  If wrong: Move the rule

## Decisions
- Lane standard: rule text, skill and modeler only; a lower lane is the owner's call (k2 refused light without the owner's word)
- No blocker: rule text only; runs beside the first wave
- Explorer paths in this ticket's text (explorer/...) mean packages/explorer/... once 261204104801 has landed; this ticket waits for it
- 2026-12-04 moved to todo: Owner approved wave 1 (2026-12-04)

## Manual checks
- M1 [ok] (item 1) 1. Open docs/konsep/gateway.md, section GW-18.
  2. Read the rule sentence (use case calls an effect gateway from the start; empty first implementation marked '// TechDebt Planned Notifications: ...'). You should see it matches your decision.
  Checked by owner, 2026-12-04

## Handoff
Added GW-18 (docs/konsep/gateway.md): use cases that will later trigger notifications call an effect gateway from the start; the first implementation is empty and marked '// TechDebt Planned Notifications: ...'; gap with id only when it is undecided whether to notify. Suggested default Publish<Entity>Event per entity, not machine-checked. Evolution to outbox/broker plus listener controller leaves use cases unchanged. Also: row in use-case.md, REVIEW_CHECKLIST.md, docs/README.md, skill skeleto, modeler agent, TEMUAN 26. The docs example is an excerpt of the explorer example (docs code blocks must be excerpts); the marker line is shown inline. Do not renumber GW-18.

## Review
- 2026-12-04 standard, round 1, at 9e15905: passed.
  1: (owner) line, not blocking; M1 gives cold-start steps (open gateway.md GW-18, compare the rule sentence) ending in what to see.
  2: GW-18 in docs/konsep/gateway.md: rule, verbatim excerpt of approve_loan.ts calling effect gateway ScheduleReminder, inline marker example, 3-step outbox/broker evolution; rows in use-case.md, checklist, docs/README. k2 test tsx --test test/readme.test.ts: 40 pass, 0 fail.
  3: skills/skeleto/SKILL.md:73 tells the builder to write the effect gateway call with empty impl marked Planned Notifications. By reading.
  4: agents/modeler.md:68: marker with who is told what, file+line evidence, no gateway or gateway parameter; unclear cases become a gap. By reading.
  5: GW-18 'Bentuk yang disarankan': one Publish<Entity>Event per entity, not required, not machine-checked; checklist row says 'hanya saran'. By reading.
  6: TEMUAN.md section 26 (after 25 on main) records decision, evolution, form, division of work. By reading.
  note: GW-18 example is ScheduleReminder with a real in-memory impl, not an empty Publish<Entity>Event; empty-impl marker shown only inline. Acceptable (docs blocks must be excerpts).
  note: follow-up F1: nothing says the modeler's Planned Notifications marker leaves the use case when built; explorer read.ts:175 would keep the built use case flagged planned.
- 2026-12-04 conflict resolution, at 926cb2f: passed.
  Merge 926cb2f keeps both: main's TEMUAN 26 (phase order, 261204091904) intact and still matching docs/README.md 'bagian 26'; this ticket's section renumbered to 27; modeler.md keeps main's @Transaction Use case bullet plus this ticket's Notifikasi bullet. Nothing else changed.

## Follow-ups
- F1 [ticketed] GW-18 never says the notification marker moves: agents/modeler.md writes '// TechDebt Planned Notifications: ...' inside the use case skeleton, GW-18 and skills/skeleto put it on the empty effect gateway impl, but nothing tells the builder to remove it from the use case. Explorer read.ts:175 marks any use case containing 'TechDebt Planned' as planned, so a built use case keeping it shows '[planned]' / 'not built yet' in the views. Fix: one sentence in GW-18 and the skill (marker moves to the gateway impl when the use case is built), or explorer ignores Planned Notifications as a skeleton signal.
  → 261204125801
