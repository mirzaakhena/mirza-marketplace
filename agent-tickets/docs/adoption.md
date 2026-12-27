# Adoption: agent-tickets, kerjaan2, skeleto

Pengingat apakah sebuah fitur kerjaan2 atau skeleto sudah diadopsi, diganti,
digugurkan, atau belum dibangun, dikelompokkan per status supaya
perkembangannya mudah dipantau. Dasar: inventaris kerjaan2 per commit `98b19bb`
(13 Desember 2026). Nomor § merujuk catatan keputusan pemilik
(`development-process/proses-development.md`).

Aturan kerja (§108): untuk setiap masalah di agent-tickets, cek dulu apakah
kerjaan2 pernah mengalaminya dan bagaimana menanganinya. Perbarui berkas ini
setiap kali sebuah baris berubah status.

Status: **diadopsi** (sama), **diubah** (diadopsi dengan perubahan),
**diganti**, **gugur** (dibuang atas keputusan pemilik), **belum** (belum
dibangun), **ditanya** (menunggu keputusan pemilik).

## kerjaan2

Ringkasan per 13 Desember 2026, sesudah langkah 1–3 (§111), Viewer fase 1, dan status `cancel` (§112): 20 diadopsi, 29 diubah, 7 diganti, 7 gugur, 7 belum, 0 ditanya.

### Diadopsi (diambil apa adanya)

| Fitur kerjaan2 | Di agent-tickets / alasan |
|---|---|
| Id tiket | `yymmddHHMM` + penghitung `01`..`99` dalam menit itu, hanya di nama berkas (TKT-19, §122); milestone `MS-` + format yang sama (MIL-6) |
| `show`, `ls`, `status`, `history` | `agt show/ls/status/history` |
| `k2 commit-board` | `agt commit-board` sekali per batch; init dan land meng-commit sendiri |
| Lane naik otomatis | RAISED saat land |
| `k2 start` | `agt start`, branch `agt/<id>` |
| `max_parallel` | Tanpa queue.yml |
| Tes yang lulus tidak diulang reviewer (`00ca835`) | COUNTED-RUN (§74) |
| `k2 land` | Bentrok kembali ke worker yang sama (§72) |
| `k2 brief` per lane/mode, `roles/*.md` | `agt brief` memilih blok `roles/<role>.md` dari keadaan tiket di board (worker: stage dod/work/debt dan mode-nya; reviewer: stage REVIEW dari `agt next`; analyst: `--job`); `agents/*.md` tinggal tipis (§108) |
| Tes gagal disebut namanya | TEST-5 |
| Batas waktu tes | 15 menit |
| Dua kali timeout menghentikan tiket | Setiap timeout `agt test`/`agt submit`/land dicatat di tiket; yang kedua sejak keputusan owner terakhir menghentikan tiket: menunggu owner tanpa memakai tempat, `agt owner retry-same\|retry-new` atau amend, lalu hitungan mulai lagi. Full test tidak dihitung (TEST-15, §111) |
| `log/<id>.jsonl`, `k2 history` | + board log |
| `k2 handoff`, Review oleh alat | Handoff ditulis worker, Review ditulis alat |
| Cara bertanya ke pemilik | + reminder dan id stabil per butir (§86, §121) |
| `language` | §84 |
| `roles.mjs` (hak perintah) |  |
| `ancestorRole` (peran dari proses induk) |  |
| Hang guard (`sleep`, `tail -f`, `watch`) | `core/hang.mjs` dari kerjaan2; `agt guard` menolaknya untuk worker, reviewer, dan analyst di repo mana pun, sebelum pemeriksaan papan; satu baris di `roles/worker.md` dan `roles/reviewer.md` |
| Hook `agent-sent` | `agt agent --hook` |

### Diubah (diambil dengan penyesuaian)

