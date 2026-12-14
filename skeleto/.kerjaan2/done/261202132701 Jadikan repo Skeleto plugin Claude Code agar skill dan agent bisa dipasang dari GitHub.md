---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202130902, 261202130903]
touches: [.claude-plugin/, README.md, test/plugin.test.ts, skills/skeleto/SKILL.md, skills/skeleto/scripts/install.sh]
created: 2026-12-02 13:27
---

## Background

Pemilik (2026-12-02) tidak ingin skill dan agent Skeleto hanya hidup di satu komputer; ia berencana menerbitkannya sebagai sumber terbuka dan ingin skill dan agent menjadi bagian dari Skeleto. Contohnya ada di repo `kerjaan2` miliknya: sebuah plugin Claude Code dengan `.claude-plugin/plugin.json` dan `marketplace.json`, folder `agents/`, dan folder `skills/`, yang dipasang dari GitHub tanpa menyalin berkas. Skeleto sekarang punya satu skill (`skills/skeleto`) yang dipasang dengan cara disalin, dan dua tiket sedang dirancang: skill tahap depan dan agent inferensi, keduanya diletakkan di `skills/` dan `agents/` di akar repo.

## Request

Jadikan repo ini plugin Claude Code: tambahkan `.claude-plugin/plugin.json` dan `marketplace.json` (nama, deskripsi, versi, pemilik, lisensi MIT), pastikan semua skill di `skills/` dan semua agent di `agents/` ikut terpasang sebagai bagian plugin, dan tuliskan di README (bahasa Inggris, untuk publik) cara memasangnya dari GitHub. Buktikan bahwa skill beserta tautan ke dokumen aturannya bekerja setelah plugin dipasang di tempat lain, dan jelaskan kapan paket `skeleto-explorer` (yang dipakai skill lewat perintah `check`, `build`, dan `id`) tersedia bagi pengguna luar.

## Done when

- [x] `.claude-plugin/plugin.json` dan `.claude-plugin/marketplace.json` ada dengan isi yang sah (nama, deskripsi, versi, pemilik, lisensi MIT; mengikuti bentuk repo `kerjaan2` milik pemilik di `~/Workspace/kerjaan2` bila terbaca, atau dokumentasi plugin Claude Code), dengan sumber plugin = akar repo supaya `docs/`, `README.md`, dan `REVIEW_CHECKLIST.md` ikut terpasang. Nama plugin `skeleto` (nama kerja; nama lengkap skill menjadi `skeleto:skeleto`, `skeleto:discovery`, agent `skeleto:modeler`); README mencatat bahwa nama bisa berubah dan nama lengkap itu ikut berubah.
- [x] Semua skill di `skills/` (`skeleto`, `discovery`) dan semua agent di `agents/` (`modeler`) ditemukan sebagai bagian plugin tanpa penyalinan manual; tes memeriksa bahwa setiap folder `skills/*` punya `SKILL.md` dan setiap `agents/*.md` punya front matter, sehingga skill atau agent baru yang tak tercakup membuat tes gagal.
- [x] Terbukti bahwa tautan simbolik skill (`skills/skeleto/{docs,README.md,REVIEW_CHECKLIST.md}`, `skills/discovery/docs`, semuanya menunjuk ke akar repo dengan jalur relatif) tetap menuju berkas yang ada setelah repo dipasang di tempat lain: tes mengkloning repo ke folder sementara dengan `git clone` (sebagai tiruan cache plugin) dan memeriksa semua tautan di sana, dan juga memeriksa salinan yang mengikuti tautan (`cp -RL`) tidak berisi tautan putus; bila ada yang putus, diperbaiki (mis. mengganti tautan dengan salinan terbangkit) dan dibuktikan lagi. Tes tidak memakai jalur absolut repo ini.
- [x] `skills/skeleto/scripts/install.sh` dan perintah pemasangan di `SKILL.md` bekerja dari lokasi plugin yang dipasang (bukan hanya dari `~/.claude/skills/skeleto`): jalurnya dijelaskan untuk pemasangan plugin, atau dinyatakan terbatas bila belum bisa; tidak ada klaim yang belum benar.
- [x] README (bahasa Inggris, untuk publik) menjelaskan cara memasang plugin dari GitHub (perintah marketplace dan pemasangan) dan menyebut dengan jujur apa yang belum tersedia bagi pengguna luar: `skeleto-explorer` masih privat dan hanya terpasang lewat `install.sh` dari clone repo, aturan dan skill berbahasa Indonesia; hanya berkas plugin dan README yang diubah, isi skill tidak diterjemahkan.
- [x] Tes memastikan berkas plugin sah (JSON valid, kunci wajib ada, versi sama dengan `package.json`); `npm run typecheck`, `npm test`, dan `npm run build` lulus.
- [ ] (owner) Memasang plugin dari repo ini di sesi baru dengan perintah pemasangan plugin; skill dan agent muncul dan bisa dipakai.

## Out of scope

Menerbitkan `skeleto-explorer` ke npm; mengganti nama proyek; menerjemahkan isi skill ke bahasa Inggris.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Blockers landed. Risk judged: skills symlink to ../../docs etc.; a plugin install clones the repo with source = repo root so relative links survive IF git keeps symlinks; the ticket makes the worker prove it with a temp git clone and a cp -RL copy. Lane standard; solo not needed, nothing else in flight

## Manual checks
- M1 [waiting] (item 7) 1. In a fresh Claude Code session run /plugin marketplace add mirzaakhena/skeleto2 (after the branch is pushed to main).
  2. Run /plugin install skeleto@skeleto.
  3. Restart, then list skills and agents: skeleto:skeleto, skeleto:discovery and agent skeleto:modeler appear.
  4. Invoke skeleto:skeleto and open one linked doc such as docs/README.md.

## Handoff
Repo is now a Claude Code plugin: .claude-plugin/plugin.json and marketplace.json (name skeleto, version 0.1.0 must equal package.json, source ./). test/plugin.test.ts checks manifests, that every skills/* and agents/*.md has front matter, and clones the committed repo to verify skill symlinks and cp -RL copies. It clones HEAD, so new files it inspects must be committed. README gained a 'Claude Code plugin' section (inline code only, since readme.test refuses unchecked fences). SKILL.md install path made location-agnostic.

## Review
- 2026-12-02 standard, round 1, at 534eac7: passed.
  1: validate passes; lists skeleto:skeleto, skeleto:discovery, agent skeleto:modeler; source ./, MIT, owner present; README notes working name
  2: test/plugin.test.ts 5/5 pass; front matter check covers every skills/* and agents/*.md
  3: 4 tracked symlinks (120000); test git-clones to a temp dir, links resolve, cp -RL copy has none; no absolute path
  4: SKILL.md install path location-agnostic and honest about needing the whole repo; full install.sh from plugin cache not run (by reading only)
  5: README section gives marketplace add and install commands, says explorer is private and docs are Indonesian; origin matches mirzaakhena/skeleto2
  6: tests check JSON validity, required keys and version equal to package.json; full suite not rerun per brief
  7: owner line, M1 has cold-start steps
  note: validate warnings (CLAUDE.md at root, ICON_MISSING) are not real problems; test clones committed HEAD, needs .git and symlink support, acceptable
