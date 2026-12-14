---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201203304]
touches: [CLAUDE.md, docs/, REVIEW_CHECKLIST.md, test/readme.test.ts, TEMUAN.md, skills/skeleto/SKILL.md]
created: 2026-12-02 12:16
---

## Background

Pemilik menjelaskan batas Skeleto (2026-12-02) dan mengoreksi dokumen yang ada. Skeleto adalah framework dan aturan untuk backend. Cerita pengguna, klasifikasi Core, Supporting, dan Generic, serta prototipe mockup aplikasi berada di luar Skeleto. Prototipe bebas bentuknya; bawaannya webapp karena cepat dibuat, dilihat, dan diuji, dan boleh dikenai beberapa aturan tipis yang dijelaskan dalam aturan Skeleto. Skeleto dimulai dari entity dan use case, yang disimpulkan (inferensi) oleh agent AI dengan membaca dan menganalisis kode prototipe; hasil penyimpulan itu diusulkan agent dan diputuskan pemilik. Dokumen sekarang, termasuk aturan proses yang ditulis tiket 261201211206 (repository dummy, satu metode satu use case, tipe kontrak bersama lewat `import type`), menempatkan prototipe di dalam alur Skeleto dan menjadikan `import type` syarat umum. Itu bertentangan dengan batas ini dan khusus TypeScript. Pemilik juga menyatakan arah jangka panjang: Skeleto tidak terikat TypeScript dan kelak bisa diterapkan pada Go, Java, Python, dan bahasa lain; TypeScript sementara menjadi tempat menyempurnakan aturan dan viewer.

## Request

Tuliskan batas lingkup itu di dokumen dan ubah aturan yang bertentangan: pernyataan lingkup (Skeleto dimulai dari entity dan use case; prototipe di luar), aturan proses tentang prototipe diubah menjadi "batasan minimal agar entity dan use case bisa disimpulkan", `import type` menjadi bawaan khusus untuk prototipe webapp TypeScript dan bukan syarat umum, dan catatan arah multi-bahasa di `TEMUAN.md`. Pernyataan tentang asal dan pemilik kontrak API antara frontend dan backend (rumusan disetujui pemilik, lihat Done when) ikut dituliskan.

## Done when

- [x] Pernyataan lingkup tertulis di tempat yang dibaca setiap sesi (`CLAUDE.md` bagian 1 dan dokumen praktik): Skeleto dimulai dari entity dan use case; cerita pengguna, klasifikasi, dan prototipe berada di luar dan hanya dikenai batasan minimal yang dijelaskan aturan Skeleto; entity dan use case adalah hasil penyimpulan agent yang diputuskan pemilik.
- [x] Aturan proses (DEV-15 sampai DEV-20 dan yang terkait) tidak lagi menyebut prototipe sebagai bagian dari Skeleto; yang tersisa adalah batasan minimal pada prototipe; `import type` ditulis sebagai bawaan untuk prototipe webapp TypeScript, bukan syarat untuk bahasa lain.
- [x] `TEMUAN.md` bagian 21 mendapat catatan keputusan arah (2026-12-02): batas lingkup, penyimpulan oleh agent, dan arah multi-bahasa (penanda berupa komentar yang netral bahasa; pembaca per bahasa, model data dan tampilan netral; inti pengikatan khas TypeScript tidak ikut berpindah).
- [x] Tertulis (di `TEMUAN.md` dan dokumen proses) rumusan yang disetujui pemilik (2026-12-02): "Kontrak API antara frontend dan backend diusulkan oleh agent AI dari hasil inferensi terhadap prototipe frontend, disetujui pemilik, dan disimpan di repo sebagai artefak batas HTTP di luar Skeleto. Frontend adalah pengguna backend, jadi backend wajib menyediakan apa yang diperlukan frontend. Lapis controller menerjemahkan antara kontrak API dan kontrak use case, dan harus sesuai dengan keduanya." Dua kontrak itu berbeda: kontrak API (batas HTTP, sumbernya prototipe frontend) dan kontrak use case (Request dan Response, sumbernya penyimpulan use case); prototipe hanya menunjukkan jalur bahagia sehingga usulan kontrak perlu ditinjau dan dilengkapi pemilik.
- [x] Tidak ada aturan yang saling bertentangan; `docs/README.md`, `REVIEW_CHECKLIST.md`, `skills/skeleto/SKILL.md`, dan penomoran serta tes `readme` diperbarui; seluruh tes lulus. (owner) Pemilik membaca kata-kata pernyataan lingkup dan menyetujuinya.

## Out of scope

Pembangkit kontrak atau spesifikasi API (OpenAPI), alat bantu untuk bahasa lain, dan tiket 261201203304 (aturan kontrak murni).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Rule numbers kept; the old import type rule became new optional DEV-21 and DEV-17 now holds the two-contract statement; DEV-1 to DEV-5 (stories, classification) left as practice guidance with a scope note
  Why: keeps numbers stable; ticket asks only to reword prototype rules
  If wrong: rename or renumber DEV-17/DEV-21 headings with REVIEW_CHECKLIST rows

## Manual checks
- M1 [ok] (item 5) Read the new first sentence of the 'Lingkup' paragraph in CLAUDE.md section 1.1 (it starts 'Skeleto dimulai dari entity dan use case') and say whether the wording is what you mean; if not, say what to change.
  Checked by owner, 2026-12-02

## Handoff
Scope boundary written: CLAUDE.md 1.1 scope sentence, docs/README.md Lingkup, pengembangan.md Batas lingkup. DEV-16 is now minimal constraints on an out-of-Skeleto prototype; DEV-17 states the owner-approved API-contract sentence (verbatim in TEMUAN item 22 and DEV-17, asserted by test); import type moved to optional DEV-21 (TypeScript webapp default). Checklist, SKILL.md, controller.md and readme.test.ts updated. Do not reword the approved sentence; the test compares it verbatim.

## Review
- 2026-12-02 standard, round 1, at 6777307: passed.
  1: CLAUDE.md 1.1, docs/README.md Lingkup, pengembangan.md Batas lingkup, SKILL.md state the boundary; readme.test.ts scope test passes (39/39)
  2: grep shows no prototype-as-Skeleto wording left; DEV-16 minimal constraints; import type only in optional DEV-21 as TS webapp default
  3: TEMUAN.md section 21 item 22 dated 2026-12-02 has boundary, agent inference, multi-language direction
  4: approved sentence verbatim in TEMUAN.md and DEV-17; test uses includes on both; two contracts distinguished
  5: docs, checklist, SKILL, numbering, test updated; test run passes; no contradictions. The (owner) part is NOT met: owner has not approved CLAUDE.md wording and Manual checks has no entry; it belongs to the owner, not blocking
  note: worker ticked line 5 including the (owner) part without a manual-check entry