| Fitur kerjaan2 | Di agent-tickets / alasan |
|---|---|
| Papan per folder status, `k2 init` | `.agent-tickets/`, `agt init`; folder `cancel` sejak §112 |
| Status `cancel` | `agt cancel <id> --words` (§112, LIFE-T27): hanya owner lewat foreman, dari status apa pun sebelum `done`; alasan wajib berupa kata-kata owner, dicatat di Review, log tiket, dan log papan (kerjaan2: `k2 move <id> cancel --why`, siapa pun boleh, alasan masuk catatan keputusan tiket). Worktree dibersihkan saat itu juga (kerjaan2: `--force` lalu `doctor --fix`), kecuali yang masih berisi perubahan belum di-commit; branch yang belum ada di main disimpan. Keluar dari hitungan milestone, dari tempat `max_parallel`, `agt next`, dan `agt questions`; tiket yang menunggunya (`blocked_by`) tetap tertahan dan dikaji ulang analyst (`agt next`: `REEXAMINE`, `agt brief --job reexamine`; usulan amend atau batal analyst dicatat dengan `agt reexamined` dan menunggu owner), seperti kerjaan2 menahannya |
| Bagian tiket | Assumptions/Decisions ke code labels, Follow-ups gugur (§44) |
| `k2 new` | `agt new` oleh analyst (§62) |
| Batas butir Done when (`done_when_limit: 8`; `k2 ready` mencatat "consider splitting", planner memecah) | DOD-11, DOD-34: worker menimbang lagi sesudah Done when ditulis dan reviewer DoD boleh mengembalikan "too big" dengan ukuran "bagian yang bisa land sendiri"; alat hanya menyebut Done when di atas 4000 karakter di brief reviewer. Ukuran karakter, bukan jumlah butir: di papan chatbot-ai 46 dari 139 tiket berbutir 8 atau lebih |
| `k2 set`, `rename`, `move` | `agt set`, `agt write`, `agt move` (backlog↔todo; ke todo hanya dengan milestone yang dipilih owner, §124: tidak ada planner yang menarik tiket dari backlog seperti di kerjaan2) |
| `settings.yml` | `settings.json` dengan setting baru (§64, §66, §78, §92) |
| Survei dan `flag --order` | `agt stop --prerequisite` di DoD stage (§54) |
| `k2 ask --blocking` | `agt question new --ticket <id>` di DoD stage, `--gap` di work stage (§62, §67) |
| How to reproduce | Wajib untuk bug (§77) |
| Out of scope opsional | Wajib, tembok (§45, §67) |
| Seal saat start | Seal saat DoD disepakati, mencakup seluruh contract (§80, §81) |
| `k2 amend --why` | `agt amend --words`; tiket done kembali ke todo |
| `k2 submit` | Tanpa merge main saat submit |
| `k2 verdict --fail` | `agt verdict --grounds` merujuk DoD (§49) |
| Branch bergerak sesudah submit: `NO VERDICT`, kembali ke worker | Diadopsi untuk putusan lolos; penolakan tetap dicatat (REV-22) |
| Reviewer "break the code" | Sabotage check hanya bila tes satu-satunya bukti atau sensitif (§74, §78); tes lemah menolak hanya untuk uang, login, izin, data pribadi, dan penghapusan data yang tidak bisa dikembalikan (REV-23) |
| `k2 retry`, `k2 accept` | `agt owner retry-same\|retry-new\|accept` (§65); juga untuk tiket yang berhenti (TEST-15, LIFE-T26) |
| `assume --business` dilaporkan saat land | Baris ASSUMPTION dari code labels (§51) |
| `k2 release` | Hanya `agt stop <id> --stopped "<alasan>"` oleh foreman untuk tiket in_progress: alasannya dicatat di log dan Questions, tiket menunggu owner tanpa memakai tempat (LIFE-T26). Tanpa `--stopped` menjadi catatan `ended`: otomatis oleh hook, atau `agt agent ... --ended` (AGT-58). Perintah `release`-nya tidak diadopsi: `agt agent` sudah menggantikannya (§111) |
| `k2 doctor --fix` | `agt doctor [--fix]`: worktree liar, branch `agt/<id>` yang tiketnya done dan sudah di-merge atau tidak ada, lock basi; `--fix` hanya menghapus yang bersih. Pemeriksaan queue, state, dan tiket yang tak terbaca tidak dibawa (konsepnya tidak ada) |
| Test command, `--tests`, full-test | Specific/fast/full (§64) |
| Rerun hanya yang gagal (`daa5963`) | `agt test --failed` (§85) |
| `k2 learn`, audit lessons | `agt lessons`, batas jumlah, dirapikan analyst (§92) |
| Worker report 6 baris | Satu baris + ≤3 catatan (§83) |
| `k2 manual` | Manual checks ditinjau di milestone gate (§79) |
| SKILL foreman, `k2 next` | SKILL agent-tickets (yang sama di semua mode) dan `agt brief --role foreman` (menurut mode papan), `agt next` |
| `k2-guard` (role prefix tanpa allow) | Awalan di setiap Bash agent seperti kerjaan2, juga bila sesi dibuka di folder tanpa papan (§115); `agt guard` juga memeriksa tulisan file di repo berpapan |
| Hook SessionStart | `agt session-start`: baris `agt next` yang hidup (tanpa START dan OWNER), jumlah `agt questions`, ajakan `agt status`, dan satu baris `Viewer:` (viewer dijalankan di latar bila belum ada, F91) |
| Hook SubagentStop | `agt subagent-stop`, hanya worker: worker yang berhenti padahal papan belum bergerak sejak ia diutus ditahan sekali (`stop_hook_active` lalu dilepas). Tanpa tanda `ended` di papan dan tanpa pengecualian run latar (agent-tickets tidak punya run latar); planner tidak ada |
| Viewer (`k2 view`) | `agt view` fase 1 (`viewer/`): server baca-saja (GET/HEAD) untuk semua papan di bawah satu folder, Home dengan jumlah per status dan lencana "at work"/"need you", papan kanban lima status (todo dikelompokkan per milestone), laci tiket (Contract, Record, Timeline), pembaruan langsung lewat SSE, kegiatan agent dari transcript. Kolom cancel tersembunyi sampai pil kolomnya diklik, seperti kerjaan2; todo per milestone dalam urutan `agt next`; kotak Done when terisi saat tiket lolos review atau `done`. Fase 1 ditutup dengan tab: Tickets (dulu History, F58: semua tiket sebagai tabel, papan dalam bentuk lain, dengan sub-tab All/Backlog/Todo/In progress/Review/Done/Cancel; kolom situasi seperti kartu, agent dan tes yang berjalan, waktu dibuat/mulai/mendarat atau batal, lama dari start, ditolak, land-back, DoD dikembalikan; tanpa grafik dan ubin F55–F57), dan Control (nama sementara) dengan sub-tab Question (daftar bernomor `agt questions` beserta yang sudah dijawab, berkolom No./Status/Kind/Label/Where/Item/Answer; `Gap` yang ditanyakan di tiket satu butir, §113), satu sub-tab per jenis label (TechDebt, Gap, Decision, Assumption, Recommendation; tabel bergaya skeleto-explorer dengan pencarian; label di owner queue berstatus mencolok "waiting for you · nomor n"), serta tab sendiri Agents (peran dengan saringan All/Analyst/Worker/Reviewer, semua tiket yang pernah dilayani menurut urutan dispatch pertama, status, kegiatan terakhir, konteks terhadap context_limit, dan laci agent dari transcript-nya: berkas yang diubah, perintah agt, 30 tool call terakhir, ditandai per tiket menurut waktu dispatch); laci tiket menampilkan label yang menyebut tiketnya. Dari tampilan kerjaan2 juga: huruf IBM Plex Sans Condensed dan Plex Mono (SIL OFL 1.1, `viewer/web/fonts/`), garis yang menyambung titik-titik Timeline, dan kolom papan yang berbagi lebar. Model agent (mis. Opus 5.5) di tabel dan laci Agents, dari transcript-nya; entri Review ditulis dengan jam (YYYY-MM-DD HH:MM). Fase 2 selesai: replay papan (F34–F39), tombol tema (System/Light/Dark), tab Tests (run yang sedang berjalan dan yang terakhir selesai, tanpa kotak TAP F70–F78; laci tes dengan keluaran langsung), penanda "tests running" di kartu dari berkas `runs/<nama>.running`, auto-start viewer dari hook SessionStart (F91), mode LAN `--lan` dengan pemeriksaan host (F93); langkah agent dibaca tiap 5 detik. Mode demo `agt view --demo`: papan contoh di memori dengan semua keadaan tiket, dan pengatur keadaan per tiket (Demo settings) yang disimpan di browser. Tab Dashboard sebelum Board: kecepatan, ke mana waktu habis, hasil review, milestone, worker, run tes cepat, dihitung dari log tiket. Yang menunggu owner dipisah dua (nomor tetap): "Holds work" (pilihan owner dan pertanyaan tiket, ditulis dengan judul tiket dan kata-kata biasa; perintah `agt` jadi tooltip) di atas, "To review" (label Assumption/Gap/Recommendation di kode) di bawah dan terlipat; hitungan di tab Control/Question, lencana Home, ubin "Waiting for you" (tautan ke Question, sampai 3 judul tiket) memakai angka "holds work" dengan jumlah "to review" di sampingnya; `agt questions` berblok HOLDS WORK lalu TO REVIEW, baris OWNER `agt status` menyebut keduanya. Tanpa lane, queue | Tab Flow sesudah Tests: diagram alur tiket dibaca langsung dari `docs/alur-tiket.html` (penanda `data-node`/`data-edge`); dengan `?tab=flow&id=<tiket>` (tombol "Show flow" di laci tiket) kotak tempat tiket berada menyala, jalur yang sudah dilewati ditebalkan dengan hitungan kunjungan (×2), daftar langkah berjam yang bisa diklik, dan replay perjalanannya (Play/Pause/Resume/Stop: Stop mengembalikan ke tampilan awal, jalan lagi hanya lewat Play, kecepatan, penggeser, jeda panjang dipersingkat); saat diputar, penanda tiket berjalan menyusuri garis panah yang dilalui. Diagram punya dua titik start: ke Backlog, dan langsung ke Todo untuk tiket yang milestone-nya sudah dipilih (§124). Tab Dependencies sesudah Flow: graf `blocked_by` antar tiket `todo`, `in_progress`, dan `review` (status tertulis di tiap kotak) dengan gaya diagram Flow (`viewer/web/deps.js`), bisa di-zoom (tombol − dan +, Fit width, Ctrl/⌘ + roda atau cubit trackpad). Data dipotong di server (`viewer/paging.mjs`; kerjaan2 mengirim semuanya dan hanya memotong kolom done di halaman): Tickets, label, Question, dan Agents 50 baris per halaman, kolom papan 30 kartu pertama dengan "Show more"; saringan, pencarian, dan urutan dihitung server atas semua baris; yang menunggu owner dan graf Dependencies tidak pernah dipotong. Konteks foreman di bar atas (`viewer/foreman.mjs`): sesi hidup yang pernah mengutus agent di papan itu, terhadap batas lunak dan kerasnya; lebih dari satu diberi peringatan.
| Brief pengganti: baca tiket, `Handoff`, `Review`, dan `git log` worktree dulu | Muncul bila worktree sudah berisi pekerjaan, juga `git status`. Tambahan di agent-tickets: `Pause note` yang ditulis worker saat board dijeda (AGT-56); kerjaan2 tidak punya catatan setengah jalan |

