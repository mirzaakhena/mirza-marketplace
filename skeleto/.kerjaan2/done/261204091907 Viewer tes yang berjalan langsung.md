---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091905, 261201204107, 261204092302]
touches: [packages/explorer/src, packages/explorer/package.json, packages/explorer/test, packages/explorer/README.md, skills/skeleto/SKILL.md, skills/skeleto/scripts/install.sh]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Pemilik ingin melihat apa yang sedang dites dan sudah sampai mana: viewer terpisah dari viewer statis (entity, use case, state), hanya terbuka selama tes berjalan. Usulan sumber event yang disepakati: reporter khusus node:test (mulai, lulus, gagal, durasi) tanpa menambah apa pun ke kode tes, ditambah event bermakna bisnis dari helper tes skeleto (`assertTransition`, `assertCombination`), misalnya "Contract: Searching ke Accepted terbukti". Pengirim menyebut ini butir paling besar.

## Request

Rancangan tampilan dari pemilik (2026-12-04): kotak-kotak kecil per tes seperti defragment cakram, berwarna menurut status, dikelompokkan, panel rincian di bawah saat kotak diklik, panel khusus tes gagal, realtime lewat SSE, gulir otomatis.

Selama tes berjalan, pemilik bisa membuka viewer langsung yang menampilkan tes yang sedang berjalan, yang lulus dan gagal, durasinya, dan transisi bisnis yang terbukti, tanpa mengubah kode tes.

## Done when

- [x] Reporter tes menghasilkan event mulai, lulus, gagal, dan durasi tanpa perubahan pada kode tes.
- [x] Viewer hanya terbuka selama tes berjalan dan terpisah dari viewer statis.
- [x] `skills/skeleto/scripts/install.sh` menulis skrip `npm test` aplikasi dengan reporter viewer langsung di samping reporter terminal biasa, sehingga viewer menyala setiap kali tes dijalankan; `SKELETO_LIVE=0` mematikannya; `npm test` repo skeleto sendiri tetap tanpa viewer.
- [x] Halaman menampilkan setiap tes sebagai kotak kecil, dikelompokkan (misalnya per berkas tes), seperti tampilan defragment cakram: abu-abu belum dijalankan, hijau lulus, merah gagal, kuning untuk tes yang dilewati (skip) atau belum diisi (todo); kotak yang sedang berjalan terlihat berbeda (berkedip atau berbingkai).
- [x] Mengklik sebuah kotak menampilkan rinciannya di panel di bawah kotak-kotak: nama tes yang jelas, kelompoknya, durasi, status, dan pesan kegagalannya bila gagal.
- [x] Semua tes yang gagal dikumpulkan di satu panel tersendiri.
- [x] Halaman diperbarui seketika lewat server-sent events (SSE) tanpa dimuat ulang, dan bergulir otomatis mengikuti tes yang sedang berjalan bila jumlahnya banyak.
- [x] Dites pada contoh aplikasi.
- [ ] (owner) Pemilik menjalankan tes contoh aplikasi dan menyatakan kemajuan tes terbaca langsung.

## Out of scope

Menyimpan riwayat jalannya tes; event bermakna bisnis dari helper transisi dan kombinasi (dipisah ke 261204092302).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How is the live viewer opened and closed? Recommended: the reporter starts a local HTTP server on 127.0.0.1 when the run starts, on a free port (override with an environment variable, e.g. SKELETO_LIVE_PORT), prints the URL once, pushes events to the page as they happen, and stops when the run ends; the page then keeps showing the final state but no longer updates. No browser is opened automatically (agents run tests headless). Alternative: open the browser automatically.
  → Saya setuju dengan saranmu (server lokal di port kosong, alamat dicetak sekali, halaman diperbarui langsung, server berhenti saat tes selesai, browser tidak dibuka otomatis) (owner, 2026-12-04)
- Q2 [answered] How is it switched on, and does the normal terminal output stay? Recommended: opt-in by the test command only, e.g. 'tsx --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=skeleto-explorer/reporter --test-reporter-destination=stdout test/**/*.test.ts', with the reporter exported from the skeleto-explorer package; the usual spec output stays. Test files are not changed. Alternative: always on whenever skeleto-explorer is installed.
  → By default selalu menyala (b). Warna kuning untuk tes yang dilewati atau belum diisi: setuju. (Viewer menyala setiap kali tes dijalankan selama explorer terpasang, tiap jalannya di port kosong sendiri; tampilan terminal biasa tetap ada; kode tes tidak diubah.) (owner, 2026-12-04)
