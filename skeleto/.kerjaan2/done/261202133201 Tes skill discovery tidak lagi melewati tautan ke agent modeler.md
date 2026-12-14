---
type: bug
priority: medium
lane: light
labels: []
blocked_by: []
related: [261202130903]
touches: [test/skill-discovery.test.ts]
created: 2026-12-02 13:32
---

## Background

Skill `discovery` (tiket 261202130902) menaut ke agent `modeler` (`agents/modeler.md`), yang dibuat tiket 261202130903. Saat skill mendarat, agent belum ada, sehingga `test/skill-discovery.test.ts` melewati pemeriksaan tautan itu tanpa syarat (pemeriksaan berdasarkan akhiran nama berkas, sekitar baris 35 dan 36). Sekarang agent sudah ada, tetapi lewatnya masih ada: bila berkas agent diganti nama atau dihapus, tidak ada tes yang memberi tahu dan tautan skill diam-diam putus. Kedua reviewer mencatat ini sebagai tindak lanjut.

## Request

Hapus lewatnya sehingga tes memeriksa bahwa tautan skill ke `agents/modeler.md` menunjuk ke berkas yang ada, dan gagal bila berkas itu hilang atau diganti nama.

## Done when

- [x] `test/skill-discovery.test.ts` tidak lagi melewati tautan ke `agents/modeler.md`, dan memeriksa bahwa berkas itu ada di akar repo.
- [x] Ada bukti bahwa tes gagal bila berkas agent dihapus atau diganti nama sementara (diuji lalu dikembalikan), dan lulus bila berkas ada.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus di akar.

## Out of scope

Mengubah isi skill atau agent.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Removed the unconditional skip of the agents/modeler.md link in test/skill-discovery.test.ts and added explicit checks that the skill links to ../../agents/modeler.md and that agents/modeler.md exists at the repo root. Verified failing when the file is renamed. No skill or agent content changed.