### Diganti (cara lain di agent-tickets)

| Fitur kerjaan2 | Di agent-tickets / alasan |
|---|---|
| `k2 ready` | Tanda `ready` saat seal (§62) |
| 3 lane, `strict_paths` | Light ticket + sensitive_paths + red-proof (§76, §78) |
| `assume`, `overturn`, `decide` | Code labels (§44) |
| `check`, `uncheck`, `void` | Centang bukan bukti; void lewat amend |
| `k2 inbox` | `agt questions`, setiap butir dengan id stabil (§121, ralat §86). Sejak §126 pertanyaan ke owner satu berkas di `questions/`, juga yang tanpa tiket (kerjaan2: inbox hanya berisi yang menempel ke tiket) |
| STUCK berbasis waktu | STUCK berbasis kegagalan berulang (AGT-44) |
| Full test tiap 5 tiket atas izin | Otomatis saat milestone tercapai (§89, §91) |

### Gugur (ditinggalkan atas keputusan pemilik)

| Fitur kerjaan2 | Di agent-tickets / alasan |
|---|---|
| Frontmatter priority, lane, solo, touches | Lane gugur (§76); area bukan konsep (§62): business part hanya ujian analyst untuk menandai `related`, bukan field, opsi perintah, atau keadaan (§119); `solo` (groundwork berjalan sendirian) tidak diadopsi, cukup `blocked_by` dan land-back (§112) |
| `k2 quick` | Semua tiket ditulis analyst; diganti light ticket |
| Planner, queue, goal, pause, together, `k2 go` | §57, §75 |
| `flag --conflict` | §54 |
| Auto-integration, integration reviewer | §72 |
| Item `(owner)` di Done when | §79 |
| `followup` | Reviewer tidak membuat tiket (§44–§49) |