- Q3 [answered] 'On by default': node:test loads only reporters the test command names, so a package cannot switch itself on. Options: (a) install.sh writes the app's npm test script with the live reporter beside the terminal one; (b) a 'skeleto-explorer test [files...]' command running tsx --test with both, which the skill tells agents to use. Recommended: (a), plus SKELETO_LIVE=0 to switch it off in CI.
  → setuju (a: skrip pemasangan menulis npm test aplikasi dengan reporter viewer di samping tampilan terminal biasa; SKELETO_LIVE=0 mematikannya, misalnya di CI) (owner, 2026-12-04)
- Q4 [answered] Does this repo's own npm test (core and packages) also start the live viewer? Recommended: no; only applications and the example the ticket tests on, so worker and CI runs here stay headless.
  → setuju dengan pilihan kamu untuk 'tidak' (npm test repo skeleto sendiri tidak menyalakan viewer; hanya aplikasi dan contoh yang menguji viewer) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The live viewer is one self-contained page served by the reporter, using the shared style module for light and dark and narrow screens, and it is not linked from or built into the static viewer.
  Why: The ticket says separate from the static viewer; the static pages share view/style.ts
  If wrong: Merge the pages

## Decisions
- Lane standard: test reporter and a local live server; no data that cannot be recovered
- No blocker, but queued last of the feature tickets (sender: largest, least felt)
- Held in backlog: Q3 (how 'on by default' is switched on) must be answered first; 261204092302 waits for it
- Q4 (live viewer in this repo's own test runs) must be answered too before todo
- Q3 and Q4 answers written into Done when (install.sh wiring, SKELETO_LIVE=0, this repo stays headless)
- 2026-12-04 moved to todo: Owner answered all questions; wave 2 (2026-12-04)

## Manual checks
- M1 [waiting] (item 9) 1. In a Skeleto application run npm test (installed by install.sh).
  2. Open the printed Live tests address in a browser while tests run.
  3. You should see boxes turn green, red or yellow live, with details on click and a failed panel.

## Handoff
Added a node:test reporter (packages/explorer/src/reporter.ts, exported as skeleto-explorer/reporter from the built dist file) serving a separate live page (src/view/live.ts) over SSE on 127.0.0.1, free port or SKELETO_LIVE_PORT, stopping when the run ends; SKELETO_LIVE=0 disables. A test is running from test:dequeue (node 22 sends test:start only after it ends); boxes are keyed by file, line, column and name, with the full name set at dequeue; suites and file entries get no box. install.sh writes the app's npm test with both reporters. Root npm test unchanged.

## Review
- 2026-12-04 standard, round 1, at e358185: sent back.
  How I checked: ran install.sh from a copy of HEAD into an empty app (it wrote the npm test script as claimed). Added the explorer example plus test/more/many.test.ts (describe 'outer suite' > describe 'inner suite' > 2 tests, then 'shallow'; 120 top-level 'case i' tests of 60 ms each, case 77 throws; one skip; one todo; two tests named 'dup', the second throws) and test/other.test.ts (40 tests of 80 ms). Ran npm test and drove the live page in headless Chromium (playwright-core with the cached chrome-headless-shell) while the run went. Also dumped the raw node:test events with a small reporter of my own.
  Kind 1, the running state comes too late (fails 4 and 7). In Node 22 a real run sends test:start only after the test has finished. Raw events for 'case 1': 92081 test:dequeue, 92141 test:complete, 92142 test:start, 92142 test:pass. reporter.ts sets 'running' only on test:start, so a box goes from grey straight to green. Checking .box.s-running every 400 ms over 5 s found none ('0 running' each time). Every 50 ms over about 8 s: 5 of about 160 checks found one, a flicker. So 4 ('the running box looks different') fails. 7 also fails: scrollIntoView only fires at that late start, and the page never followed. Use test:dequeue as the moment a test starts. reporter.test.ts cannot catch this: it accepts 'running || pass' for 'slow'.
  Kind 2, wrong names and grey boxes with nesting (fails 4 and 5). node:test enqueues all top-level tests of a file before nested ones (n=0 'dup', n=0 'dup', then n=1 'inner suite', n=1 'shallow', n=2 'deep one'). The stack in reporter.ts takes the last top-level name as the parent, making queued boxes 'dup > inner suite', 'dup > shallow', 'dup > shallow > deep one' and 'dup > shallow > deep fail'. Nothing matches them; they stay grey after 'run finished', as does one box per file named after its path. Final page: 174 boxes for 168 tests; '6 not run yet run finished'; headers 'many.test.ts 127/132', 'other.test.ts 40/41'. So grey does not mean 'not run yet', and these names are wrong. The describe-first fixture in reporter.test.ts hides this: add top-level tests before a nested describe, and a second file.
  1: met. Events reach the page with no change to test code: pass, fail, skip, todo, durations and failure text were all seen in the browser. The start event is real but late, see kind 1.
  2: met. The page is served only during the run: a browser goto after the run gave ERR_CONNECTION_REFUSED. It does not link to the static viewer.
  3: met. install.sh run end to end wrote the scripts.test line as specified. With SKELETO_LIVE=0 no 'Live tests' line is printed and the spec summary is the same (tests 168, pass 162, fail 4). The root package.json test script is unchanged.
  6: met. In the browser, the failed panel listed all 4 failures, and clicking an entry selected the box and filled the details. Note: a file that fails to load shows only 'test failed'; the real cause (ERR_MODULE_NOT_FOUND) is lost.
  8: met as far as it goes. The worker ran the in-repo example; I also ran it from an installed app, where the example test file fails to import skeleto-explorer/transition. That import failure was already there before this ticket: follow-up F1.
  note: colours were checked in the browser (light: grey 170,177,186; green 45,164,78; red 209,36,47; yellow 191,135,0). The detail panel sits under the boxes (groups bottom 331, detail top 402). Dark mode and narrow screens were judged by reading only.
- 2026-12-04 standard, round 2, at ee49705: passed.
  How I checked: from a copy of ec5854c, ran install.sh into an empty app. Tests: nested describes, top-level tests before a describe, duplicate names, looped describes, t.test subtests, skip, todo, a failure, 2 files. Drove the page in headless Chromium during npm test, checking every 100 ms.
  1: carried (met in round 1). Reporter test now requires that 'slow' is seen running before passed.
  2: carried (met in round 1). Re-proven: a browser goto after the run gave ERR_CONNECTION_REFUSED.
  3: carried (met in round 1). install.sh re-run end to end and wrote the same scripts.test line.
  4: fixed. A blinking, outlined running box was seen in 79 of 79 checks (animation blink, outline solid). End state: 174 boxes for 174 tests, 0 queued, 0 running; grey, green, red and yellow by state; group headers 133/133 and 40/40.
  5: fixed. Names are full and correct: 'outer suite > inner suite > deep fail', 'looped a > same', 'looped b > same', 'parent with subtests > sub 1', and both 'dup'. Clicking a box showed name, group, status, duration and the assertion text in the panel under the boxes.
  6: carried (met in round 1). Failed panel listed all 4 failures.
  7: fixed. Updates arrive live over SSE. The page followed the running test: the running box was inside the viewport in 78 of 79 checks, at 12 different scroll positions.
  8: carried (met in round 1). The example test file in an installed app still fails to import skeleto-explorer/transition (follow-up F1, not caused by this ticket).
  9: owner line, does not block. M1 steps work from a cold start (install.sh, npm test, open the printed address) and end in what to see; I followed them in a headless browser.
  note: node reports test files one at a time, so the second file's boxes appear only after the first finishes. The branch also carries the merged affected-tests work (261204091906), not reviewed here. Dark mode and narrow screens judged by reading only.

## Follow-ups
- F1 [ticketed] skeleto-explorer packs only dist (package.json files: ["dist"]) but exports ./transition as ./src/transition.ts, so in an application installed by skills/skeleto/scripts/install.sh, 'import { assertTransition } from "skeleto-explorer/transition"' fails with ERR_MODULE_NOT_FOUND node_modules/skeleto-explorer/src/transition.ts. Reproduce: run install.sh in an empty dir, copy packages/explorer/example and test/example_transition.test.ts + test/memory_library.ts into it, npx tsx --test test/example_transition.test.ts. Fix: export the built dist file (as ./reporter does) or add src to files.
  → 261204142401
