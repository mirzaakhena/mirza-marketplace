---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202125601]
touches: [TEMUAN.md]
created: 2026-12-02 12:59
---

## Background

Pemilik (2026-12-02) menjelaskan bahwa cerita pengguna, klasifikasi Core, Supporting, dan Generic, dan prototipe berada di luar Skeleto, dan bahwa entity dan use case adalah hasil penyimpulan (inferensi) agent AI dari kode prototipe dalam bahasa apa pun, diusulkan agent dan diputuskan pemilik. Aturan prosesnya sudah tertulis (`docs/proses/pengembangan.md`, DEV-1 sampai DEV-6, DEV-15, DEV-16, DEV-17, DEV-18), tetapi belum ada skill atau agent yang bertanggung jawab atas tahap ini: satu-satunya skill, `skeleto`, hanya menunjuk ke aturan itu, dan metode membaca kode prototipe untuk menemukan entity dan use case belum berupa metode. Pemilik menyetujui pembagian: sebuah skill untuk bagian yang butuh percakapan dengan pemilik (wawancara, klasifikasi, persetujuan) dan sebuah agent untuk menyimpulkan entity dan use case dari kode prototipe, dengan serah terima ke Skeleto berupa usulan yang disetujui pemilik.

## Request

Rancang tahap depan bersama pemilik, satu keputusan sekali: (1) bentuk dan isi usulan yang diserahkan ke Skeleto, (2) metode agent membaca kode prototipe dalam bahasa apa pun dan keluarannya, (3) pembagian aturan antara skill tahap depan, agent, dan skill `skeleto`, termasuk apa yang dipindah dari DEV-1 sampai DEV-6, 15, 16, 18. Hasilnya keputusan tertulis, lalu tiket implementasi.

## Done when

- [x] Pemilik menyetujui tertulis tiga keputusan rancangan di atas (bentuk usulan, metode inferensi, pembagian aturan), satu per satu.
- [x] Keputusan tertulis di `TEMUAN.md` dan, bila menyentuh aturan, di `docs/` dengan kata-kata mandiri dalam bahasa biasa.
- [x] Tiket implementasi untuk skill tahap depan, agent inferensi, dan perubahan skill `skeleto` sudah dibuat dan menunjuk keputusan ini.

## Out of scope

Menulis skill atau agent itu sendiri (tiket implementasi); pembangkit kontrak API atau spesifikasi OpenAPI; dukungan backend selain TypeScript.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Design decision 1 (owner, 2026-12-02): the handoff proposal is option C: code skeleton for entities and use cases (JSON markers, Planned on unbuilt use cases), reviewed by the owner in the viewer, plus one short text document only for what cannot live in code: classification of areas with reasons, and the API contract draft.
- Design decision 2 (owner, 2026-12-02): the inference method is option C: anchored on the prototype's data-access layer (dummy repository, one method per use case, DEV-16) for use cases, Request/Response and entities; for what has no anchor there the agent may infer from screens; EVERY proposed item cites its evidence (prototype file and line) and is marked 'from repository' or 'inferred from screen, please confirm'.
- Design decision 3 (owner, 2026-12-02): division agreed. Front-stage skill holds DEV-1,2,3,4,5,6,15,16,17,18; the inference agent follows decision 2 and relies on DEV-16 and DEV-17; the skeleto skill holds DEV-7 to 14, 19, 20 and starts from the approved proposal. docs/proses/pengembangen.md is split into two files (front stage; from entity and use case) with rule numbers unchanged and never reused.