### Belum dibangun

| Fitur kerjaan2 | Di agent-tickets / alasan |
|---|---|
| `k2 test --last` | Agent-tickets menjalankan tes di latar depan saja, jadi kebutuhannya belum terlihat |
| Tes paralel, K2_SLOT, giliran tes | OPEN-5 |
| Live test events, `testing/test.ts` | OPEN-6 |
| Model per peran, owner settings | OPEN-8 |
| Anggaran kata teks agent dijaga tes |  |
| `/kerjaan2:backlog` |  |
| Nama tes gagal untuk Go, Rust, PHPUnit/Pest, pytest, Terraform | Kini dikenali: TAP, reporter spec (✖), jest/vitest (✕ ×). Bahasa lain tetap jalan (lulus/gagal dari kode keluar), hanya nama tes gagal dan `--failed` yang tidak tersedia. Ditambah saat ada proyek nyata, diuji dengan keluaran sungguhan |

### Menunggu keputusan pemilik

Tidak ada.

## skeleto

| Fitur skeleto | Status | Di agent-tickets / alasan |
|---|---|---|
| `TechDebt Planned <lapis>` | diadopsi | |
| `TechDebt Shortcut` | diubah | + milestone sebagai tenggat (§88) |
| Celah `TechDebt <id>` | diganti | Label `Gap` (§61) |
| `Assumption`, `Recommendation` | diadopsi | |
| `Decision <id> (<asal>)` | diadopsi | |
| Id 6 karakter buatan alat | diadopsi | `agt label-id` |
| Rujukan `(:<id>)` | diadopsi | |
| Explorer `check` | diubah | `agt labels`, semua bahasa |
| Aturan hapus label | diubah | Aturan teks, tidak dicek mesin |
| Larangan nomor tiket di label | gugur | Boleh sebagai rujukan tambahan (§87) |
| `BusinessError tech_debt`, kerangka Planned, explorer read/build, Entity/UseCase/Gateway | tetap di skeleto | agent-tickets independen (§62) |

