# Adoption: agent-tickets, kerjaan2, skeleto

Pengingat apakah sebuah fitur kerjaan2 atau skeleto sudah diadopsi, diganti,
digugurkan, atau belum dibangun. Dasar: inventaris per commit `98b19bb`
(13 Desember 2026). Nomor § merujuk catatan keputusan pemilik
(`development-process/proses-development.md`).

Aturan kerja (§108): untuk setiap masalah di agent-tickets, cek dulu apakah
kerjaan2 pernah mengalaminya dan bagaimana menanganinya. Perbarui berkas ini
setiap kali sebuah baris berubah status.

Status: **diadopsi** (sama), **diubah** (diadopsi dengan perubahan),
**diganti**, **gugur** (dibuang atas keputusan pemilik), **belum** (belum
dibangun), **ditanya** (menunggu keputusan pemilik).

## kerjaan2

| Fitur kerjaan2 | Status | Di agent-tickets / alasan |
|---|---|---|
| Papan per folder status, `k2 init` | diubah | `.agent-tickets/`, `agt init`; tanpa `cancel` |
| Status `cancel` | ditanya | Belum diputuskan pemilik |
| Id tiket | diadopsi | `yymmddHHMMSS`, lalu `-2` |
| Bagian tiket | diubah | Assumptions/Decisions ke code labels, Follow-ups gugur (§44) |
| Frontmatter priority, lane, solo, touches | gugur | Lane gugur (§76); area bukan konsep (§62) |
| `k2 new` | diubah | `agt new` oleh analyst (§62) |
| `k2 quick` | gugur | Semua tiket ditulis analyst; diganti light ticket |
| `k2 set`, `rename`, `move` | diubah | `agt set`, `agt write`, `agt move` (backlog↔todo) |
| `show`, `ls`, `status`, `history` | diadopsi | `agt show/ls/status/history` |
| `settings.yml` | diubah | `settings.json` dengan setting baru (§64, §66, §78, §92) |
| `k2 commit-board` | diadopsi | `agt commit-board` sekali per batch; init dan land meng-commit sendiri |
| Planner, queue, goal, pause, together, `k2 go` | gugur | §57, §75 |
| `k2 ready` | diganti | Tanda `ready` saat seal (§62) |
| Survei dan `flag --order` | diubah | `agt stop --prerequisite` di DoD stage (§54) |
| `flag --conflict` | gugur | §54 |
| `k2 ask --blocking` | diubah | `agt ask` di DoD stage, `--gap` di work stage (§62, §67) |
| How to reproduce | diubah | Wajib untuk bug (§77) |
| Out of scope opsional | diubah | Wajib, tembok (§45, §67) |
| Seal saat start | diubah | Seal saat DoD disepakati, mencakup seluruh contract (§80, §81) |
| `k2 amend --why` | diubah | `agt amend --words`; tiket done kembali ke todo |
| 3 lane, `strict_paths` | diganti | Light ticket + sensitive_paths + red-proof (§76, §78) |
| Lane naik otomatis | diadopsi | RAISED saat land |
| `k2 start` | diadopsi | `agt start`, branch `agt/<id>` |
| `max_parallel` | diadopsi | Tanpa queue.yml |
| `k2 submit` | diubah | Tanpa merge main saat submit |
| `k2 verdict --fail` | diubah | `agt verdict --grounds` merujuk DoD (§49) |
| Reviewer "break the code" | diubah | Sabotage check hanya bila tes satu-satunya bukti atau sensitif (§74, §78) |
| Tes yang lulus tidak diulang reviewer (`00ca835`) | diadopsi | COUNTED-RUN (§74) |
| `k2 retry`, `k2 accept` | diubah | `agt owner retry-same|retry-new|accept` (§65) |
| `k2 land` | diadopsi | Bentrok kembali ke worker yang sama (§72) |
| Auto-integration, integration reviewer | gugur | §72 |
| `assume --business` dilaporkan saat land | diubah | Baris ASSUMPTION dari code labels (§51) |
| `assume`, `overturn`, `decide` | diganti | Code labels (§44) |
| `check`, `uncheck`, `void` | diganti | Centang bukan bukti; void lewat amend |
| Item `(owner)` di Done when | gugur | §79 |
| `followup` | gugur | Reviewer tidak membuat tiket (§44–§49) |
| `k2 inbox` | diganti | `agt questions` bernomor (§86) |
| STUCK berbasis waktu | diganti | STUCK berbasis kegagalan berulang (AGT-44) |
| `k2 release` | diubah | Hanya `agt release <id> worker --stopped "<alasan>"` untuk tiket in_progress: alasannya dicatat di log dan Questions, tiket menunggu owner tanpa memakai tempat (LIFE-T26). Tanpa `--stopped` tidak diadopsi: `agt agent` sudah menggantikannya (§111) |
| `k2 test --last` | belum | |
| `k2 doctor --fix` | diubah | `agt doctor [--fix]`: worktree liar, branch `agt/<id>` yang tiketnya done dan sudah di-merge atau tidak ada, lock basi; `--fix` hanya menghapus yang bersih. Pemeriksaan queue, state, dan tiket yang tak terbaca tidak dibawa (konsepnya tidak ada) |
| `k2 brief` per lane/mode, `roles/*.md` | diadopsi | `agt brief` memilih blok `roles/<role>.md` dari keadaan tiket di board (worker: stage dod/work/debt dan mode-nya; reviewer: stage REVIEW dari `agt next`; analyst: `--job`); `agents/*.md` tinggal tipis (§108) |
| Test command, `--tests`, full-test | diubah | Specific/fast/full (§64) |
| Rerun hanya yang gagal (`daa5963`) | diubah | `agt test --failed` (§85) |
| Tes gagal disebut namanya | diadopsi | |
| Batas waktu tes | diadopsi | 15 menit |
| Dua kali timeout menghentikan tiket | diadopsi | Setiap timeout `agt test`/`agt submit`/land dicatat di tiket; yang kedua sejak keputusan owner terakhir menghentikan tiket: menunggu owner tanpa memakai tempat, `agt owner retry-same\|retry-new` atau amend, lalu hitungan mulai lagi. Full test tidak dihitung (TEST-15, §111) |
| Tes paralel, K2_SLOT, giliran tes | belum | OPEN-5 |
| Full test tiap 5 tiket atas izin | diganti | Otomatis saat milestone tercapai (§89, §91) |
| Live test events, `testing/test.ts` | belum | OPEN-6 |
| `log/<id>.jsonl`, `k2 history` | diadopsi | + board log |
| `k2 learn`, audit lessons | diubah | `agt lessons`, batas jumlah, dirapikan analyst (§92) |
| Worker report 6 baris | diubah | Satu baris + ≤3 catatan (§83) |
| `k2 handoff`, Review oleh alat | diadopsi | |
| `k2 manual` | diubah | Manual checks ditinjau di milestone gate (§79) |
| SKILL foreman, `k2 next` | diubah | SKILL agent-tickets, `agt next` |
| Cara bertanya ke pemilik | diadopsi | + reminder dan nomor (§86) |
| `language` | diadopsi | §84 |
| `roles.mjs` (hak perintah) | diadopsi | |
| `k2-guard` (role prefix tanpa allow) | diubah | Awalan di setiap Bash agent seperti kerjaan2; `agt guard` juga memeriksa tulisan file |
| `ancestorRole` (peran dari proses induk) | diadopsi | |
| Hang guard (`sleep`, `tail -f`, `watch`) | diadopsi | `core/hang.mjs` dari kerjaan2; `agt guard` menolaknya untuk worker, reviewer, dan analyst di repo mana pun, sebelum pemeriksaan papan; satu baris di `roles/worker.md` dan `roles/reviewer.md` |
| Hook `agent-sent` | diadopsi | `agt agent --hook` |
| Hook SessionStart | diubah | `agt session-start`: baris `agt next` yang hidup (tanpa START dan OWNER), jumlah `agt questions`, ajakan `agt status`; tanpa viewer (ditunda) |
| Hook SubagentStop | diubah | `agt subagent-stop`, hanya worker: worker yang berhenti padahal papan belum bergerak sejak ia diutus ditahan sekali (`stop_hook_active` lalu dilepas). Tanpa tanda `ended` di papan dan tanpa pengecualian run latar (agent-tickets tidak punya run latar); planner tidak ada |
| Model per peran, owner settings | belum | OPEN-8 |
| Anggaran kata teks agent dijaga tes | belum | |
| `/kerjaan2:backlog` | belum | |
| Viewer | belum | OPEN-7 |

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
limit terukur; tiga pilihan owner setelah dua penolakan; ambang fast tests;
`agt questions` bernomor; reminder.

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
| Guard tidak memberi awalan bila cwd Bash di luar repo berpapan | baru | kerjaan2 tetap memberi awalan tanpa papan; reviewer langkah §108 |
| Proses cucu yang dilepas (`(...&) &`) lolos dari `ancestorRole` | sama dengan kerjaan2 | |
| Error atau timeout guard membiarkan panggilan lewat | sama dengan kerjaan2 | Tidak ditemukan pemicunya |
| `agt agent --hook` tidak mengecek siapa yang mengutus | baru | Hanya relevan untuk subagent yang punya tool Agent |
| Membaca baris perintah tidak pernah lengkap (`$VAR`, glob, `node -e`, `python -c`) | baru | Yang lolos jatuh ke alur izin pengguna |
| Bergantung pada Claude Code menerapkan `updatedInput` tanpa keputusan izin | sama dengan kerjaan2 | Cek sekali di sesi sungguhan |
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