## Baru di agent-tickets

DoD stage sebelum kode; kedalaman pembuktian; Out of scope sebagai tembok;
milestone dengan gate dan full tests otomatis; label `Gap` dan Shortcut
bertenggat; commit label-only reviewer; Gap uang/data/akses yang menahan
tiket; analyst sebagai notulen dan penulis semua tiket; worker reuse; context
limit terukur, kini dalam token per peran (bukan persen) dengan model per peran,
deteksi cache dingin, dan alarm handoff foreman lewat `agt next` (§125); tiga pilihan owner setelah dua penolakan; ambang fast tests;
`agt questions` dengan id stabil per butir (§121); reminder.

## Ditunda: keamanan guard (§109)

Prioritasnya menata ulang kerjaan2, bukan aman dari serangan. Guard adalah
pagar terhadap kesalahan agent, bukan penjara terhadap agent jahat. Temuan di
bawah dicatat untuk diselesaikan di waktu senggang. Sumber: reviewer keamanan
atas commit `2415780`.

| Temuan | Asal | Catatan |
|---|---|---|
| Worker commit langsung ke main lewat `git symbolic-ref HEAD refs/heads/main` lalu `git commit` | baru | Juga ke branch tiket lain; `git branch -C <x> main`, `update-index`, `read-tree` |
| `git config core.hooksPath ...` dari worktree worker menulis `.git/config` bersama; hook pilihan worker lalu berjalan saat commit foreman | baru | Paling berbahaya di daftar ini |
| Alias git (`git -c alias.ci=commit ci`) | baru | |
| Path dengan huruf besar-kecil berbeda lolos di macOS | baru | Pakai `fs.realpathSync.native` |
| Guard berpatokan pada `cwd` hook; di luar repo papan semua aturan mati | baru (regresi) | kerjaan2 tetap membawa peran |
| Awalan palsu di komentar membuat `ancestorRole` mengira peran lain | baru (regresi) | kerjaan2 hanya menerima awalan di depan baris perintah |
| Dua jalan tes bernama sama bersamaan berbagi satu penanda `runs/<nama>.running`; yang selesai duluan menghapusnya (berkas `.log` juga bertabrakan sejak dulu) | baru | Jarang; reviewer viewer fase 2 |
| Pemuatan pertama tab Agents membaca 256 KB ekor transkrip setiap agent pensiun untuk nama modelnya; sesudahnya dari cache | baru | Beban sekali saja; reviewer viewer fase 2 |
| Item Gap gabungan berganti id (dari id label ke `<tiket> Q<n>`) bila label Gap-nya keluar dari antrean (Decision ber-id sama dari tiket lain) sementara pertanyaan tiketnya masih terbuka; kedua id tetap diterima `agt answer` | baru | Sangat jarang; reviewer §113 |
| Proses cucu yang dilepas (`(...&) &`) lolos dari `ancestorRole` | sama dengan kerjaan2 | |
| Error atau timeout guard membiarkan panggilan lewat | sama dengan kerjaan2 | Tidak ditemukan pemicunya |
| `agt agent --hook` tidak mengecek siapa yang mengutus | baru | Hanya relevan untuk subagent yang punya tool Agent |
| Membaca baris perintah tidak pernah lengkap (`$VAR`, glob, `node -e`, `python -c`) | baru | Yang lolos jatuh ke alur izin pengguna |
| Bergantung pada Claude Code menerapkan `updatedInput` tanpa keputusan izin | sama dengan kerjaan2 | Terbukti jalan di uji coba pertama (13 Desember 2026): aksi worker, reviewer, dan analyst tercatat dengan perannya |
| Tes saat land dan fulltest menjalankan kode worker tanpa peran | sama dengan kerjaan2 | |
| Hook pencatat agent tanpa jalur cepat (±80 ms per Agent/Task/SendMessage di semua proyek) | baru | Biaya, bukan keamanan |
| Perintah `agt` di PATH bisa menutupi alat lain bernama sama | baru | |

## Yang buruk dari kerjaan2 (§110)

Kerjaan2 tidak buruk menurut versi; yang ditinggalkan adalah perilaku
tertentu yang membuat pekerjaan lambat dan tidak berkesudahan:

1. Tes menyeluruh dijalankan worker setiap kali selesai bekerja, menghabiskan
   terlalu banyak waktu. Di agent-tickets: tiga tingkat tes, full tests hanya di
   milestone atau ditawarkan foreman (TEST).
2. Worker perfeksionis: mencoba mencakup semua hal yang seharusnya bisa
   dikerjakan di revisit berikutnya. Di agent-tickets: DoD dua arah dan
   kedalaman pembuktian dikunci sebelum kode, Out of scope sebagai tembok
   (DOD).
3. Reviewer perfeksionis yang menemukan celah lalu membuat tiket perbaikan
   terus-menerus, sehingga backlog tidak pernah habis. Di agent-tickets:
   reviewer hanya menolak dengan merujuk DoD, kekurangan lain menjadi label,
   reviewer tidak membuat tiket; tiket dari utang lahir di milestone gate
   dengan persetujuan owner (REV, LBL, MIL).

Selebihnya, fitur kerjaan2 dinilai satu per satu menurut tabel di atas.
