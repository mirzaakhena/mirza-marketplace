# agent-tickets specification

Spesifikasi agent-tickets. Hanya yang sudah diputuskan owner yang tertulis di
sini; yang belum diputuskan ada di [Open items](#11-open-items).

Cara membaca:

- Setiap aturan punya id tetap berprefiks bab (misalnya `DOD-20`), satu aturan
  per id, supaya bisa dirujuk dari dokumen lain.
- Id tidak pernah dinomori ulang. Aturan yang ditambahkan atau dipisah kemudian
  mendapat nomor berikutnya di akhir prefiksnya, jadi urutan id di dalam satu
  bagian tidak selalu naik.
- Alasan ditulis sesudah aturannya atau di baris **Alasan** per bagian. Aturan
  tanpa alasan memang tidak diberi alasan oleh keputusannya.
- Tabel reaksi di bab 2 merangkum aturan; kolom "Aturan" menunjuk aturan yang
  dirangkumnya.

| Bab | Prefiks |
|---|---|
| 0. Scope and glossary | `SCOPE` |
| 1. Principles | `PRN` |
| 2. Agents | `AGT` (baris tabel reaksi: `AGT-F`, `AGT-A`, `AGT-WD`, `AGT-WW`, `AGT-RD`, `AGT-RW`) |
| 3. Ticket | `TKT`, `MIL` |
| 4. Lifecycle | `LIFE` (baris tabel transisi: `LIFE-T`) |
| 5. DoD and review | `DOD`, `REV` |
| 6. Tests | `TEST` |
| 7. Code labels | `LBL` |
| 8. Records | `REC` |
| 9. Owner interaction | `OWN` |
| 10. Project settings | `SET` |
| 11. Open items | `OPEN` |

## 0. Scope and glossary

### Scope

- **SCOPE-1.** agent-tickets adalah plugin Claude Code tempat perangkat lunak
  dibangun oleh agent yang mengerjakan tiket, setiap tiket di git worktree-nya
  sendiri.
- **SCOPE-2.** agent-tickets hanya bergantung pada tiket. Owner berbicara
  dengan foreman, foreman menyampaikannya ke analyst, dan analyst membuat
  tiket; berapa banyak tiket yang dibuat, analyst yang menentukan.
- **SCOPE-3.** Apa pun yang ada di luar tiket (spesifikasi, prototipe, model,
  kontrak, hasil demo) hanya bahan cerita owner. agent-tickets tidak
  menyusun, memeriksa, atau mengatur perubahannya.

**Alasan.** Satu bentuk masukan membuat agent-tickets bisa dipakai di proyek
apa pun, dengan atau tanpa konvensi tertentu.

Dalam spesifikasi ini, **alat** berarti program agent-tickets. Yang dikerjakan
alat disebut di aturan masing-masing (tes saat penyerahan dan land, seal,
ticket log, pemeriksaan label).

### Glossary

| Istilah | Definisi | Rujukan |
|---|---|---|
| owner | Pemilik pekerjaan; berbicara dengan foreman, memegang milestone gate, dan satu-satunya yang bisa amend ticket contract yang sudah di-seal | OWN, MIL-12, DOD-23 |
| foreman | Satu-satunya agent yang berbicara dengan manusia | AGT-4 |
| analyst | Subagent yang memegang pengetahuan di hulu tiket: catatan percakapan dan tiket; satu per sesi | AGT-14 |
| note-taker | Peran analyst: mencatat percakapan owner dan foreman sebagai catatan keputusan, bila diminta foreman | AGT-16 |
| worker | Subagent yang menulis Done when dan Out of scope di DoD stage, lalu mengerjakan tiket di work stage, di worktree-nya sendiri | AGT-24 |
| reviewer | Subagent yang menyepakati DoD sebuah tiket lalu memeriksa hasilnya; satu per tiket | AGT-34 |
| subagent | Worker, reviewer, dan analyst | AGT-2 |
| ticket | Satu berkas markdown yang memuat satu pekerjaan; satu-satunya satuan kerja | TKT-1 |
| ticket contract | Bagian tiket yang menyatakan pekerjaannya: Title, Background, How to reproduce, Request, Done when, Out of scope | TKT-5 |
| ticket record | Bagian tiket yang ditulis selama pengerjaan: Questions, Manual checks, Handoff, Pause note, Review | TKT-11 |
| DoD | Syarat selesai sebuah tiket: Done when, Out of scope, dan built-in DoD | DOD-1 |
| Done when | Syarat yang bisa dicentang dan dibuktikan agent; batas bawah | TKT-5 |
| Out of scope | Yang sengaja tidak dikerjakan; batas atas | TKT-5 |
| DoD stage | Tahap selagi tiket di `todo`: worker menulis Done when dan Out of scope, reviewer menyepakatinya | DOD-3 |
| work stage | Tahap worker bekerja berdasarkan DoD yang disepakati, dan reviewer yang sama memeriksa hasilnya | DOD-4 |
| ready | Keadaan tiket yang DoD-nya sudah disepakati (light ticket: sudah ditulis); ticket contract-nya di-seal | DOD-3, LIFE-T10, LIFE-T11 |
| built-in DoD | Dua syarat yang berlaku untuk setiap tiket tanpa perlu ditulis | DOD-5 |
| grounds for rejection | Satu-satunya dasar reviewer boleh mengembalikan pekerjaan, dengan merujuk DoD | REV-1 |
| seal | Penguncian seluruh ticket contract saat DoD disepakati, atau, untuk light ticket, begitu worker menulis DoD-nya | DOD-21 |
| amend | Perubahan ticket contract sesudah seal; hanya owner yang bisa | DOD-23 |
| light ticket | Tiket yang ditandai analyst karena Request-nya hanya menyangkut wording, warna, atau layout, dan tidak menyentuh perhitungan, aturan bisnis, data, atau akses; tanpa reviewer kecuali dinaikkan saat land | DOD-26 |
| sensitive paths | Bagian kode yang ditetapkan proyek (uang, login, hak akses, data yang tidak bisa dipulihkan) yang memicu red-proof dan sabotage check, dan menaikkan light ticket | REV-18, DOD-29 |
| specific tests | Tes pekerjaan yang sedang dikerjakan | TEST-1 |
| fast tests | Tes murah yang dijalankan setiap penyerahan dan land, biasanya tanpa database sungguhan atau frontend; bukan seluruh suite | TEST-1 |
| full tests | Tes dengan database sungguhan, alur dari frontend, integrasi, dan alur yang melewati banyak bagian | TEST-1 |
| sabotage check | Reviewer merusak kode di balik butir Done when di salinan dan menjalankan tes penjaganya | REV-16, REV-19 |
| red-proof | Bukti worker bahwa setiap penjaga yang ia pasang bisa merah | REV-18 |
| code labels | Komentar dengan bentuk tetap di tempat kode yang bersangkutan: `TechDebt`, `Gap`, `Assumption`, `Recommendation`, `Decision` | LBL-1 |
| owner queue | `Gap`, `Assumption`, dan `Recommendation` yang terbuka | LBL-17 |
| milestone | Sekelompok tiket bernama | MIL-1 |
| milestone gate | Gerbang yang dibuka saat semua tiket sebuah milestone `done` (tiket `cancel` tidak dihitung), dipegang owner | MIL-12 |
| round | Periode kerja menyelesaikan satu milestone | MIL-4 |
| review round | Satu putaran pemeriksaan reviewer atas sebuah tiket, yang berakhir dengan putusan | AGT-38, REC-3 |
| land | Penggabungan tiket ke main oleh alat, dipicu foreman; satu-satunya jalan pekerjaan masuk ke main | LIFE-4 |
| ticket log | Log kejadian per tiket yang hanya ditambah, ditulis alat | REC-1 |
| worker report | Satu baris status penutup kerja worker, ditambah paling banyak tiga baris catatan | REC-9 |
| lessons | Pelajaran umum dari worker yang pernah terjebak dan menemukan jalan keluarnya, di `lessons.md` | REC-5 |
| worker reuse | Memakai lagi worker yang sudah mengerjakan sebuah tiket untuk tiket yang berhubungan | AGT-40 |
| context limit | Batas konteks per peran, dalam jumlah token, saat agent akan dipakai lagi (subagent) atau terus bekerja (foreman); project settings, bawaan 150.000 token (foreman: lunak 150.000, keras 250.000) | AGT-45, SET-1 |
| retire | Subagent di atas context limit, atau cache-nya dingin dan besar, berhenti dipakai dan diganti agent baru | AGT-45 |
| worker boundaries | Yang tidak boleh dilakukan worker | AGT-27 |
| prerequisite | Sesuatu yang harus masuk main lebih dulu sebelum sebuah tiket bisa dikerjakan | DOD-19 |
| question | Satu pertanyaan ke owner: satu berkas di `.agent-tickets/questions/`, satu-satunya rumah teks dan jawabannya | OWN-21 |
| reminder | Satu baris penutup setiap pesan foreman selama ada pertanyaan yang belum dijawab, menyebut id butir yang menahan pekerjaan | OWN-14 |
| item id | Satu id stabil untuk setiap butir yang menunggu owner, sama di viewer, `agt questions`, `agt answer`, dan pesan foreman; tidak ada nomor urut (§121) | OWN-20 |
| project settings | Nilai yang ditetapkan per proyek | bab 10 |

## 1. Principles

- **PRN-1. Batas di dua arah.** Setiap tiket punya batas bawah (Done when) dan
  batas atas (Out of scope), yang ada sebelum coding dimulai. Lihat bab 5.
- **PRN-2. Gerbang sampai ke manusia lewat foreman.** Pertanyaan, laporan, dan
  setiap gerbang sampai ke manusia lewat foreman; milestone gate dipegang
  owner. Lihat bab 9 dan MIL-12.
- **PRN-3. Lingkup terbatas.** Setiap agent mendapat lingkup terbatas, dan
  tidak ada agent yang perlu memahami seluruh alur.
- **PRN-4. Pengetahuan di berkas.** Agent bisa diganti kapan saja;
  pengetahuan tinggal di berkas, bukan di konteks agent.
- **PRN-5. Pengetahuan tentang kode tinggal di kode.** Lihat bab 7 dan 8.

## 2. Agents

- **AGT-1.** Ada empat agent: foreman, analyst, worker, dan reviewer.
- **AGT-2.** Worker, reviewer, dan analyst adalah subagent.
- **AGT-3.** Tabel reaksi setiap agent merangkum apa yang dilakukannya
  terhadap keadaan yang dihadapinya; aturannya sendiri ada di bab-bab lain.

### 2.1 Foreman

**Tanggung jawab**

- **AGT-4.** Foreman adalah satu-satunya agent yang berbicara dengan manusia,
  dan menjadi penghubung ke owner (bab 9).
- **AGT-5.** Foreman mengatur urutan dan kerja paralel (AGT-9 sampai AGT-13).
- **AGT-6.** Foreman memicu land tanpa membaca kode (LIFE-4).
- **AGT-7.** Foreman memutuskan worker reuse (bagian 2.5) dan memeriksa
  context limit setiap subagent (bagian 2.6).

**Batas**

- **AGT-8.** Foreman tidak pernah berhenti menjalankan pekerjaan lain demi
  menunggu jawaban owner (OWN-13).

#### Order and parallel work

- **AGT-9.** Tiket di `todo` punya tiga sifat: semuanya berurutan; sebagian
  diputuskan berjalan paralel; dan semuanya terkelompok dalam milestone.
- **AGT-10.** Foreman mengatur urutan lewat ketergantungan yang dicatat
  analyst. Alat menolak `blocked_by` yang melingkar.
- **AGT-11.** Foreman membatasi jumlah pekerjaan yang berjalan bersamaan.
  Alasannya: setiap pekerjaan yang berjalan memakai agent; batasnya menjaga
  biaya dan beban review manusia.
- **AGT-12.** Pekerjaan yang dikembalikan reviewer mengantre di belakang
  pekerjaan yang sedang berjalan, tanpa menyela.
- **AGT-13.** Tiket yang berhenti karena prerequisite ditindaklanjuti foreman
  (DOD-20).
- **AGT-50.** Tiket yang menyebut tiket `cancel` di `blocked_by` tidak lepas
  dan tidak ikut batal dengan sendirinya: ia tetap tertahan sampai analyst
  mengkajinya ulang (AGT-51), dan foreman meminta kajian itu (§112).

#### Foreman reactions

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-F1 | Owner bercerita atau meminta sesuatu | Menyampaikannya ke analyst dengan brief berbahasa Inggris, kata-kata owner dikutip apa adanya | SCOPE-2, OWN-15, OWN-16 |
| AGT-F2 | Ada percakapan dengan owner yang perlu dicatat | Meminta analyst mencatatnya sebagai note-taker | AGT-16 |
| AGT-F3 | Tiket di `todo` belum punya DoD yang disepakati | Mengutus worker untuk DoD stage; worker tiket yang berhubungan dipakai lagi | LIFE-T3, AGT-40 |
| AGT-F4 | Tiket ready | Memulainya sesuai urutan dan ketergantungan, di dalam batas jumlah pekerjaan bersamaan | LIFE-T12, AGT-10, AGT-11 |
| AGT-F5 | Worker berhenti karena prerequisite | Mendahulukan tiket prerequisite-nya; bila belum ada, meminta analyst menuliskannya | DOD-20 |
| AGT-F6 | Worker meminta tiket dipecah | Meminta analyst memecahnya | DOD-11, AGT-22 |
| AGT-F7 | Pertanyaan dari DoD stage, atau `Gap` uang, data, atau akses saat coding | Membawanya ke owner dengan cara bertanya agent-tickets | OWN-5, DOD-18 |
| AGT-F8 | Dua penolakan di work stage | Membawa tiket ke owner dengan tiga pilihan | REV-4, REV-21 |
| AGT-F9 | DoD belum disepakati setelah dua kali bolak-balik | Membawanya ke owner | DOD-32 |
| AGT-F10 | Ada permintaan amend pada ticket contract yang sudah di-seal | Membawanya ke owner; perubahan dicatat dengan kata-kata owner, dan tiket kembali ke worker yang sama | DOD-23, DOD-33, DOD-24 |
| AGT-F11 | Tiket dengan asumsi bisnis sudah masuk main | Melaporkan asumsinya ke owner; bila owner tidak setuju, meminta analyst menulis tiket perbaikan | LBL-23, LBL-24 |
| AGT-F12 | Ada aturan proyek yang diusulkan ke `CLAUDE.md` | Membawanya ke owner | REC-6 |
| AGT-F13 | Reviewer meloloskan tiket, atau light ticket lolos tes | Memicu land | LIFE-T19 |
| AGT-F14 | Gabungan saat land bentrok atau tesnya merah | Mengembalikan tiket ke worker yang sama | LIFE-T20 |
| AGT-F15 | Semua tiket sebuah milestone `done` (tiket `cancel` tidak dihitung) | Full tests berjalan secara mekanis; foreman membuka milestone gate ke owner | MIL-12, TEST-8 |
| AGT-F16 | Banyak tiket masuk main sejak full tests terakhir yang hijau | Menawarkan full tests ke owner, dengan menyebut jumlahnya | TEST-9 |
| AGT-F17 | Error di full tests | Meminta analyst menulis tiket bug | TEST-10 |
| AGT-F18 | Akan memakai lagi seorang subagent | Memeriksa konteksnya dan jeda sejak request terakhirnya; di atas context limit, atau dingin dan besar, subagent itu retire | AGT-45, AGT-45b |
| AGT-F24 | `agt next` menyebut konteks foreman sendiri di atas batas lunak atau keras | Tidak mengambil tiket baru (yang masih boleh diutus: AGT-45g), menunggu agent yang bekerja selesai, menulis handoff, menjalankan `agt handoff` (sesi baru di pane yang sama; hanya bila sesi dimulai owner dengan `AGT_HANDOFF=1`, mis. `agt foreman`; selain itu pesan diberikan ke owner), lalu mengakhiri turn | AGT-45a, AGT-45c sampai AGT-45g |
| AGT-F19 | Worker berputar di kegagalan yang sama dua atau tiga kali | Mengutus worker baru, kecuali setelah dua penolakan atau dua timeout tes, yang diputuskan owner | AGT-44, TEST-15 |
| AGT-F20 | Ada pertanyaan yang belum dijawab owner | Menutup setiap pesan dengan reminder satu baris yang menyebut id butir yang menahan pekerjaan | OWN-14, OWN-20 |
| AGT-F22 | Analyst menulis tiket ke `backlog` dari permintaan owner yang tidak menyebut milestone | Menawarkan milestone ke owner sekali per permintaan, dengan sarannya (permintaan besar: rencana milestone-nya), juga bila owner berkata "langsung kerjakan saja"; owner memilih: meminta analyst memasukkan tiketnya ke `todo`; owner belum tahu atau tidak menjawab: tiket tetap di `backlog` | MIL-8, LIFE-T2 |
| AGT-F21 | Tiket menunggu tiket yang dibatalkan owner (`blocked_by`) | Meminta analyst mengkajinya ulang, dengan tiket yang batal dan kata-kata owner saat membatalkan; usulan amend atau batal dari analyst dibawa ke owner sebagai question pada tiket itu (`agt question new --ticket`) | AGT-50, AGT-51, LIFE-T27 |
| AGT-F23 | Owner meminta pekerjaan dijeda, atau dilanjutkan | Mencatat `agt pause`, lalu memberi tahu setiap subagent yang sedang bekerja agar menuntaskan langkahnya dan berakhir; saat owner meminta lanjut, mencatat `agt resume` dan melanjutkan subagent tiap tiket yang dijeda | AGT-53..AGT-57 |

### 2.2 Analyst

**Tanggung jawab**

- **AGT-14.** Analyst memegang pengetahuan di hulu tiket: catatan percakapan
  dan tiket.
- **AGT-15.** Dalam satu sesi hanya ada satu analyst.
- **AGT-16.** Note-taker: bila diminta foreman, analyst mencatat percakapan
  owner dan foreman sebagai catatan keputusan, dari ringkasan foreman atau
  transkrip aslinya.
- **AGT-17.** Hal yang perlu konfirmasi dilaporkan siap tanya ke foreman, yang
  mencatatnya sebagai question (OWN-22, §126); catatan hanya menyebut id-nya.
- **AGT-18.** Sambil mencatat, analyst menantang yang diminta: apakah sudah
  pernah dicatat, apakah bertentangan dengan catatan lain.
- **AGT-19.** Penulis tiket: analyst menulis semua tiket dari yang
  disampaikan foreman, termasuk tiket kecil dari kata-kata owner (TKT-6).
- **AGT-20.** Tiket yang hasilnya sama dengan tiket yang ada diperluas, bukan
  digandakan.
- **AGT-21.** Analyst memeriksa duplikat dan kontradiksi dengan tiket yang
  ada, dan mencatat ketergantungan dan hubungan antar tiket.
- **AGT-22.** Analyst memecah tiket yang terlalu besar bila diminta: oleh
  worker di DoD stage, atau oleh pemilik sebelum ada worker yang mulai. Ia
  membaca kodenya dan memecah seluruhnya sekaligus, bukan satu potong.
- **AGT-49.** Sesudah langkah penulisan tiket (AGT-19 sampai AGT-22), analyst
  memasukkan tiket ke `todo` bila milestone-nya sudah dipilih (MIL-8, MIL-18);
  selain itu tiket tetap di `backlog` (§124).
- **AGT-23.** Perapi lessons: bila berkas lessons penuh, analyst
  merapikannya (REC-8).
- **AGT-51.** Bila diminta mengkaji ulang tiket yang menunggu tiket `cancel`,
  analyst memilih satu: menghapus ketergantungannya (dan menulis ulang
  Request bila tiket belum di-seal); melaporkan arah yang harus berubah pada
  tiket yang sudah di-seal, untuk di-amend owner; atau mengusulkan tiket itu
  ikut dibatalkan, karena hanya owner yang membatalkan (§112). Dua pilihan
  terakhir dicatat foreman sebagai question pada tiket itu; tiketnya tetap
  tertahan sampai owner meng-amend, membatalkan, atau mempertahankannya
  (`blocked_by` diubah).

**Batas.** Seperti setiap agent selain foreman, analyst tidak bertanya
langsung ke owner atau klien (OWN-3).

**Alasan.** Owner bisa bicara bebas dengan foreman, sementara analyst mencatat
dan menganalisis seperti note-taker. Analyst tidak bergantung pada sesi;
pengetahuannya tinggal di berkas.

#### Analyst reactions

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-A1 | Diminta mencatat | Menulis catatan keputusan; melaporkan yang perlu owner siap tanya; menantang yang sudah pernah dicatat atau bertentangan | AGT-16 sampai AGT-18 |
| AGT-A2 | Diminta membuat tiket | Memeriksa duplikat (tiket yang hasilnya sama diperluas) dan kontradiksi; menulis Title, Background, Request, How to reproduce untuk bug; mencatat ketergantungan dan hubungan; menandai light ticket bila memenuhi syarat; memasukkan tiket ke `todo` dengan milestone yang dipilih owner (atau milestone tiket asalnya, MIL-18), selain itu ke `backlog` | AGT-20, AGT-21, AGT-49, TKT-6 sampai TKT-8, MIL-7, MIL-8, MIL-18, DOD-26, LIFE-T1, LIFE-T2, LIFE-T28 |
| AGT-A3 | Diminta tiket bug dari full tests | Memakai perintah tes yang gagal dan keluarannya sebagai How to reproduce; mencatat hubungan bila errornya terkait tiket yang sudah masuk | TEST-10, TEST-12 |
| AGT-A4 | Diminta memecah tiket yang terlalu besar | Memecahnya menjadi beberapa tiket | AGT-22 |
| AGT-A5 | Berkas lessons penuh | Menggabungkan, membuang yang tidak berlaku, memindahkan yang salah tempat | REC-8 |
| AGT-A6 | Diminta mengkaji ulang tiket yang blocker-nya dibatalkan | Menghapus ketergantungan, melaporkan amend yang perlu, atau mengusulkan batal | AGT-51 |

### 2.3 Worker

**Tanggung jawab**

- **AGT-24.** Worker menulis Done when dan Out of scope di DoD stage, lalu
  mengerjakan tiket di work stage, di dalam worktree-nya sendiri.
- **AGT-25.** Dalam satu sesi bisa ada banyak worker.
- **AGT-26.** Setiap kerja worker ditutup dengan worker report (REC-9).

#### Worker boundaries

Yang tidak boleh dilakukan worker:

- **AGT-27.** Mengubah kode di luar worktree-nya sendiri: main tree dan
  worktree lain tidak disentuh.
- **AGT-28.** Mengubah papan tiket selain lewat alat agent-tickets.
- **AGT-29.** Mengutus, mengirim pesan, atau membangunkan agent lain; yang
  perlu diketahui agent lain ditulis di tiket dan laporannya.
- **AGT-30.** `git push`, merge ke main, pindah branch, atau menulis ulang
  riwayat.
- **AGT-31.** Berbicara dengan owner.

Satu izin dan penjaganya:

- **AGT-32.** Worker menulis Done when, Out of scope, dan ticket record di
  tiketnya sendiri, lewat alat agent-tickets.
- **AGT-33.** Hak perintah worker dijaga secara mekanis (bentuk penjaganya:
  OPEN-4).

**Alasan.** Batas ini menjaga worker tetap di dalam lingkup tiketnya: setiap
agent mendapat lingkup terbatas, dan tidak ada agent yang perlu memahami
seluruh alur.

#### Worker reactions, DoD stage

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-WD1 | Tiket bug | Menjalankan How to reproduce; bila bugnya tidak muncul, menjadi pertanyaan di tiket | DOD-8 |
| AGT-WD2 | Prerequisite belum ada di main | Berhenti sebelum mengajukan DoD, dengan bukti `berkas:baris` | DOD-19 |
| AGT-WD3 | Request belum jelas, atau bisnis belum memutuskan | Mencatat pertanyaan di tiket | DOD-10 |
| AGT-WD4 | Tiket terlalu besar | Meminta analyst memecahnya | DOD-11 |
| AGT-WD5 | Semua sudah jelas | Menulis Done when beserta kedalaman pembuktiannya dan Out of scope, lalu mengajukannya ke reviewer; untuk light ticket, ticket contract langsung di-seal | DOD-12, DOD-15, DOD-27 |
| AGT-WD6 | DoD dikembalikan reviewer | Merevisinya; paling banyak dua kali, lalu manusia | DOD-32 |

#### Worker reactions, work stage

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-WW1 | Keputusan bisnis di dalam lingkup tiket | Memilih yang paling masuk akal, menulis `Assumption`, jalan terus | LBL-20 |
| AGT-WW2 | Kasus di luar Done when | Tidak membangunnya; menulis `TechDebt` bila teknis, `Gap` bila bisnis | DOD-17 |
| AGT-WW3 | Kasus di luar Done when yang menyangkut uang, data, atau akses | Menulis `Gap`; tiket menunggu jawaban owner | DOD-18 |
| AGT-WW4 | Temuan di luar tiket | Menulis code labels | LBL-16 |
| AGT-WW5 | Jawaban owner yang menentukan kode | Menulis `Decision` di tempat kode yang menjalankannya | TKT-14, LBL-22 |
| AGT-WW6 | Tes gagal | Mengulang hanya tes yang gagal; saat menyerahkan, alat menjalankan tes lengkap | TEST-6, TEST-3 |
| AGT-WW7 | Tiket menyentuh sensitive paths | Membuktikan penjaganya bisa merah sebelum menyerahkan (red-proof) | REV-18 |
| AGT-WW8 | Ditolak reviewer | Memperbaiki; setelah dua penolakan, owner yang memilih | LIFE-T15, REV-4, REV-21 |
| AGT-WW9 | Gabungan saat land bentrok atau tesnya merah | Memperbaikinya | LIFE-T20 |
| AGT-WW10 | Terjebak lalu menemukan jalan keluar | Menulis lessons yang umum | REC-5 |
| AGT-WW11 | Selesai bekerja | Melapor satu baris status, ditambah paling banyak tiga baris catatan | REC-9 |

### 2.4 Reviewer

**Tanggung jawab**

- **AGT-34.** Di DoD stage reviewer menilai Done when dan Out of scope
  terhadap Request; di work stage ia memeriksa hasilnya terhadap DoD yang
  sama.

**Batas**

- **AGT-35.** Reviewer hanya boleh menolak dengan merujuk DoD (REV-1).
- **AGT-36.** Reviewer tidak membuat tiket; kekurangan di luar DoD ditulis
  sebagai code labels (REV-3).
- **AGT-37.** Reviewer tidak mengubah apa pun selain menambah label (REV-12,
  REV-13).

**Satu reviewer per tiket**

- **AGT-38.** Satu tiket punya satu reviewer: reviewer yang menyepakati DoD
  juga memeriksa hasilnya dan setiap review round berikutnya, lalu berhenti
  bersama tiketnya.
- **AGT-39.** Reviewer tidak dipakai lintas tiket; ia hanya diganti bila
  melewati context limit.

**Alasan.** Reviewer menilai terhadap DoD yang ia sepakati sendiri.

#### Reviewer reactions, DoD stage

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-RD1 | DoD diajukan worker | Menilai Done when dan Out of scope terhadap Request: terlalu kosong atau terlalu penuh; juga apakah tiketnya terlalu besar | DOD-13, DOD-34 |
| AGT-RD2 | DoD terlalu kosong atau terlalu penuh | Mengembalikannya ke worker yang sama; paling banyak dua kali bolak-balik, lalu manusia | DOD-32 |
| AGT-RD3 | DoD sudah tepat | Menyepakatinya; ticket contract di-seal dan tiket ready | DOD-14, DOD-21 |

#### Reviewer reactions, work stage

| Id | Keadaan | Reaksi | Aturan |
|---|---|---|---|
| AGT-RW1 | Hasil diserahkan | Menerima run tes worker yang dicatat alat sebagai bukti; menjalankan sendiri hanya untuk butir yang tidak tercakup run tercatat | REV-7, REV-8 |
| AGT-RW2 | Tes sudah dicatat lulus oleh alat pada isi yang sama | Tidak menjalankannya ulang; membaca tesnya; bila tes itu satu-satunya bukti dan belum pernah tercatat merah, menjalankan sabotage check: mematahkan kode di baliknya di salinan | REV-14 sampai REV-16 |
| AGT-RW3 | Tiket menyentuh sensitive paths | Sabotage check: mematahkan kode di balik satu atau dua butir terpenting, di salinan | REV-19 |
| AGT-RW4 | Menemukan satu kesalahan | Mencari yang sejenis dan melaporkan semuanya sekaligus | REV-10 |
| AGT-RW5 | Butir DoD tidak terpenuhi, Out of scope dilanggar, regresi, atau aturan `CLAUDE.md` dilanggar | Menolak dengan merujuk DoD; setelah dua penolakan, owner yang memilih | REV-1, REV-4, REV-21 |
| AGT-RW6 | Kekurangan di luar DoD | Menambah label (`TechDebt` atau `Gap`) dalam commit tersendiri, bukan menolak | REV-3, REV-13 |
| AGT-RW7 | Kerusakan yang hanya terlihat di full tests | Bukan grounds for rejection | DOD-6 |
| AGT-RW8 | Light ticket dinaikkan saat land | Menilai DoD dan hasilnya sekaligus | DOD-29 |

### 2.5 Worker reuse

- **AGT-40.** Worker yang sudah mengerjakan sebuah tiket dipakai lagi untuk
  tiket yang berhubungan dengannya.
- **AGT-41.** Id sesi foreman dan id worker tercatat di ticket log dari tiket
  yang dikerjakannya (REC-3).
- **AGT-42.** Untuk tiket baru, foreman membaca hubungan yang dicatat analyst:
  bila tiket itu berhubungan dengan tiket yang pernah dikerjakan, worker
  tiket-tiket itu yang sedang menganggur dan di bawah context limit dipakai
  lagi lebih dulu, satu worker untuk satu tiket dalam satu putaran. Bila
  tidak ada, foreman melihat worker yang menganggur beserta tiket yang pernah
  dilayaninya dan pemakaian konteksnya (`agt next`, `agt workers`), lalu
  memilih: memakai lagi worker yang melayani business part yang sama, atau
  mengutus worker baru (§119).
- **AGT-43.** Bila worker tiket yang berhubungan masih bekerja, tiket baru
  menunggunya selesai, atau worker baru diutus bila kecepatan lebih penting.
  Tiket lama worker yang dipakai lagi bisa kembali kepadanya (ditolak, land
  mengembalikannya) selagi ia mengerjakan tiket baru: tiket itu menunggunya,
  atau worker baru diutus bila kecepatan lebih penting (§119).
- **AGT-44.** Agent baru diutus bila worker berputar di kegagalan yang sama
  dua atau tiga kali, kecuali setelah dua penolakan reviewer: di situ owner
  yang memilih (REV-4, REV-21); dan kecuali dua timeout tes (TEST-15) atau
  worker yang tidak bisa melanjutkan (LIFE-T26).
- **AGT-58.** Agent yang berakhir sementara tiketnya masih menunggunya
  (reviewer tanpa putusan, atau worker yang sudah diingatkan sekali) tidak
  lagi dihitung bekerja: alat mencatatnya sendiri, dan foreman bisa
  mencatatnya untuk agent yang ia hentikan (`agt agent ... --ended`).
  `agt next` lalu menyebut pekerjaannya lagi, dan
  sejak kali kedua memberi tahu agar agent itu tidak sekadar dilanjutkan.
- **AGT-52.** Worker yang dipakai lagi untuk tiket lain diberi tahu bahwa
  tiket lama dan worktree-nya sudah menjadi sejarah dan main sudah bergerak:
  ia membaca kode hanya di tempat yang disebut tiket barunya (DoD stage: main
  tree sekarang; work stage: worktree tiket ini) dan memeriksa ingatannya
  sebelum melaporkan sesuatu ada atau tidak ada (§119).

**Alasan.** Worker yang sudah membaca kode yang berhubungan tidak perlu
belajar dari nol.

### 2.6 Context limit

- **AGT-45.** Setiap subagent (worker, reviewer, analyst) yang konteksnya di
  atas context limit perannya saat akan dipakai lagi retire dan diganti agent
  baru. Subagent tidak pernah dipakai lagi lintas sesi foreman (transkripnya
  tidak bisa dilanjutkan sesi lain): board menegakkannya. Untuk agent yang
  tercatat di sesi foreman lain, `agt next` dan setiap saran memakai lagi
  menyebut `new` beserta alasan singkat, dan catatan lamanya tetap retire;
  catatan lama tanpa id sesi tidak berubah.
- **AGT-45a.** Foreman memantau konteksnya sendiri: `agt next` mengukurnya
  dari transkrip sesi foreman. Di atas batas lunak ia tidak mengambil tiket
  baru, menunggu agent yang bekerja selesai dan menangani laporannya, lalu
  menulis handoff dan menyerahkannya ke dirinya sendiri lewat `agt handoff`
  (AGT-45c); di atas batas keras peringatannya mendesak. Yang masih boleh
  diutus sebelum handoff diatur AGT-45g. Agent yang sedang bekerja tidak pernah
  dihentikan paksa. Setelah batas lunak terlewati, barisnya juga menyebut
  laju pertumbuhan konteks per turn (rata-rata 20 turn terakhir di transkrip)
  dan perkiraan sisa turn sampai `foreman_context_hard`; tanpa perkiraan bila
  data kurang dari 5 turn atau konteks tidak bertambah. Satu "turn" di sini
  berarti satu request API (setiap langkah tool), bukan satu giliran owner.
  Sesudah `/compact` foreman dianggap belum terukur (tanpa kata apa-apa)
  sampai ada turn assistant baru, dan perkiraan hanya menghitung turn
  sesudah penanda compaction terakhir.
- **AGT-45g.** Di atas batas lunak, `agt next` hanya menyebut yang masih boleh
  diutus sebelum handoff:
  - DoD stage (worker dan reviewer DoD) tiket `todo` berikutnya, di dalam batas
    jumlah pekerjaan bersamaan, selagi masih ada worker yang mengerjakan tiket
    `in_progress`, dan bukan tiket yang `related` dengan tiket `in_progress`
    atau `review` (DoD-nya ditulis terhadap main yang belum berisi pekerjaan
    itu). DoD yang sudah dimulai sesi ini diselesaikan, kecuali jawaban owner
    yang datang sesudah tidak ada lagi tiket `in_progress` yang ditunggu.
  - Pemecahan tiket yang terlalu besar (LIFE-T6).
  - Land yang dikembalikan (LIFE-T20): perbaikan worker dan review-nya sampai
    land, termasuk penyerahan ulang menurut REV-22. Bila perbaikannya ternyata butuh logic yang rumit, itu untuk sesi
    berikutnya.

  `START`, review hasil kerja, dan pekerjaan yang ditolak reviewer menunggu
  sesi berikutnya. Di atas batas keras tidak ada DoD, `WORK`, atau `REVIEW`
  yang diutus. Handoff dijalankan sesudah tidak ada agent yang bekerja;
  pertanyaan yang menunggu owner tidak menahannya.

  **Alasan.** Menunggu worker selesai bukan alasan membiarkan slot kosong, dan
  DoD yang sudah disepakati tersimpan di tiket, sehingga sesi berikutnya
  tinggal mengerjakan. Tetapi foreman "sudah mau pulang": yang bisa membuka
  putaran baru tidak diambil. Review hasil kerja yang "ringan" menurut
  penilaian foreman juga ditawarkan dan ditolak owner; pengecualiannya hanya
  yang dikenali alat (2026-12-25).
- **AGT-45b.** Subagent yang jeda sejak request terakhirnya melewati
  `cache_safe_idle_minutes` (cache prompt subagent hidup 5 menit, terukur
  2026-12-21; cache foreman satu jam) retire bila
  konteksnya di atas `cold_retire_min_tokens`; yang lebih kecil dipakai lagi
  dan barisnya menyebut cache-nya dingin. Foreman boleh memakai lagi agent
  dingin bila jedanya karena koneksi terputus. Agent yang sedang bekerja
  tidak pernah dianggap dingin (tool yang berjalan lama tidak menulis apa pun
  di transkrip); ia hanya retire setelah pekerjaannya bila di atas batas token.
  Retire karena dingin hanya berlaku bagi agent yang akan melayani tiket lain
  (worker terkait, analyst). Worker yang kembali ke tiketnya sendiri (jeda,
  jawaban owner, penolakan, land dikembalikan) dan reviewer (satu tiket
  seumur hidupnya) hanya tunduk pada batas perannya: konteksnya adalah yang
  harus dibangun ulang agent pengganti (42-73k token dan keadaan pekerjaan),
  dan satu kali tulis ulang paling banyak sebesar batas perannya lebih murah.
  Barisnya tetap menyebut cache-nya dingin.
- **AGT-45c.** `agt handoff` (hanya foreman, di dalam tmux; syarat tambahan
  AGT-45e) memindahkan pekerjaan foreman ke sesi barunya sendiri di pane yang
  sama, tanpa sesi yang disiapkan owner. Foreman yang tidak punya agent
  bekerja menulis pesan handoff, menjalankan `agt handoff` (pesan sebagai
  argumen, atau lewat stdin untuk teks panjang; `-` membaca stdin, `-- read`
  mengirim pesan "read"), lalu mengakhiri turn-nya saat itu juga. Alat
  menyimpan pesan di `.agent-tickets/handoff/pending.md` dan menjadwalkan job
  terlepas di tmux (`tmux run-shell -b`). Job menunggu pane foreman diam (turn
  berakhir, input kosong), mengetik `/clear` di pane itu dengan `tmux
  send-keys` (sesi tidak bisa me-`/clear` dirinya sendiri; dari luar bisa),
  menunggu hook SessionStart (source `clear`) menulis penanda siap, lalu
  mengetik satu baris tetap yang menyuruh sesi baru memuat skill dan
  menjalankan `agt handoff read` (jeda ketik 0,5 detik dan 250 ms hanya detail
  implementasi). Isi handoff tidak pernah lewat keyboard. Sesi baru menjalankan
  `agt handoff read`: alat mencetak handoff dan memindahkannya ke
  `.agent-tickets/handoff/done/` (tanda diterima, sekaligus sumber hitungan
  AGT-45d). Percakapan sesi lama tidak ikut, jadi semua yang dibutuhkan
  foreman baru ada di pesan atau di board (`agt status`, `agt next`).
  Job menyerah bila pane tidak diam dalam 10 menit atau penanda siap tidak
  muncul dalam 20 detik, dan menolak mengetik kecuali perintah pane saat itu
  `claude` (atau `node`/`bun`/nomor versi). Gagal sebelum `/clear`: job tidak
  mengetik apa-apa, `pending.md` tetap, dan kegagalan dicatat di
  `.agent-tickets/handoff/job.log` (di macOS owner juga mendapat notifikasi
  macOS; di tempat lain hanya log). Gagal sesudah `/clear`: sesi tinggal
  kosong; job mencatat dan memberi tahu owner dengan cara yang sama ("sesi
  sudah di-clear; jalankan `agt handoff read` di pane itu"), `pending.md`
  tetap, dan hook SessionStart mencetak baris penunjuk ke `agt handoff read`
  (konteks tambahan, baru dijalankan setelah owner menulis). Job yang mati
  karena sinyal meninggalkan `pending.md` tanpa baris log; pulihkan dengan
  `agt handoff discard` atau `read`. Job berhenti diam-diam (tanpa
  notifikasi) bila handoffnya sudah dibaca, dibuang, atau diganti.
  `.agent-tickets/handoff/` adalah state runtime yang diabaikan git
  (`pending.md`, `done/`, `failed/`, `job.log`, penanda).

  **Alasan.** Satu pane menghindari sesi kedua yang harus disiapkan dan dijaga
  hidup, dua foreman aktif yang berebut, dan identitas subagent yang harus
  dibagi. Subagent tidak pernah dipakai lagi lintas sesi foreman (AGT-45):
  pesan handoff menyebut yang sudah selesai, yang sedang berjalan, dan
  langkah berikutnya, tidak pernah id agent; foreman baru mengirim agent baru
  dari board. Gagasan "ping-pong" dua sesi dari owner
  disederhanakan menjadi satu pane (2026-12-18).
- **AGT-45d.** Setelah semua penolakan lewat dan sebelum `pending.md` ditulis,
  `agt handoff` mencadangkan transkrip sesi yang akan ditinggalkan (sesi yang
  akan di-`/clear`) dengan menjalankan `transcript.py` milik plugin `mir` untuk
  id sesi saat ini; sebisanya: skrip tidak ada atau gagal hanya mencetak
  peringatan. Alat menolak bila di luar tmux (`$TMUX_PANE`; foreman lalu
  memberikan pesannya kepada owner), pesan kosong atau lebih dari 32 KB (32768
  byte, pesan yang sudah di-trim), masih ada agent bekerja, handoff sudah
  menunggu (handoff yang menunggu menolak semua `agt handoff` baru), atau sudah
  ada 3 handoff dalam satu jam terakhir, sehingga yang ke-4 ditolak (pemutus
  sirkuit terhadap putaran handoff tanpa henti; dihitung dari waktu `created`
  handoff di `done/`; yang di `failed/` tidak dihitung; `--force` hanya
  melewati yang ini). Jalan keluar bila job gagal (lihat `job.log`): `agt
  handoff discard` (hanya foreman) memindahkan `pending.md` ke
  `handoff/failed/<id>.md` dan menghapus penanda; bila sesi baru tidak pernah
  membacanya: `agt handoff read`. `read` dan `discard` tidak dikunci AGT-45e.
  `handoff_to` di settings lama diabaikan tanpa suara.
- **AGT-45e.** `agt handoff` (memulai handoff) hanya jalan di sesi yang owner
  mulai dengan `AGT_HANDOFF=1`. Tanpa itu ia ditolak dengan `REFUSED agt
  handoff works only in a session the owner started with AGT_HANDOFF=1 ...`
  tanpa mengubah apa pun, dan foreman memberikan pesannya kepada owner untuk
  sesi baru.

  **Alasan.** Handoff me-reset sesi; sesi yang tidak owner mulai dengan cara
  ini tidak boleh di-reset tanpa disangka, misalnya di tengah percakapan
  biasa dengan owner.
- **AGT-45f.** `agt foreman [--session <nama>] [-- <flag claude>]` memulai
  atau menyambung sesi tmux (bawaan: nama folder repo) yang menjalankan claude dengan
  `AGT_HANDOFF=1` dan tanpa variabel `CLAUDE_CODE_*` shell peluncurnya, di akar
  repo. Sesi yang sudah ada disambung, tidak pernah claude kedua. Nama bawaan
  membuat tiap repo punya sesinya sendiri (keputusan owner): karakter selain
  huruf, angka, `-`, `_` menjadi `-`; bila nama itu dipakai folder lain,
  ditambah angka (`-2`); sesi lama `foreman` yang dimulai di repo ini tetap
  disambung. Perlu tmux
  dan claude di PATH. Di repo git tanpa board ia tetap jalan dan mencetak satu
  baris `NOBOARD ...`: belum ada board, foreman menyiapkannya bersama owner
  lewat `agt init`. Di luar repo git ia menolak dalam satu baris yang menyebut
  `git init` dan tidak pernah menjalankannya sendiri (keputusan owner).
  Mekanisme handoff sendiri tetap perlu repo git dan board, jadi sebelum `agt
  init` belum ada yang bisa di-handoff.
- **AGT-46.** Foreman menghitungnya dari pemakaian token di transkrip agent
  itu: request assistant terakhir (input, cache creation, cache read). Angka
  terakhir tiap agent, beserta peran, model, batasnya saat itu, lama kerja,
  jumlah panggilan tool, dan waktu pertama serta terakhirnya, juga dicatat di `.agent-tickets/context.jsonl` (saat
  agent selesai, dan lewat `agt context --backfill`; ikut ter-commit bersama
  board), karena Claude Code menghapus transkrip lama. Catatan itu hanya untuk
  ditampilkan viewer; keputusan retire tidak pernah diambil darinya.
- **AGT-47.** Pemeriksaan dilakukan di antara tiket atau review round, tidak
  di tengah pekerjaan: subagent yang masih bekerja dibiarkan selesai meski
  melewati batasnya, baru sesudah itu ia retire.
- **AGT-48.** Angka context limit adalah project settings dalam jumlah token:
  `foreman_context_soft` 150.000, `foreman_context_hard` 250.000,
  `worker_context_max` 130.000, `reviewer_context_max` 90.000,
  `analyst_context_max` 100.000, `cache_safe_idle_minutes` 5,
  `cold_retire_min_tokens` 60.000
  (SET-1). `context_window` (1.000.000) hanya dasar persentase yang
  ditampilkan.
- **AGT-48a.** Model tiap peran adalah project settings `models` (SET-6):
  foreman `sonnet`, worker `sonnet`, reviewer `opus`, analyst `opus`, dan
  `worker_escalated` `opus`. Nilainya hanya alias yang diterima parameter
  `model` alat Agent: `sonnet`, `opus`, `haiku`, `fable` (huruf kecil persis;
  yang lain ditolak). File agent membawa model yang sama; baris `agt next`
  untuk worker dan reviewer baru menyebut `model=<m>` yang dipakai foreman
  pada panggilan Agent. Analyst berjalan pada model di frontmatter file
  agent-nya, jadi barisnya (PREREQ, SPLIT, BUGS, LESSONS-FULL, REEXAMINE)
  tidak membawa `model=`; `models.analyst` hanya dasar pemeriksaan
  `MODEL-MISMATCH`. Agent yang diluncurkan tanpa menyebut model (mewarisi
  model foreman; catatannya `modelNotNamed`) dibandingkan dengan `models`
  perannya, bukan dengan modelnya sendiri. Worker eskalasi selalu agent baru (cache terikat model),
  atas pertimbangan foreman dari laporan reviewer. `agt next` memberi
  `MODEL-MISMATCH` bila model yang berjalan (transkrip) lain dari yang
  dimaksud (catatan agent, atau `models`).

**Alasan.** Pemeriksaan di antara pekerjaan tidak memotong hasil kerja siapa
pun.

### 2.7 Pause

- **AGT-53.** Owner boleh menjeda seluruh board kapan saja; foreman
  mencatatnya dengan kata-kata owner (`agt pause`), dan mencatat lanjutnya
  (`agt resume`) juga dengan kata-kata owner.
- **AGT-54.** Selama board dijeda, foreman tidak mengutus, tidak melanjutkan
  subagent, dan tidak me-land; pertanyaan untuk owner tetap dibawa.
- **AGT-55.** Jeda tidak serentak: jeda sebuah tiket dimulai saat tiket itu
  berhenti, yaitu seketika bagi tiket yang subagent-nya tidak sedang
  bekerja, dan saat subagent-nya berakhir bagi tiket yang subagent-nya
  sedang bekerja (termasuk worker yang memasang label debt). Jeda semua
  tiket berakhir bersama saat `agt resume`; catatan lain selama jeda,
  misalnya jawaban owner, tidak mengakhirinya. Sesudah resume, subagent
  tiket yang dijeda diutus lagi.
- **AGT-56.** Subagent yang sedang bekerja tidak dihentikan paksa: foreman
  memberitahunya, ia menuntaskan langkah yang sedang dikerjakannya dengan
  bersih, tidak memulai yang baru, melapor `PAUSED`, lalu berakhir. Pesan
  foreman selama jeda bukan pengutusan dan tidak dicatat sebagai pengutusan.
  Worker yang berhenti dengan pekerjaan yang belum diserahkan lebih dulu
  menulis `Pause note` di tiketnya, karena yang melanjutkan bisa worker baru
  atau sesi foreman lain. Brief worker menampilkan catatan itu, dan bila
  worktree sudah berisi pekerjaan menyuruh pengganti membacanya dulu. Catatan
  ini instruksi saja, tidak dicek hook; reviewer tidak menulisnya.
- **AGT-57.** Waktu jeda sebuah tiket tidak dihitung sebagai waktu bekerja
  di tahap mana pun.

**Alasan.** Owner kadang perlu menghentikan pekerjaan sebentar. Memotong
subagent di tengah langkah meninggalkan pekerjaan setengah jadi; menunggu
tiap subagent selesai dengan bersih membuat tiap tiket berhenti pada
waktunya sendiri, jadi jeda dicatat per tiket.

## 3. Ticket

- **TKT-1.** Tiket adalah satu berkas markdown yang memuat satu pekerjaan: apa
  yang diminta, kapan dianggap selesai, dan catatan pengerjaannya.
- **TKT-2.** Tiket adalah satu-satunya satuan kerja. Semua yang dikerjakan
  agent dimulai dari tiket dan berakhir di tiket.
- **TKT-3.** Tiket bisa lahir dari fitur baru, dari bug, atau dari perubahan
  kecil.
- **TKT-4.** Tiket terdiri dari dua bagian: ticket contract, yang menyatakan
  pekerjaannya, dan ticket record, yang ditulis selama pengerjaan.

**Alasan.** Satu bentuk untuk semua pekerjaan membuat setiap pekerjaan bisa
dibaca, dikerjakan, dan diperiksa dengan cara yang sama.

### 3.1 Ticket contract

**TKT-5.** Ticket contract terdiri dari bagian berikut.

| Bagian | Definisi | Ditulis oleh | Kapan | Alasan |
|---|---|---|---|---|
| Title | Ringkasan pekerjaan | analyst | Saat tiket ditulis | Tiket bisa dikenali tanpa dibuka |
| Background | Keadaan sistem sekarang dan bahan yang sudah ada | analyst | Saat tiket ditulis | Pengerja tahu dari mana ia mulai |
| How to reproduce | Khusus tiket bug, wajib: langkah bernomor yang diakhiri dengan apa yang terjadi | analyst | Sebelum tiket masuk `todo` | Bug terbukti ada sebelum diperbaiki dan hilang sesudahnya |
| Request | Hasil yang diinginkan, 1–3 kalimat, tanpa daftar syarat | analyst | Sebelum tiket masuk `todo` | Arah tiket terbaca sekilas; di DoD stage reviewer menilai Done when dan Out of scope terhadapnya, terlalu kosong atau terlalu penuh |
| Done when | Syarat yang bisa dicentang dan dibuktikan oleh agent; batas bawah | worker, disepakati reviewer (light ticket: sah begitu ditulis, DOD-27) | DoD stage | Selesai adalah fakta yang bisa diperiksa, bukan pendapat |
| Out of scope | Yang sengaja tidak dikerjakan; batas atas | worker, disepakati reviewer (light ticket: sah begitu ditulis, DOD-27) | DoD stage | Pekerjaan tidak melebar melampaui yang diminta |

- **TKT-6.** Semua tiket ditulis analyst, termasuk tiket kecil dari kata-kata
  owner yang disampaikan foreman.
- **TKT-7.** Tiket lahir di `backlog` sebagai bawaan (§124). Tiket di
  `backlog` belum punya milestone; ia boleh berupa celetukan (cukup Title dan
  Background) atau tiket lengkap yang belum dijadwalkan.
- **TKT-8.** Tiket masuk `todo` saat milestone-nya dipilih (MIL-8), dengan
  Request (dan How to reproduce untuk tiket bug) yang sudah diisi analyst.
  Isian yang lengkap adalah syarat, bukan pemicu. Tiket yang milestone-nya
  sudah dipilih saat ditulis lahir langsung di `todo` (LIFE-T28).
- **TKT-9.** Done when dan Out of scope ditulis worker di DoD stage dan
  disepakati reviewer (untuk light ticket, sah begitu ditulis; DOD-27),
  sehingga batas bawah dan batas atas ada sebelum coding dimulai, ditulis oleh
  pihak yang sudah menelusuri kodenya.
- **TKT-10.** Ticket contract di-seal saat DoD disepakati; light ticket di-seal
  begitu worker menulis DoD-nya (DOD-21, DOD-27).

### 3.2 Ticket record

**TKT-11.** Ticket record terdiri dari bagian berikut. Worker boleh menulis
Done when, Out of scope, dan ticket record di tiketnya sendiri, lewat alat
(AGT-32); siapa menulis bagian Review dan mencatat jawaban owner di
Questions: OPEN-19.

| Bagian | Definisi | Alasan |
|---|---|---|
| Questions | Pertanyaan selama pengerjaan dan jawabannya | Keputusan yang belum bisa diambil pengerja tercatat bersama jawabannya |
| Manual checks | Hal yang benar-benar butuh mata manusia (misalnya tampilan di ponsel, rasa pakai), sebagai daftar tinjauan untuk milestone gate atau demo | Tinjauan manusia dikumpulkan untuk saat owner memang meninjau |
| Handoff | Ringkasan apa yang berubah dan apa yang tidak boleh rusak | Pengerja berikutnya, dan siapa pun yang membaca hasilnya saat land, tahu isi pekerjaan tanpa membaca semua kodenya |
| Pause note | Posisi worker saat board dijeda: yang selesai dan terbukti, yang belum, langkah berikutnya, yang perlu diwaspadai; hilang saat hasil diserahkan atau DoD diusulkan | Yang melanjutkan, worker yang sama atau penggantinya, tahu rencana yang tidak terbaca dari worktree (AGT-56) |
| Review | Putusan reviewer per review round beserta buktinya | Riwayat penilaian bisa ditelusuri |

- **TKT-12.** Manual checks bukan syarat selesai tiket, dan tiket tidak
  menunggunya.
- **TKT-13.** Tiket tidak menyimpan asumsi atau utang; keduanya ditulis
  sebagai code labels.
- **TKT-14.** (Sejak §126 jawabannya ada di berkas question yang ditunjuk entri
  Questions, OWN-23.) Jawaban owner di Questions tetap di tiket sebagai riwayat kenapa
  DoD-nya begitu. Bila jawaban itu menentukan kode, worker juga menuliskannya
  sebagai `Decision` di tempat kode yang menjalankannya (LBL-22); `Gap` yang
  dijawab diganti `Decision` dengan id yang sama (LBL-8).

### 3.3 Statuses

**TKT-15.** Tiket berada di salah satu status berikut.

| Status | Isi |
|---|---|
| `backlog` | Tiket yang belum dijadwalkan ke milestone: celetukan (cukup Title dan Background) atau tiket lengkap; tanpa milestone |
| `todo` | Tiket sudah punya Request dan milestone; DoD stage berjalan di sini, dan berakhir saat tiket ready |
| `in_progress` | Work stage: worker mengerjakan tiket berdasarkan DoD yang disepakati |
| `review` | Hasil sudah diserahkan dan dinilai: oleh reviewer, atau oleh specific tests dan fast tests untuk light ticket, yang langsung bertanda lolos |
| `done` | Tiket sudah land |
| `cancel` | Owner tidak menginginkan tiket itu lagi, sebelum ia land (LIFE-T27, §112). Tiket `cancel` keluar dari milestone-nya, tidak memakai tempat, tidak muncul di langkah foreman atau pertanyaan untuk owner, tetapi tetap menahan tiket yang menyebutnya di `blocked_by` sampai analyst mengkaji ulang tiket itu (AGT-50) |

- **TKT-16.** Land selalu berangkat dari `review` yang bertanda lolos.
- **TKT-17.** DoD stage berakhir saat tiket ready, yaitu saat DoD-nya
  disepakati (light ticket: saat DoD-nya ditulis). Apakah ready berupa folder status sendiri atau tanda di `todo`:
  OPEN-10.
- **TKT-18.** Konteks yang sama untuk banyak tiket ditulis analyst sekali di
  `.agent-tickets/notes/<topik>.md`; Background tiket merujuknya dan hanya
  menambah yang khas tiket itu. Bagian contract (Request, How to reproduce,
  Done when, Out of scope) tidak pernah merujuk catatan, karena catatan bisa
  berubah sedangkan contract tersegel. Brief worker dan reviewer menyebut path
  lengkap catatan yang dirujuk (§117). Worker menutup Handoff dengan satu
  baris `For the next worker on <business part>: ...` bila ada pola,
  jebakan, atau tempat yang perlu dilihat; analyst melipat baris-baris itu
  dari tiket berhubungan yang sudah selesai ke catatan business part
  tersebut saat menulis tiket berikutnya, membuang yang sudah menjadi lessons
  atau komentar kode. Brief worker menyebut tiket berhubungan yang Handoff-nya
  perlu dibaca (§119).
- **TKT-19.** Id tiket mengikuti kerjaan2: menit pembuatannya (`yymmddHHMM`)
  dan penghitung dua digit dalam menit itu (`01`..`99`), 12 digit tanpa
  sufiks, misalnya `261214113601`. Tiket yang dibuat ulang mendapat id baru.
  Id hanya ada di nama berkas `<id> <judul>.md`; di dalam tiket tidak ada
  field `id:`. Nama yang memakai id tiket (ticket log `log/<id>.jsonl`,
  worktree, branch `agt/<id>`) mengikutinya (§122).

### 3.4 Milestone

**Definisi**

- **MIL-1.** Milestone adalah sekelompok tiket bernama.
- **MIL-2.** Kelompoknya boleh berisi tiket di status apa pun.
- **MIL-3.** Di `todo` ada paling sedikit satu milestone dan boleh banyak;
  jumlah tiket per milestone tidak dibatasi alat; ukuran panduannya MIL-17.
- **MIL-4.** Round adalah periode kerja menyelesaikan satu milestone, tanpa
  aturan tambahan; batas atas pekerjaan ditulis lewat Request dan Out of scope
  setiap tiket.

**Field dan nama**

- **MIL-5.** Setiap tiket di `todo` wajib punya field milestone, dan tiket
  yang masuk `todo` wajib ditetapkan milestone-nya. Tiket di `backlog` tidak
  punya milestone; tiket yang kembali ke `backlog` melepas milestone-nya.
- **MIL-6.** Nama bawaan milestone adalah prefiks `MS-`, menit pembuatannya
  (`yymmddHHMM`), dan penghitung dua digit dalam menit itu (`01`..`99`), sama
  dengan id tiket (TKT-19), misalnya `MS-261203212101` (§122).

**Penetapan**

- **MIL-7.** Tiket baru masuk milestone yang sedang berjalan hanya bila owner
  menyebutnya.
- **MIL-8.** Milestone tiket baru dipilih owner (§124). Tanpa sebutan owner,
  tiket lahir di `backlog`, dan foreman menawarkan milestone sekali per
  permintaan dengan sarannya, juga bila owner berkata "langsung kerjakan
  saja"; permintaan besar ditawarkan sebagai rencana milestone (MIL-17).
  Owner memilih: analyst memasukkan tiketnya ke `todo`. Owner belum tahu atau
  tidak menjawab: tiket tetap di `backlog`. Saran bawaan adalah milestone
  berikutnya, yang dibuat dengan nama bawaan bila belum ada. Milestone yang
  dibuat sengaja (pecahan permintaan besar, MIL-17) yang sudah berisi tiket
  bukan milestone berikutnya: tiket permintaan itu menyebut milestone-nya,
  dan tiket lain tidak tersesat ke milestone pembersihannya (§120).
- **MIL-9.** Foreman melaporkan ke mana tiket itu masuk.
- **MIL-10.** Tiket bug dari full tests di milestone gate otomatis masuk
  milestone itu.
- **MIL-11.** Milestone sebuah tiket adalah rekomendasi: ia bisa dipindah ke
  milestone lain kapan saja.
- **MIL-18.** Tiket pecahan (LIFE-T6), tiket prerequisite (LIFE-T5), dan tiket
  bug dari full tests (MIL-10, TEST-10) lahir langsung di `todo` dengan
  milestone tiket asalnya, tanpa menunggu owner memilih milestone (§124).
  Untuk tiket bug, milestone asalnya adalah milestone gate tempat full tests
  berjalan; full tests yang ditawarkan di antara gate (TEST-9) memakai
  milestone yang sedang berjalan, tempat tiket-tiket yang baru land berada;
  bila tidak ada milestone yang sedang berjalan, tiket bug lahir di
  `backlog` dan foreman menawarkan milestone (MIL-8). Tiket `done` yang
  dibuka lagi oleh amend owner (LIFE-T22) setelah gate milestone-nya lewat
  masuk milestone berikutnya tanpa ditanyakan: amend itu sendiri adalah
  pilihan owner, dan foreman melaporkan milestone barunya (MIL-9, MIL-11).
- **MIL-17.** Permintaan besar dipecah analyst ke beberapa milestone berurutan:
  setiap milestone satu hasil yang bisa owner periksa di gate-nya (satu bagian
  bisnis, satu sisi aplikasi, satu lapisan), kira-kira paling banyak sepuluh
  tiket. Ketergantungan antar tiket tetap lewat `blocked_by`; pembersihan yang butuh
  semuanya ada di milestone terakhir. Foreman meminta analyst memecah milestone
  yang tumbuh melewati ukuran itu (§116).

- **MIL-19.** Owner boleh menetapkan satu kalimat tentang apa yang harus jalan
  lebih dulu dari awal sampai akhir (project setting `current_stage`). Analyst
  menanyakannya pada setiap tiket yang ditulis: yang tidak dibutuhkan kalimat
  itu lahir di `backlog` tanpa milestone dan dilaporkan sebagai `LATER` (foreman
  menyebutnya satu baris, tanpa menawarkan milestone; pengecualian MIL-8), kecuali owner sendiri
  memasukkannya. Prerequisite dan bug dari tiket di tahap itu ikut tahapnya
  (MIL-18). Foreman menyebutkannya saat permintaan owner di luar tahap; hanya
  owner yang mengubah kalimatnya.

#### Milestone gate

- **MIL-12.** Milestone tercapai saat semua tiketnya `done`; tiket `cancel`
  tidak dihitung (§112). Saat itu
  milestone gate dibuka, dipegang owner.
- **MIL-13.** Full tests berjalan secara mekanis saat milestone tercapai, sebagai
  bagian milestone gate (TEST-8).
- **MIL-14.** Milestone gate baru dilewati bila (a) full tests lolos, (b) utang
  yang bertenggat di milestone itu lunas atau diterima permanen oleh owner, dan
  (c) Manual checks sudah ditinjau.
- **MIL-15.** Label naif menyebut milestone tenggatnya, misalnya
  `TechDebt Shortcut MS-261203212101: <alasan>` (LBL-5).
- **MIL-16.** Tiket dari utang lahir di milestone gate dengan persetujuan
  manusia.

**Alasan.** Tercapainya milestone bisa dihitung mesin; tiket baru tidak
membuatnya mundur terus; dan naif tanpa tenggat adalah "besok" yang tidak
pernah tiba, sedangkan tenggat dan milestone gate membuat setiap utang berakhir
dengan keputusan.

## 4. Lifecycle

- **LIFE-1.** DoD ditentukan per tiket, dalam dua tahap: DoD stage selagi
  tiket di `todo`, dan work stage.

### 4.1 Transitions

Setiap langkah, pelakunya, syaratnya, dan jalan kembalinya. "Worker yang sama"
berarti worker yang mengerjakan tiket itu sebelumnya. Nama keadaan di dalam
status (misalnya "`todo`, menunggu owner") hanya deskriptif, bukan keadaan
yang diputuskan; mesin keadaannya OPEN-2.

| Id | Dari | Ke | Pelaku | Syarat dan keterangan |
|---|---|---|---|---|
| LIFE-T1 | (belum ada) | `backlog` | analyst | Bawaan: analyst menulis tiket dari yang disampaikan foreman, dan owner belum memilih milestone-nya; celetukan cukup Title dan Background (§124) |
| LIFE-T2 | `backlog` | `todo` | owner memilih milestone, lalu analyst | Owner memilih milestone (MIL-8); analyst melengkapi Request (dan How to reproduce untuk tiket bug), mencatat ketergantungan dan hubungan, menandai light ticket bila memenuhi syarat, lalu memasukkannya ke milestone itu |
| LIFE-T28 | (belum ada) | `todo` | analyst | Milestone sudah dipilih saat tiket ditulis: disebut owner, atau milestone tiket asalnya untuk tiket pecahan, prerequisite, dan bug dari full tests (MIL-18). Syarat isiannya sama dengan LIFE-T2; tiket yang `blocked_by`-nya belum land langsung menunggu tiket itu (§124) |
| LIFE-T3 | `todo` | `todo`, DoD stage | foreman | Untuk setiap tiket yang DoD-nya belum disepakati, foreman memanggil worker (worker tiket yang berhubungan dipakai lagi), di dalam batas jumlah pekerjaan bersamaan |
| LIFE-T4 | `todo`, DoD stage | `todo`, menunggu owner | worker, lalu foreman | Worker mencatat pertanyaan sebagai question di `questions/`, dan tiket menunjuk id-nya (OWN-21; termasuk bug yang tidak muncul lewat How to reproduce); foreman membawanya ke owner. Setelah dijawab, worker menulis Done when dan Out of scope |
| LIFE-T5 | `todo`, DoD stage | `todo`, menunggu prerequisite | worker, lalu foreman | Prerequisite belum ada di main: worker berhenti sebelum mengajukan DoD, dengan bukti `berkas:baris`. Foreman mendahulukan tiket prerequisite-nya, atau meminta analyst menuliskannya bila belum ada |
| LIFE-T6 | `todo`, DoD stage | dipecah | worker, foreman, analyst | Tiket terlalu besar: worker memintanya dipecah (atau pemilik, sebelum ada worker yang mulai), foreman meminta analyst, analyst memecahnya menjadi beberapa tiket yang menunggu tiket yang sama dengan asalnya |
| LIFE-T7 | `todo`, DoD stage | `todo`, DoD diajukan | worker | Semua sudah jelas: worker menulis Done when beserta kedalaman pembuktiannya dan Out of scope, lalu mengajukannya ke reviewer |
| LIFE-T8 | `todo`, DoD diajukan | `todo`, DoD stage | reviewer | DoD terlalu kosong atau terlalu penuh terhadap Request: dikembalikan ke worker yang sama |
| LIFE-T9 | `todo`, DoD diajukan | owner | foreman | DoD belum disepakati setelah dua kali bolak-balik |
| LIFE-T10 | `todo`, DoD diajukan | ready | reviewer | DoD sudah tepat: reviewer menyepakatinya, ticket contract di-seal |
| LIFE-T11 | `todo`, DoD stage (light ticket; di mode `fast` setiap tiket, begitu masuk `todo`, MODE-2) | ready | worker, alat | DoD sah begitu ditulis: alat memastikan Done when dan Out of scope terisi, lalu memasang seal |
| LIFE-T12 | ready | `in_progress` | foreman | Sesuai urutan dan ketergantungan, di dalam batas jumlah pekerjaan bersamaan |
| LIFE-T13 | `in_progress` | `in_progress`, menunggu owner | worker, lalu foreman | Kasus di luar Done when yang menyangkut uang, data, atau akses: worker menulis `Gap`, foreman membawanya ke owner, tiket menunggu jawabannya |
| LIFE-T14 | `in_progress` | `review` | worker, alat | Worker menyerahkan; alat menjalankan specific tests dan fast tests secara lengkap. Tiket yang menyentuh sensitive paths butuh red-proof lebih dulu. Alat menolak penyerahan bila ticket contract berubah tanpa catatan amend dari owner |
| LIFE-T15 | `review` | kembali ke worker | reviewer | Penolakan dengan merujuk DoD: tiket kembali ke worker, dan mengantre di belakang pekerjaan yang sedang berjalan, tanpa menyela |
| LIFE-T16 | `review` | owner | foreman | Setelah dua penolakan: foreman membawa tiket ke owner dengan tiga pilihan (REV-4, REV-21) |
| LIFE-T17 | `review` | `review`, bertanda lolos | reviewer | Reviewer yang sama dengan DoD stage meloloskan hasilnya |
| LIFE-T18 | `review` (light ticket, tiket `fast`) | `review`, bertanda lolos | alat | Tanpa reviewer: specific tests dan fast tests yang menentukan lolosnya, dan tiket langsung bertanda lolos |
| LIFE-T19 | `review`, bertanda lolos | `done` | foreman, alat | Land: foreman memicu, alat menggabungkan ke main sesuai urutan antrean, dengan specific tests dan fast tests pada isi gabungan yang persis akan masuk; land tiket terakhir sebuah milestone juga menunggu full tests milestone itu sebelum `done` (TEST-8, §123) |
| LIFE-T20 | `review`, bertanda lolos | kembali ke worker yang sama | foreman | Saat land, gabungannya bentrok atau tesnya merah: foreman mengembalikan tiket ke worker yang sama |
| LIFE-T21 | `review`, bertanda lolos (light ticket) | `review`, dengan reviewer | alat | Saat land, berkas yang benar-benar diubah melebihi batas jumlah berkas atau menyentuh sensitive paths: tiket otomatis mendapat reviewer, tetap di `review`, dan reviewer itu menilai DoD dan hasilnya sekaligus |
| LIFE-T22 | setiap status sesudah seal | kembali ke worker yang sama | owner, lewat foreman | Owner melakukan amend pada ticket contract (DOD-23, DOD-24) |
| LIFE-T23 | `done` | (tiket baru) | foreman, analyst | Asumsi bisnis di dalam tiket dilaporkan ke owner; bila owner tidak setuju, analyst menulis tiket baru untuk perbaikannya |
| LIFE-T24 | semua tiket milestone `done` (tiket `cancel` tidak dihitung) | milestone gate | alat, foreman | Full tests berjalan secara mekanis, saat land tiket terakhir sebelum tiket itu `done` (TEST-8, §123); foreman membuka milestone gate ke owner (MIL-12 sampai MIL-14) |
| LIFE-T25 | milestone gate | (tiket bug baru) | analyst | Setiap error full tests menjadi tiket bug yang masuk milestone itu (TEST-10, MIL-10) |
| LIFE-T26 | `in_progress` | `in_progress`, menunggu owner | worker, lalu foreman | Worker tidak bisa melanjutkan di tengah work stage (misalnya data dari bagian lain belum ada): foreman mencatatnya dengan `agt stop --stopped`, tiket menunggu keputusan owner tanpa memakai tempat (§111) |
| LIFE-T27 | setiap status sebelum `done` | `cancel` | owner, lewat foreman | Owner tidak menginginkan tiket itu lagi; alasannya wajib, dicatat dengan kata-kata owner (`agt cancel --words`). Worktree dan branch-nya dibersihkan tanpa membuang pekerjaan yang belum ada di main. Tiket yang menunggunya tetap tertahan dan dikaji ulang analyst (AGT-50, §112) |
| LIFE-T29 | `review` | kembali ke worker yang sama | alat | Putusan lolos atas branch yang berubah sesudah penyerahan lebih dari baris label: tidak ada putusan, worker menyerahkan ulang (REV-22) |
| LIFE-T30 | kembali ke worker (bentrok di dokumentasi saja) | `review`, bertanda lolos | worker, alat | Worker menyerahkan gabungannya; tanpa review ulang (REV-24) |

### 4.2 Rules outside the table

- **LIFE-2.** DoD stage tidak mengubah kode: worker membaca tiket dan kodenya
  tanpa mengubah apa pun. Karena itu DoD stage boleh berjalan untuk banyak
  tiket bersamaan, tetap di dalam batas jumlah pekerjaan bersamaan yang
  dipegang foreman, dan pertanyaan terkumpul sebelum ada kode yang ditulis.
- **LIFE-3.** Revisi DoD kembali ke worker yang sama, paling banyak dua kali
  bolak-balik; bila belum sepakat, keputusannya dibawa ke manusia (DOD-32).
- **LIFE-4.** Land: setelah tiket di `review` bertanda lolos (diloloskan
  reviewer, atau light ticket yang lolos tes), foreman memicu land.
- **LIFE-8.** Alat agent-tickets menggabungkan tiket ke main sesuai urutan
  antrean.
- **LIFE-9.** Saat land, specific tests dan fast tests dijalankan pada isi
  gabungan yang persis akan masuk.
- **LIFE-5.** Land adalah satu-satunya jalan pekerjaan masuk ke main.
- **LIFE-6.** Tidak ada agent yang memegang main, dan foreman memicu land
  tanpa membaca kode. Alasannya: land adalah pekerjaan mekanis, bukan
  penilaian.
- **LIFE-7.** Amend berlaku kapan pun setelah ticket contract di-seal (DOD-23).

## 5. DoD and review

### 5.1 Definition of Done (DoD)

- **DOD-1.** DoD adalah syarat selesai sebuah tiket: Done when (batas bawah)
  dan Out of scope (batas atas), ditambah built-in DoD.
- **DOD-2.** DoD adalah satu-satunya dasar untuk menyatakan tiket selesai atau
  mengembalikannya.
- **DOD-3.** DoD stage, selagi tiket di `todo`: worker menulis Done when dan
  Out of scope, reviewer menyepakatinya. DoD yang disepakati membuat tiket
  ready.
- **DOD-4.** Work stage: worker bekerja berdasarkan DoD yang disepakati;
  reviewer yang sama memeriksa hasilnya.

**Alasan.** Pekerjaan butuh batas di dua arah. Tanpa batas bawah, pekerjaan
belum selesai bisa dianggap selesai. Tanpa batas atas, pekerjaan dan review
mengejar kesempurnaan yang belum diperlukan.

### 5.2 Built-in DoD

Dua syarat berlaku untuk setiap tiket tanpa perlu ditulis:

- **DOD-5.** Yang tadinya bekerja tidak rusak: tes yang dijalankan saat
  kiriman (specific tests dan fast tests) yang tadinya lulus tetap lulus.
- **DOD-6.** Kerusakan yang hanya terlihat di full tests ditangani di tingkat
  itu, bukan grounds for rejection tiket.
- **DOD-7.** Aturan proyek di `CLAUDE.md` dipatuhi.

### 5.3 DoD stage checks

Di DoD stage worker memeriksa:

- **DOD-8.** Untuk tiket bug: apakah langkah How to reproduce memang
  memunculkan bugnya; bila tidak, menjadi pertanyaan di tiket.
- **DOD-9.** Apakah prerequisite-nya sudah ada di main (DOD-19).
- **DOD-10.** Apakah Request cukup jelas; yang belum diputuskan bisnis menjadi
  pertanyaan di tiket.
- **DOD-11.** Apakah tiket terlalu besar; bila ya, worker meminta analyst
  memecahnya. Ini ditimbang lagi sesudah Done when ditulis, sebelum diajukan.
  Terlalu besar berarti isinya dua bagian atau lebih yang masing-masing bisa
  land sendiri dan meninggalkan main tetap terpakai dan aman; yang bila land
  sendirian membuka celah (akses, data, uang) tetap satu bagian.
- **DOD-12.** Kemudian worker menulis Done when, Out of scope, dan kedalaman
  pembuktiannya, lalu mengajukannya ke reviewer; untuk light ticket, ticket
  contract langsung di-seal (DOD-27).

Penilaian reviewer:

- **DOD-13.** Reviewer menilai Done when dan Out of scope terhadap Request:
  terlalu kosong atau terlalu penuh.
- **DOD-34.** Reviewer juga menilai ukurannya dengan ukuran DOD-11, dan
  mengembalikan DoD yang terlalu besar beserta letak pemecahannya (terhitung
  dalam dua bolak-balik DOD-32); worker lalu meminta tiketnya dipecah. Untuk
  Done when yang panjang, brief reviewer menyebutnya; alat tidak menolak tiket
  karena ukurannya.
- **DOD-31.** Request tidak menjadi penentu tafsir Done when di work stage,
  karena tafsir Done when sudah disepakati sebelum coding.
- **DOD-32.** DoD yang terlalu kosong atau terlalu penuh dikembalikan ke worker
  yang sama; paling banyak dua kali bolak-balik, lalu foreman membawanya ke
  owner.
- **DOD-14.** DoD yang sudah tepat disepakati reviewer; ticket contract
  di-seal dan tiket ready.

### 5.4 Depth of proof

- **DOD-15.** Kedalaman pembuktian dikunci di DoD stage: worker menuliskan di
  Done when sedalam apa setiap hal dibuktikan, misalnya daftar jenis isian
  yang harus ditolak.
- **DOD-16.** Saat coding, butir yang menyebut banyak kasus diuji per kasus,
  butir jalur utama diuji di jalur utamanya, dan jalan yang tidak ada di DoD
  tidak dibangun.

**Alasan.** Kedalaman yang diputuskan di tengah coding tidak diperiksa siapa
pun dan cenderung terus bertambah.

### 5.5 Out of scope as a wall

- **DOD-17.** Out of scope adalah tembok. Kasus yang terlewat di DoD stage dan
  baru ditemukan saat coding tidak dibangun: yang teknis ditulis sebagai
  `TechDebt`, yang belum diputuskan bisnis sebagai `Gap`, di tempat kodenya.
- **DOD-18.** Satu pengecualian: kasus yang menyangkut uang, data, atau akses
  tidak ditebak. Worker menulis `Gap`, foreman membawanya ke owner, dan tiket
  itu menunggu jawabannya.

### 5.6 Prerequisites found in the DoD stage

- **DOD-19.** Saat menelusuri kode untuk menulis Done when, bila worker
  menemukan sesuatu yang harus masuk lebih dulu, ia tidak mengajukan DoD: ia
  berhenti dengan bukti `berkas:baris`, dan tiket menunggu.
- **DOD-20.** Foreman lalu mendahulukan tiket prerequisite-nya, atau meminta
  analyst menuliskannya bila belum ada.

**Alasan.** DoD stage sudah mengharuskan worker membaca kode sebelum coding,
jadi urutan yang salah ketahuan sebelum ada kode yang ditulis dan direview,
tanpa langkah tambahan.

### 5.7 Seal and amend

- **DOD-21.** Ticket contract di-seal saat DoD disepakati, atau, untuk light
  ticket, begitu worker menulis DoD-nya.
- **DOD-22.** Seal mencakup seluruh ticket contract: Request, How to
  reproduce, Done when, dan Out of scope.
- **DOD-23.** Setelah ticket contract di-seal, untuk tiket apa pun, hanya owner
  yang bisa melakukan amend.
- **DOD-33.** Foreman membawa permintaan perubahan ke owner, dan perubahan
  dicatat dengan kata-kata owner.
- **DOD-24.** Bila ticket contract berubah, tiket kembali ke worker yang sama.
- **DOD-25.** Alat menolak penyerahan bila ticket contract berubah tanpa
  catatan itu.

**Alasan.** Syarat disepakati sebelum kode ditulis, dan Request adalah
ukurannya, sehingga keduanya terkunci bersama.

### 5.8 Light ticket

- **DOD-26.** Saat menulis tiket, analyst menandainya sebagai light ticket bila
  Request-nya hanya menyangkut wording, warna, atau layout, dan tidak
  menyentuh perhitungan, aturan bisnis, data, atau akses.
- **DOD-27.** Worker tetap menulis DoD, dan DoD itu sah begitu ditulis: alat
  hanya memastikan Done when dan Out of scope terisi, lalu memasang seal pada
  ticket contract.
- **DOD-28.** Specific tests dan fast tests yang menentukan lolosnya; light
  ticket masuk `review` tanpa reviewer dan langsung bertanda lolos.
- **DOD-29.** Saat land, alat memeriksa berkas yang benar-benar diubah: bila
  melebihi batas jumlah berkas atau menyentuh sensitive paths yang ditetapkan
  proyek, tiket otomatis mendapat reviewer, yang menilai DoD dan hasilnya
  sekaligus. Tiket tetap di `review`.
- **DOD-30.** Di luar mode `fast` (MODE-5), mesin hanya bisa menambah reviewer; hanya owner yang bisa
  menghapusnya dari tiket yang tidak ditandai light ticket, sebelum DoD-nya
  di-seal (`agt set light=true --words`).

**Alasan.** Penandanya ada pada yang tahu niat tiket, pengamannya pada yang
melihat apa yang benar-benar berubah, dan kesalahan tanda selalu jatuh ke arah
yang aman.

**Mode proyek** (project setting `mode`): owner memilih seberapa banyak yang
diperiksa.

- **MODE-1.** Nilainya `fast`, `balanced`, atau `safe` (bawaan). Ganti kapan
  saja; berlaku untuk tiket yang DoD-nya belum di-seal. `fast` mengejar
  sebanyak mungkin alur utama jalan secepat mungkin, dan bekerja dalam
  gelombang (MODE-10 sampai MODE-14).
- **MODE-2.** Di `fast` tidak ada DoD stage dan tidak ada pertanyaan risiko:
  setiap tiket mendapat dua butir Done when yang sama (alur utamanya jalan dan
  satu tesnya hijau; pemeriksaan proyek lolos) dan Out of scope yang tetap,
  ditulis alat, dan di-seal begitu masuk `todo`. Bunyinya bisa diganti proyek
  (SET-10). Tiket di `todo` yang belum di-seal (dari mode lain, atau karena
  amend) di-seal foreman dengan `agt propose`.
  Di `balanced`, worker menyebut saat mengajukan DoD
  apa yang disentuh tiket: uang, login, izin, data pribadi, penghapusan data
  yang tidak bisa dikembalikan, atau tidak satu pun. Yang menyentuh salah
  satunya diperlakukan seperti `safe`.
  Query berisiko hanya bila menentukan siapa boleh melihat; command (termasuk
  perpindahan state atau flow) berisiko bila akibatnya salah satu dari lima
  itu. Menampilkan angka atau data yang sudah tampil bukan risiko. Jawabannya
  dicatat di ticket log.
- **MODE-3.** Mode dan risiko itu melekat pada tiket sejak DoD-nya diajukan.
  Pergantian mode tidak mengubahnya: tiket yang di-seal di `balanced` tetap
  direview di papan `fast`, tiket `fast` tetap tanpa reviewer di papan lain,
  dan milestone yang seluruhnya dikerjakan di mode lain tetap punya gate.
  Tiket selesai dengan cara ia dimulai: tiket yang di-seal di `fast` dan baru
  land sesudah papan pindah ke mode lain tidak dinaikkan karena sensitive
  paths (disetujui owner).
  Sebaliknya, milestone yang sudah ada saat papan pindah ke `fast` menjadi
  gelombang apa adanya, berapa pun tiketnya, begitu satu tiketnya di-seal di
  sana.
- **MODE-4.** Di `fast` tidak ada reviewer per tiket; tes yang menentukan, dan
  uang, login, izin, data pribadi, dan penghapusan tidak diperlakukan khusus.
  Di `balanced`, tiket tanpa risiko: DoD-nya sah begitu ditulis, dan
  hasilnya direview sekali:
  apakah tiap butir jalan; tanpa sabotage check. Penolakan hanya bila hal
  utama sebuah butir tidak jalan, uang, login, izin, data pribadi, atau
  penghapusan data salah, atau yang tadinya jalan rusak. Selain itu lolos
  dengan `TechDebt` (mempersempit REV-1).
  DoD tiket tanpa risiko itu pendek, menggantikan depth of proof (DOD-15):
  paling banyak sekitar lima butir, satu kalimat per butir, jalur utama saja,
  tanpa daftar kasus salah. Tiket berisiko tetap rinci.
- **MODE-5.** Tiket tanpa reviewer yang menyentuh sensitive paths mendapat
  reviewer saat land (LIFE-T21); di `balanced`, perubahan seperti itu dinilai
  dengan aturan `safe`. Tiket `fast` dikecualikan: sensitive paths tidak
  berlaku baginya (tanpa red-proof, tidak pernah dinaikkan saat land), dan
  light ticket pun tidak dinaikkan karena jumlah berkas.
- **MODE-6.** Setiap agent hanya membaca teks mode yang berlaku baginya, juga
  foreman. Worker dan reviewer mengikuti mode tiketnya, analyst dan foreman
  mode papannya. Skill hanya memuat yang berlaku di semua mode (menyiapkan
  papan, memilih mode); selebihnya datang dari `agt brief --role foreman`, yang
  dibaca saat sesi mulai, sesudah ringkasan atau handoff, dan saat mode
  berganti. `agt next` mengingatkannya: `MODE-CHANGED` bila mode berbeda dari
  brief terakhir, dan di papan `fast` juga `BRIEF` bila sesi itu belum
  membacanya. Di papan `fast`, bagian untuk tiket atau milestone dari mode
  lain hanya dicetak selama masih ada. Yang tidak ada di `fast` (reviewer,
  pemecahan tiket, prerequisite, pertanyaan pada tiket) ditolak dengan
  kata-kata mode itu sendiri.
- **MODE-7.** Amend menghapus jawaban "tanpa risiko": DoD diajukan lagi dan
  risikonya dijawab ulang. Tiket yang pernah diajukan untuk review penuh
  tetap di review penuh, juga bila mode papan menjadi `fast`. Tiket `fast`
  yang di-amend di-seal lagi saat diserahkan, atau oleh foreman bila di
  `todo` (MODE-2).
- **MODE-8.** Worker tiket `fast` mengerjakan alur utama dan satu tesnya, lalu
  berhenti; harus ada tes untuk dijalankan saat diserahkan. Ia tidak pernah
  bertanya: yang belum diputuskan bisnis, termasuk uang, data, dan akses,
  menjadi satu baris `Assumption` (menggantikan DOD-18). Yang belum ada dibuat
  secukupnya di tiket itu (menggantikan DOD-19). Saat land bentrok, maksud
  kedua sisi dipertahankan; bila main sudah punya yang maknanya sama, itu yang
  dipakai. `TechDebt` tidak dikerjakan kecuali Request memintanya. Kegagalan
  yang sama tiga kali, atau enam penyerahan gagal berturut-turut apa pun
  sebabnya: berhenti dan melapor `NOT-DONE`. Tiket yang tiga kali
  merah di land, atau enam kali dikembalikan land (merah atau bentrok), sejak
  keputusan owner terakhir juga berhenti (`STUCK`); bentrok saja bukan
  kesalahan tiket itu, jadi batasnya lebih longgar. Dari tiket yang bentrok di berkas yang sama, yang lebih
  dulu dikembalikan land lebih dulu; yang lain ditahan (`HELD`) sampai ia
  masuk main atau berhenti. Aplikasi dijalankan dengan data sendiri, bukan
  data bersama.
- **MODE-9.** Selama backend proyek masih mock (project setting `prototype`),
  di `balanced` yang dihitung risiko hanya dua: perubahan siapa
  boleh melihat atau menerima apa, di berkas mana pun, dan aturan bisnis yang
  memutuskan salah satu dari lima hal MODE-2. Uang, login, dan data pribadi
  yang hanya data contoh bukan risiko. Aturan bisnis selalu mendapat satu butir
  Done when, juga di DoD pendek. Kelemahan yang hanya ada di mock bukan alasan
  menolak dan bukan `TechDebt`, juga untuk tiket berisiko dan yang menyentuh
  sensitive paths. Dua alasan menolak ditambahkan ke REV-1: `visibility`
  (perubahan itu membuat orang melihat atau melakukan yang tidak boleh ia
  lakukan, juga bila hanya lewat mock) dan `rule-in-mock` (perubahan itu
  menaruh atau mengubah aturan bisnis di mock, padahal proyek menaruhnya di
  berkas sendiri). Kode backend sungguhan bukan prototype: sebelum tiket
  backend pertama, setting ini dimatikan dan sensitive paths dilebarkan. MODE-5 tetap berlaku, jadi sensitive paths juga disempitkan
  ke yang tetap hidup sesudah mock dibuang. Di `safe` dan `fast` setting ini tidak mengubah apa pun.

**Gelombang** (hanya di `fast`)

- **MODE-10.** Gelombang adalah milestone yang tiketnya dikerjakan berdampingan
  lalu ditutup satu kali. Worker dibagi menurut MODE-15, bukan AGT-40 sampai
  AGT-43.
  Hanya gelombang tertua yang belum ditutup yang dimulai tiketnya, beserta
  tiket yang ditunggunya.
- **MODE-11.** Isi gelombang dipilih analyst, bukan owner (pengecualian MIL-8):
  paling banyak 5 tiket di gelombang pertama papan, lalu paling banyak 10,
  dibagi ke dalam kelompok (MODE-15). Tiket yang akan mengubah berkas atau
  aturan bisnis yang sama masuk kelompok yang sama; tiket dari kelompok berbeda
  sebaiknya tidak mengubah berkas yang sama, dan bila terpaksa salah satunya
  menunggu gelombang berikutnya selama tiket lain bisa mengisi.
  `agt next` memintanya (`NEXT-WAVE`) selama
  gelombang berikutnya belum dimulai dan `backlog` berisi; analyst menutupnya
  dengan `agt milestone wave <MS> planned`. Pilihan itu berlaku selama salah
  satu tiket yang dipilihnya masih ada di gelombang.
- **MODE-12.** Sesudah semua tiketnya di main dan tidak ada worker yang
  bekerja, berurutan: (a) analyst menyisir fungsi yang maknanya sama
  (`SWEEP`). Ada: satu tiket penggabungan di gelombang itu, untuk worker baru;
  yang mirip tetapi aturannya berbeda tetap terpisah. Tidak ada: dicatat,
  tanpa tiket dan tanpa commit. Pilihan bisnis tanpa label yang ditemukan
  analyst dilaporkan sebagai asumsi, bukan pertanyaan. (b) Full tests sekali (menggantikan waktu di
  TEST-8). (c) Satu agent mencoba alur utama gelombang dari layar (`TRY`).
  Yang rusak, juga error full tests, menjadi tiket bug di gelombang
  berikutnya (pengecualian MIL-10 dan TEST-11).
- **MODE-13.** Tiket yang berakhir `NOT-DONE` dicatat foreman dengan
  `agt stop --stopped` (LIFE-T26), tanpa worker pengganti (pengecualian
  AGT-44). Tiket yang menunggu owner, dan yang menunggu tiket seperti itu atau
  tiket di `backlog`, tidak menahan tiket lain, gelombangnya, atau gelombang
  berikutnya. Owner boleh menghidupkannya lagi kapan saja; bila gelombangnya
  sudah ditutup, tiket itu, dan yang menunggunya, masuk gelombang
  berikutnya supaya ikut disisir, dites, dicoba, dan dilaporkan. Gelombang yang
  tidak satu pun tiketnya masuk main langsung dilaporkan.
- **MODE-14.** Penutupnya laporan singkat ke owner: yang jalan, yang gagal,
  jumlah utang rilis dan yang baru (LBL-26), dan daftar `Assumption` (`REPORT`, `agt milestone wave <MS> closed`). Laporan itu
  tidak menahan apa pun: tidak ada milestone gate di `fast` (MIL-12 sampai
  MIL-16 tidak berlaku), dan full tests tidak ditawarkan (TEST-9).

- **MODE-15.** Satu worker mengerjakan sampai tiga tiket sekelompok dari
  gelombang yang sama, satu per satu menurut urutan ditulis; kelompok yang berbeda berjalan
  berdampingan. Analyst membuat kelompoknya saat memilih isi gelombang
  (`--group <tiket>`, field `group`): tiket tentang bagian yang sama, yang
  membaca bahan atau mengubah berkas yang sama. Tiket tanpa kerabat sendirian
  dan mendapat worker baru; begitu juga tiket penggabungan dan tiket bug.
  - Selama satu tiket kelompok dikerjakan, tiket berikutnya tidak dimulai
    (`HELD`), tidak memakai tempat di `max_parallel`, dan `agt start`
    menolaknya. Begitu diserahkan, tiket berikutnya dimulai dari main dan
    worker yang sama dilanjutkan, tanpa menunggu land. Yang membangun di atas
    tiket sebelumnya, atau mengubah berkas yang sama, menyebutnya di
    `blocked_by`, sehingga dimulai sesudah tiket itu di main.
  - Worker baru dipakai bila worker terakhir kelompok itu sudah memegang tiga
    tiket gelombang ini, konteksnya di atas SET-11, retire atau dingin dan
    besar (AGT-45, AGT-45b), berasal dari sesi foreman sebelumnya, atau pernah
    berhenti (`agt stop`, atau berakhir tanpa langkahnya). `agt next` menyebut
    alasannya.
  - Tiket kelompok yang berhenti tidak menahan sisanya, juga yang menyebutnya
    di `blocked_by`: sisanya dimulai dengan worker baru, yang membuat sendiri
    yang belum ada (MODE-8).
  - Tiket yang dikembalikan land menunggu workernya selesai dengan tiket yang
    sedang dikerjakan, lalu didahulukan dari tiket kelompok berikutnya.

### 5.9 Grounds for rejection

- **REV-1.** Reviewer hanya boleh mengembalikan pekerjaan dengan merujuk DoD:
  satu butir Done when yang tidak terpenuhi atau buktinya palsu, Out of scope
  yang dilanggar, regresi, atau aturan `CLAUDE.md` yang dilanggar.
- **REV-2.** Bila sebuah tes satu-satunya bukti suatu butir Done when, tes
  itu yang tetap hijau dalam sabotage check adalah grounds for rejection
  (REV-16), dalam batas REV-23.
- **REV-23.** Tes yang kurang ketat (kodenya benar) hanya menjadi grounds for
  rejection untuk butir yang menyangkut uang, login, izin, data pribadi, atau
  penghapusan data yang tidak bisa dikembalikan.
  Selain itu reviewer membuktikan perilakunya, meloloskan, dan menulis
  `TechDebt Planned tests`. Butir yang meminta tes dan tidak punya tes, atau
  menyebut kasus yang tidak dites, tetap tidak terpenuhi.
- **REV-3.** Kekurangan di luar DoD, termasuk kasus pinggir, ditulis sebagai
  code labels: `TechDebt` bila teknis, `Gap` bila bisnis belum memutuskannya.
  Reviewer tidak membuat tiket darinya; tiket dari utang lahir di milestone
  gate (MIL-16).
- **REV-22.** Commit sesudah penyerahan yang lebih dari baris label belum
  diserahkan, jadi tidak pernah bisa diloloskan atau ikut diterima. Putusan
  lolos atasnya tidak dicatat: alat mengembalikan tiket ke worker yang sama
  untuk menyerahkan ulang, tanpa menghitung review round. Penolakan tetap
  dicatat pada commit yang diserahkan, karena tiket memang kembali ke worker;
  ronde berikutnya menilai semua commit sesudah commit itu, dan owner yang
  memilih terima apa adanya (REV-21) menerima commit itu saja.
- **REV-24.** Land yang dikembalikan karena bentrok hanya di dokumentasi
  (README, atau dokumen teks di folder `docs/` di akar repo; bukan `.mdx` atau
  `.txt`) tidak direview ulang: saat diserahkan, tiket langsung bertanda lolos
  lagi. Syaratnya alat membuktikan bahwa main sudah di-merge, isinya persis
  hasil gabungan git kecuali di berkas yang bentrok, berkas itu tetap berkas
  biasa, tidak sama dengan milik salah satu pihak (tidak ada tulisan yang
  hilang), dan tidak lagi berisi tanda bentrok.
  Selain itu direview seperti biasa. Tes saat penyerahan dan land tetap jalan.

**Alasan.** Grounds for rejection menjaga review tetap tegas dan berujung.
Penolakan yang harus menunjuk DoD tidak bisa berubah menjadi permintaan
tambahan. Kekurangan yang ditulis sebagai label tidak hilang dan tidak menahan
pekerjaan.

### 5.10 Two-rejection limit

- **REV-4.** Paling banyak dua penolakan: setelah dua penolakan di work stage,
  foreman membawa tiket ke owner.
- **REV-21.** Owner memilih satu dari tiga pilihan: (a) diperbaiki lagi oleh
  worker yang sama, (b) diperbaiki worker baru, atau (c) diterima apa adanya
  dengan butir yang belum terpenuhi ditulis sebagai `TechDebt`.
- **REV-5.** Bila owner menyesuaikan DoD, worker yang sama dipakai lagi
  kecuali owner memilih worker baru.
- **REV-6.** Tiket lain tetap berjalan.

**Alasan.** Dua penolakan atas DoD yang sudah disepakati berarti ada yang
perlu diputuskan, dan bolak-balik tanpa batas adalah pemborosan; aturannya
sama dengan DoD stage (paling banyak dua kali bolak-balik, lalu manusia).

### 5.11 How the reviewer checks

- **REV-7.** Klaim worker (centang, Handoff, klaim per butir) bukan bukti
  dengan sendirinya; run tes yang dicatat alat (kiriman dan `agt test`)
  adalah bukti.
- **REV-8.** Reviewer tidak mengulang run worker dan tidak membuat ulang
  pemeriksaan yang sudah worker jalankan. Ia menjalankan sendiri hanya untuk
  butir yang tidak tercakup run tercatat, dan untuk sabotage check; butir yang
  hanya bisa dinilai dengan membaca disebut namanya di putusan.
- **REV-9.** Butir yang berupa perilaku dibuktikan langsung lewat
  aplikasinya.
- **REV-10.** Satu temuan adalah sampel: sebelum memutuskan, reviewer mencari
  kesalahan sejenis di butir lain dan di tempat serupa dalam perubahan itu,
  lalu melaporkan semuanya sekaligus, dikelompokkan per jenis.
- **REV-11.** Yang menjadi grounds for rejection tetap hanya yang menyentuh
  DoD.
- **REV-12.** Reviewer tidak mengubah apa pun; eksperimen dikerjakan di
  salinan.
- **REV-13.** Satu pengecualian: reviewer menambah label untuk temuan di luar
  DoD, dalam commit tersendiri di branch tiket tanpa perubahan lain, dan alat
  memeriksa bahwa commit itu hanya menambah baris komentar berbentuk label.
- **REV-14.** Reviewer tidak menjalankan ulang tes yang sudah dicatat lulus
  oleh alat pada isi yang sama. Pemeriksaan sekali pakai (misalnya
  pembanding perilaku lama dan baru) dicatat worker dengan `agt test`, hijau
  dan merah, skripnya disimpan di luar repo dan disebut di Handoff.
- **REV-15.** Reviewer membaca tes atau skripnya: apakah mencakup butirnya
  sedalam yang diminta, dan apakah asersinya bisa gagal.
- **REV-16.** Bila sebuah tes satu-satunya bukti suatu butir dan tidak ada run
  tercatat yang menunjukkannya merah, reviewer, untuk satu atau dua butir
  terpenting,
  menjalankan sabotage check: merusak kode di balik butir itu di salinan dan
  menjalankan tes penjaganya; tes yang tetap hijau adalah grounds for
  rejection dalam batas REV-23.

**Alasan.** Tidak ada yang dinyatakan bekerja tanpa dijalankan, dan satu
review round yang menemukan semua kesalahan sejenis menghemat batas dua
penolakan.

### 5.12 Red-proof for sensitive paths

- **REV-17.** Sensitive paths ditetapkan proyek (uang, login, hak akses, data
  yang tidak bisa dipulihkan); lihat SET-4.
- **REV-18.** Bila alat mendeteksi tiket menyentuh sensitive paths, worker
  wajib membuktikan penjaganya bisa merah sebelum menyerahkan (red-proof):
  setiap penjaga yang ia pasang dipatahkan dengan sengaja di tempat pasangnya,
  dan tes yang menjaganya harus gagal; tes yang tetap hijau diperbaiki lebih
  dulu.
- **REV-19.** Reviewer lalu menjalankan sabotage check: mematahkan kode di
  balik satu atau dua butir Done when yang terpenting, di salinan.
- **REV-20.** Pemicunya isi perubahan, bukan pilihan siapa pun.

**Alasan.** Kode uang, data, dan akses tidak boleh naif, dan tes yang tidak
pernah terbukti bisa gagal bukan penjaga.

## 6. Tests

- **TEST-1.** Tes dipilah menurut biayanya:

| Tingkat | Isi | Kapan |
|---|---|---|
| Specific tests | Tes pekerjaan yang sedang dikerjakan | Setiap kiriman |
| Fast tests | Tes murah yang dijalankan setiap penyerahan dan land, biasanya tanpa database sungguhan atau frontend. Seluruh suite bukan fast tests, secepat apa pun: tiket hanya menjalankan tes yang terdampak | Setiap kiriman dan land, selama di bawah ambang waktu proyek (SET-5) |
| Full tests | Database sungguhan, alur dari frontend, integrasi, alur yang melewati banyak bagian | Dipicu mekanis saat milestone tercapai, sebagai bagian milestone gate; di antaranya ditawarkan foreman |

- **TEST-2.** Tingkat tes menentukan tes mana yang dijalankan kapan.
- **TEST-3.** Saat worker menyerahkan, alat menjalankan specific tests dan fast
  tests secara lengkap.
- **TEST-4.** Saat land, specific tests dan fast tests dijalankan pada isi
  gabungan yang persis akan masuk (LIFE-9).

**Alasan.** Full tests mahal, jadi tidak dijalankan setiap saat.

### 6.1 Failing tests

- **TEST-5.** Saat tes gagal, alat menyebut nama tes yang gagal, error-nya,
  dan letak log lengkapnya.
- **TEST-6.** Selama memperbaiki, worker hanya mengulang tes yang gagal.
- **TEST-7.** Untuk penyerahan, yang dihitung dan dipercaya hanya jalan
  lengkap saat menyerahkan, bukan ulangan tes yang gagal selama memperbaiki.
  Apakah ulangan itu juga tercatat di ticket log: OPEN-28.

### 6.2 Full tests: timing and failures

- **TEST-8.** Full tests wajib dijalankan saat semua tiket sebuah milestone
  sudah `done`, sebagai bagian milestone gate; pemicunya mekanis. Land tiket
  terakhir yang masih terbuka di milestone itu menjalankannya pada isi gabungan
  sebelum tiket dicatat `done`; selama itu tiket tetap di `review` dengan
  keadaan "landing · full tests running". Hijau atau merah, tiket lalu masuk
  `done` (merah: TEST-10, TEST-14); jalan yang terputus tidak dicatat dan
  foreman menjalankannya lagi (§123).
- **TEST-9.** Di antara itu, foreman boleh menawarkan full tests ke owner,
  dengan menyebut berapa tiket sudah masuk main sejak full tests terakhir yang
  hijau.
- **TEST-10.** Setiap error full tests menjadi tiket bug dari analyst, dengan
  perintah tes yang gagal dan keluarannya sebagai How to reproduce.
- **TEST-11.** Tiket bug dari milestone gate masuk milestone itu (MIL-10).
- **TEST-12.** Bila error itu terkait tiket yang sudah masuk, analyst mencatat
  hubungannya sehingga worker tiket itu dipakai lagi; bila tidak, worker baru
  yang mengerjakannya.
- **TEST-13.** Bahan penilaiannya dari log: tiket yang masuk sejak full tests
  terakhir yang hijau beserta berkas yang diubahnya.
- **TEST-14.** Kerusakan yang hanya terlihat di full tests bukan grounds for
  rejection (DOD-6).
- **TEST-15.** Jalan tes yang mencapai batas waktu dihentikan alat dan dicatat
  di tiket. Timeout kedua pada tiket yang sama menghentikan tiket itu: tiket
  menunggu owner tanpa memakai tempat, bukan diserahkan ke worker baru.
  Hitungan mulai lagi setelah owner memutuskan (§111).

## 7. Code labels

- **LBL-1.** Code labels adalah komentar dengan bentuk tetap di tempat kode
  yang bersangkutan.
- **LBL-2.** Asumsi bisnis yang tidak menempel ke baris tertentu ditaruh di
  dekat kode modul yang paling terkait.
- **LBL-3.** Code labels adalah tempat penjelasan yang hidup selama kodenya
  hidup: utang, celah, asumsi, rekomendasi, dan keputusan.

**Alasan.** Penjelasan yang tinggal di samping kodenya ikut berubah, pindah,
dan terhapus bersama kode itu, sehingga tidak basi. Bentuk yang tetap bisa
dicari dan dihitung.

| Label | Definisi |
|---|---|
| `TechDebt` | Utang teknis yang disadari: kerangka yang menunggu lapis berikutnya (Planned), atau jalan pintas yang disengaja beserta alasannya (Shortcut) |
| `Gap` | Celah bisnis: kondisi yang mungkin terjadi, tetapi bisnis belum memutuskan apa yang harus terjadi |
| `Assumption` | Pilihan yang diambil pengerja tanpa jawaban owner; kodenya bergantung pada pilihan itu |
| `Recommendation` | Usulan pengerja yang menunggu keputusan owner; kodenya belum bergantung padanya |
| `Decision` | Jawaban owner atas celah, asumsi, atau rekomendasi |

### 7.1 Forms and ids

- **LBL-4.** Bentuk label tetap: `Gap <id>: <pertanyaan>`,
  `Assumption <id>: <pilihan>`, `Recommendation <id>: <usulan>`,
  `TechDebt Planned <lapis>: <alasan>`, `TechDebt Shortcut <milestone>: <alasan>`.
- **LBL-5.** Pada `TechDebt Shortcut`, milestone adalah tenggatnya, misalnya
  `TechDebt Shortcut MS-261203212101: <alasan>`.
- **LBL-26.** `TechDebt Shortcut release: <alasan>` adalah utang yang harus lunas
  sebelum rilis. `release` kata tetap, diterima di semua mode. Ia tidak
  bertenggat di milestone mana pun; `agt labels` mendaftarnya terpisah
  (`RELEASE-DEBT`), dan laporan gelombang menyebut jumlahnya dan yang baru. Di
  mode `fast` worker memakainya untuk masalah di luar tiketnya dan untuk utang
  uang atau login; `Planned` tetap berarti bagian yang belum dibangun.
- **LBL-6.** Id terdiri dari 6 karakter acak, dibuat alat, unik di seluruh
  kode.
- **LBL-7.** Label lain merujuk sebuah id dengan `(:<id>)`.

### 7.2 Decision replacement

- **LBL-8.** Jawaban owner menggantikan label asal di tempat yang sama dengan
  id yang sama: `Decision <id> (<asal>): <pertanyaan asal> => <keputusan>.
  <siapa, kapan>`.
- **LBL-9.** `Decision` hanya ditulis setelah owner menjawab dan tidak pernah
  dihapus.

### 7.3 Removal and content rules

- **LBL-10.** Planned dan Shortcut dihapus saat lunas.
- **LBL-11.** `Assumption` atau `Recommendation` yang ditolak dihapus, dan
  rujukannya diperbaiki.
- **LBL-12.** Kode usang dihapus bersama labelnya.
- **LBL-13.** Kecuali `Gap` yang punya question (OWN-21), yang cukup satu baris
  pendek penanda tempat karena teks lengkapnya ada di question ber-id sama
  (§126): label mengungkap masalahnya lengkap di tempatnya, sehingga
  pembaca kode tidak perlu membuka tiket. Nomor tiket boleh dicantumkan
  sebagai rujukan tambahan bila perlu detail, tidak sebagai pengganti
  penjelasan.
- **LBL-14.** Alat memeriksa bentuk label, id ganda, dan rujukan yang
  menggantung.

### 7.4 Who writes labels

- **LBL-15.** Temuan reviewer di luar DoD ditulis sebagai code labels
  (REV-3, REV-13). Reviewer tidak membuat tiket.
- **LBL-16.** Temuan worker di luar tiketnya ditulis sebagai code labels.

### 7.5 Owner queue

- **LBL-17.** `Gap`, `Assumption`, dan `Recommendation` yang terbuka adalah
  owner queue, yang dijawab dengan `Decision`.
- **LBL-18.** Tiket dari utang lahir di milestone gate (MIL-16).

### 7.6 Business decisions during work

- **LBL-19.** Pertanyaan yang ditemukan di DoD stage dicatat sebagai question
  yang ditunjuk tiketnya (OWN-21, OWN-23) dan
  dibawa foreman ke owner, karena di tahap itu belum ada kode.
- **LBL-20.** Saat coding, untuk keputusan bisnis di dalam lingkup tiket,
  worker tidak berhenti menunggu owner: ia mengambil pilihan yang paling masuk
  akal, menuliskannya sebagai `Assumption` di kode, dan pekerjaan berlanjut.
  Alasannya: owner mungkin saja menyetujui pilihan itu, sehingga waktu tidak
  terbuang; token yang terbuang bila owner membatalkannya adalah risiko yang
  wajar.
- **LBL-21.** Kasus di luar Done when yang baru ditemukan saat coding tidak
  dibangun; ia mengikuti DOD-17 dan DOD-18.
- **LBL-22.** Jawaban owner yang menentukan kode ditulis worker sebagai
  `Decision` di tempat kode yang menjalankannya.
- **LBL-23.** Tiket yang memuat asumsi bisnis tidak ditahan: ia masuk main,
  lalu asumsinya dilaporkan ke owner.
- **LBL-24.** Bila owner tidak setuju, tiket baru dibuat untuk perbaikannya.
- **LBL-25.** Tiket tidak menunggu jawaban owner atas asumsinya; label
  `Assumption` menjaga asumsi itu tetap terlihat sampai dijawab.

## 8. Records

### 8.1 Ticket log

- **REC-1.** Setiap tiket punya log kejadian yang hanya ditambah.
- **REC-2.** Ticket log ditulis alat agent-tickets, bukan agent, terpisah dari
  berkas tiketnya.
- **REC-3.** Isinya: agent yang diutus beserta id-nya dan id sesi foreman,
  sidik jari seal ticket contract, setiap jalan tes beserta sidik jari isi dan
  hasilnya, putusan reviewer per review round, dan land.
- **REC-4.** Ticket log adalah sumber kebenaran untuk reuse agent, seal, dan
  hasil tes yang dipercaya reviewer.

**Alasan.** Keputusan yang bergantung pada catatan mesin butuh catatan yang
tidak bisa diubah agent.

### 8.2 Lessons

- **REC-5.** Lessons berasal dari worker yang pernah terjebak dan menemukan
  jalan keluarnya, ditulis dengan nada umum: polanya dan cara menghindarinya,
  bukan fakta sesaat seperti nomor port, nama berkas, atau keadaan lingkungan
  hari ini.
- **REC-6.** Yang bukan lessons tidak masuk: fakta tentang satu tempat kode
  ditulis sebagai komentar di kode itu; aturan proyek diusulkan ke `CLAUDE.md`
  lewat foreman kepada owner; keadaan sesaat tidak dicatat.
- **REC-7.** Lessons disimpan di berkas proyek `lessons.md`.
- **REC-8.** Berkas lessons punya batas jumlah (project settings, SET-2); bila
  penuh, analyst merapikannya: menggabungkan yang sejenis menjadi satu yang
  lebih umum, membuang yang tidak berlaku lagi, dan memindahkan yang ternyata
  fakta atau aturan ke tempatnya.

**Alasan.** Agent bisa diganti kapan saja; pengetahuan tinggal di berkas,
bukan di konteks agent. Pengetahuan tentang kode tinggal di kode, aturan tidak
tertulis di dua tempat, dan berkas lessons tetap kecil sehingga dibaca utuh.

### 8.3 Worker report

- **REC-9.** Worker menutup setiap kerjanya dengan satu baris status, ditambah
  paling banyak tiga baris catatan.
- **REC-10.** Statusnya menurut tahap:

| Tahap | Status |
|---|---|
| DoD stage | DoD diajukan, ada pertanyaan, berhenti karena prerequisite, atau minta dipecah |
| Work stage | Diserahkan, atau berhenti karena `Gap` uang, data, atau akses; tiket `fast`: diserahkan atau `NOT-DONE` (MODE-8) |
| Tahap mana pun, saat board dijeda | Berhenti karena jeda (`PAUSED`), dengan tempat ia berhenti (AGT-56) |

- **REC-11.** Worker report memberi tahu foreman langkah berikutnya.
  Rinciannya ada di tiket, log, dan kode, dan foreman membukanya hanya bila
  perlu.

**Alasan.** Setiap laporan menumpuk di konteks foreman, padahal semua
rinciannya sudah tersimpan di berkas.

## 9. Owner interaction

### 9.1 Foreman as the only link

- **OWN-1.** Foreman adalah satu-satunya agent yang berbicara dengan manusia.
- **OWN-2.** Pertanyaan, laporan, dan setiap gerbang sampai ke manusia lewat
  foreman.
- **OWN-3.** Agent lain tidak bertanya langsung ke owner atau klien.
- **OWN-4.** Ke arah sebaliknya, foreman menjelaskan kebutuhan owner kepada
  agent lain lewat brief yang efektif dan efisien.

**Alasan.** Satu pintu membuat pertanyaan bisa dikumpulkan dan digabung, dan
agent lain tetap bekerja dalam lingkupnya sendiri.

### 9.2 How questions are asked

- **OWN-5.** Satu pertanyaan per pesan, dalam prosa: mulai dari situasi dengan
  satu contoh nyata, lalu setiap pilihan dan akibatnya, lalu rekomendasi dan
  alasannya, lalu satu pertanyaan.
- **OWN-6.** Istilah didefinisikan saat pertama dipakai.
- **OWN-7.** Laporan tidak digabung dengan pertanyaan.
- **OWN-8.** Yang memblokir pekerjaan didahulukan.
- **OWN-9.** Jawaban dicatat dengan kata-kata owner.
- **OWN-19.** Berlaku untuk data sebelum §126 saja (tidak dimigrasi); pertanyaan
  baru mengikuti OWN-21 sampai OWN-27. Di `agt questions`, `Gap` yang ditanyakan di tiket
  (`--gap`) dan label `Gap`-nya adalah satu butir dengan satu id,
  id labelnya; menjawab dengan id label atau dengan `<id tiket> Q<n>`
  mencatat jawabannya di Questions tiket dan sebagai jawaban label (§113,
  §121).
- **OWN-20.** Butir yang menunggu owner tidak bernomor urut. Setiap butir
  dikenali dengan satu id stabil yang sama di viewer, `agt questions`,
  `agt answer`, serta pertanyaan dan reminder foreman: id question untuk
  question (id labelnya bila tentang `Gap`); id label untuk label kode;
  `<id tiket> Q<n>` untuk pertanyaan tiket dari sebelum §126 (n adalah nomornya di Questions tiket itu); id tiket
  untuk pilihan owner; id milestone untuk milestone gate. Foreman mengambil
  id hanya dari `agt questions`, tidak pernah menebak atau mendahuluinya,
  dan menerima jawaban owner yang menyebut id (§121).

### 9.2a Questions (§126)

- **OWN-21.** Setiap pertanyaan ke owner adalah satu question: satu berkas
  markdown di `.agent-tickets/questions/`, dengan id 6 karakter dari alfabet
  id label (question tentang sebuah `Gap` memakai id labelnya). Berkas itu
  satu-satunya rumah teks pertanyaan (situasi dengan contoh, pilihan dan
  akibatnya, rekomendasi) dan jawaban owner. Berkasnya ditulis alat
  (`agt question`, `agt answer`), tidak oleh subagent.
- **OWN-22.** Question masuk dari tiga pintu: foreman, dari obrolan dengan
  owner (owner menunda: "nanti dulu", "catat dulu"; langsung dicatat dengan
  `agt question new`, tanpa bertanya dulu); worker di DoD stage
  (`agt question new --ticket`); worker saat coding (dengan `--gap`, LIFE-T13). `Gap` yang sudah ada di kode
  dan belum pernah ditanyakan diberi question ber-id sama dengan
  `agt question new --gap <id>`.
- **OWN-23.** Questions di tiket hanya menunjuk: satu entri
  `- Q<n> [open] question <id>`; jawaban menutup setiap entri yang menunjuk
  ke question itu, tanpa menyalin kata-kata owner. `agt show` dan `agt brief`
  mencetak question yang ditunjuk bersama tiketnya. Di kode, `Gap`-nya satu
  baris pendek (LBL-13). Berkas question ada di main sejak ditanyakan, jadi
  owner membacanya lengkap walau label `Gap`-nya masih di worktree tiket.
- **OWN-24.** Question punya dua field: `answered` (tanggal, atau kosong) dan
  `ticket` (kosong: belum diputuskan; `none`: tidak perlu tiket; atau id-id
  tiket). Keadaannya dihitung dari keduanya: menunggu jawaban; sudah dijawab
  dan belum jadi tiket; selesai dengan tiket; selesai tanpa tiket. Question
  yang ditanyakan sebuah tiket lahir dengan tiket itu di `ticket`. Tiket yang
  di-cancel tidak memegang jawaban: bila tidak ada lagi tiketnya yang belum
  di-cancel, question yang sudah dijawab kembali ke "belum jadi tiket", dan
  menautkan tiket yang sudah di-cancel ditolak. Question yang belum dijawab
  dan hanya ditanyakan tiket-tiket yang di-cancel keluar dari daftar, kecuali
  yang dicatat dari obrolan atau yang `Gap`-nya masih ada di kode main. Entri
  tiket yang masih terbuka membuat question-nya tetap terdaftar dan bisa
  dijawab, apa pun isi berkasnya, juga bila berkasnya hilang.
- **OWN-25.** Urutan di `agt questions` dan tab Control: yang menahan
  pekerjaan; question lain yang menunggu jawaban; sudah dijawab dan belum jadi
  tiket; lalu to review (`Assumption`, `Recommendation`, `Gap` yang belum
  ditanyakan, milestone gate). `Gap` yang punya question muncul satu kali,
  sebagai question itu.
- **OWN-26.** Sesudah owner menjawab question yang belum punya tiket, foreman
  menawarkan dulu bila jawabannya berarti pekerjaan: jadi tiket sekarang atau
  nanti. Tidak ada tiket yang dibuat tanpa kata owner. Pilihannya dicatat
  dengan `agt question ticket <id> <tiket...>` atau
  `agt question ticket <id> none --words "..."`; "nanti" tidak dicatat, dan
  question itu tetap terlihat.
- **OWN-27.** Bila ada kodenya, sesudah dijawab `Gap` menjadi `Decision`
  seperti biasa (LBL-8, LBL-22).

**Alasan.** Sebelum §126 pertanyaan worker tertulis dua kali (tiket dan label)
dan pertanyaan tanpa tiket dan tanpa kode tidak punya rumah. Satu rumah
membuat satu tempat mencari, satu id, dan satu cara menjawab.

### 9.3 What may be asked

- **OWN-10.** Yang ditanyakan hanya yang bersumber dari keputusan
  agent-tickets:
  - question di `questions/`, dari obrolan maupun dari tiket (OWN-21);
  - tawaran menjadikan question yang sudah dijawab sebagai tiket, sekarang
    atau nanti (OWN-26);
  - pertanyaan DoD stage;
  - DoD yang belum disepakati setelah dua kali bolak-balik;
  - `Gap` uang/data/akses saat coding;
  - dua penolakan;
  - amend pada ticket contract yang sudah di-seal;
  - penghapusan reviewer;
  - tawaran full tests;
  - tawaran milestone untuk tiket baru (MIL-8);
  - usulan aturan ke `CLAUDE.md`;
  - milestone gate.
- **OWN-11.** Asumsi bisnis yang sudah masuk main dilaporkan.
- **OWN-12.** Pilihan teknis tidak ditanyakan.
- **OWN-13.** Foreman tidak pernah berhenti menjalankan pekerjaan lain demi
  menunggu jawaban.

### 9.4 Reminder

- **OWN-14.** Selama ada pertanyaan yang belum dijawab, setiap pesan foreman
  ditutup dengan reminder satu baris: jumlah dan id butir yang menahan
  pekerjaan, lalu jumlah question lain yang menunggu jawaban, jumlah yang
  sudah dijawab dan belum jadi tiket, dan jumlah yang untuk ditinjau (§121,
  §126); hitungan yang nol tidak disebut.

**Alasan.** Di terminal pertanyaan cepat tenggelam, dan pertanyaan yang tidak
terlihat tidak pernah dijawab.

### 9.5 Language

- **OWN-15.** Instruksi dan brief foreman ke subagent ditulis dalam bahasa
  Inggris.
- **OWN-16.** Kata-kata owner dan istilah bisnis dikutip apa adanya, tanpa
  diterjemahkan.
- **OWN-17.** Isi tiket, ticket record, dan code labels memakai bahasa proyek,
  yang ditetapkan sebagai project settings (SET-3).
- **OWN-18.** Laporan foreman ke owner memakai bahasa owner.

**Alasan.** Instruksi ke model paling hemat dan presisi dalam bahasa Inggris,
sedangkan maksud bisnis tidak boleh bergeser karena terjemahan.

## 10. Project settings

Hanya nilai yang disebut sebagai milik proyek. Kolom "Sebutan" mengutip cara
nilai itu disebut di aturannya.

| Id | Setting | Bawaan | Dipakai di | Sebutan |
|---|---|---|---|---|
| SET-1 | Context limit per peran, dalam token (`foreman_context_soft/_hard`, `worker_/reviewer_/analyst_context_max`), `cache_safe_idle_minutes`, `cold_retire_min_tokens` | 150.000 / 250.000 / 130.000 / 90.000 / 100.000 / 5 / 60.000 | AGT-45 sampai AGT-48 | "project settings, bawaan 60%"; diubah owner menjadi 80% dan jendela 1 juta (§114), lalu 50% (§120), lalu token per peran (token economy, 2026-12-16); foreman yang baru di-`/clear` sudah terukur sekitar 56k token dengan plugin termuat, jadi `foreman_context_soft` di bawah sekitar 80k membuatnya handoff berulang sampai pemutus sirkuit menghentikannya (kode memberi NOTE); `handoff_to` dihapus (keputusan owner 2026-12-18: gagasan "ping-pong" disederhanakan menjadi satu pane, AGT-45c); angka subagent diukur 2026-12-21 dari 641 transkrip (nukitu, chatbot-ai, agt-coba): cache subagent hidup 5 menit (bukan satu jam, jadi `cache_safe_idle_minutes` 55 menjadi 5), agent baru mulai di 17k (worker) / 7k (reviewer) / 8k (analyst) dan butuh tambahan 42-73k / 30-51k / 24-42k untuk mengenali pekerjaan, pertumbuhan 1,9k / 1,4k / 1,2k per turn, sehingga batas optimal biaya 110-155k / 75-105k / 63-88k (analyst: sampel tipis); worker 150k menjadi 130k, reviewer 150k menjadi 90k, analyst 150k menjadi 100k |
| SET-2 | Batas jumlah lessons di `lessons.md` | belum ditetapkan | REC-8 | "batas jumlah (project settings)" |
| SET-3 | Bahasa proyek (isi tiket, ticket record, code labels) | belum ditetapkan | OWN-17 | "ditetapkan sebagai project settings" |
| SET-4 | Sensitive paths | belum ditetapkan; contoh jenisnya: uang, login, hak akses, data yang tidak bisa dipulihkan | REV-17, REV-18, DOD-29 | Disebut "ditetapkan proyek", tidak disebut "project settings" |
| SET-5 | Ambang waktu fast tests | belum ditetapkan | TEST-1 | Disebut "ambang waktu proyek", tidak disebut "project settings" |
| SET-7 | Mode pemeriksaan (`mode`: `fast`, `balanced`, `safe`) | `safe` | MODE-1 sampai MODE-14 | Keputusan owner, 2026-12-26; `fast` dirancang ulang 2026-12-27 |
| SET-8 | Backend masih mock (`prototype`) | `false` | MODE-9 | Keputusan owner, 2026-12-26 |
| SET-9 | Tahap yang sedang berjalan (`current_stage`), satu kalimat | kosong | MIL-19 | Keputusan owner, 2026-12-26 |
| SET-10 | Butir tetap tiket `fast` (`fast_done_when`, daftar; `fast_out_of_scope`) | bawaan alat: Bahasa Indonesia bila `language` itu, selain itu Inggris; tidak ditulis `agt init` | MODE-2 | Kedua butirnya keputusan owner, 2026-12-27; setting ini dan bunyi Out of scope pilihan pembangun, belum ditinjau owner |
| SET-11 | Batas konteks worker `fast` untuk mendapat tiket berikutnya di kelompoknya, dalam token (`fast_worker_context_max`) | 90.000; tidak ditulis `agt init` | MODE-15 | Sekitar 90 ribu, keputusan owner |
| SET-6 | Model per peran (`models`; hanya alias `sonnet`, `opus`, `haiku`, `fable`) | foreman `sonnet`, worker `sonnet`, worker_escalated `opus`, reviewer `opus`, analyst `opus` | AGT-48a | Keputusan owner, token economy 2026-12-16 |

## 11. Open items

Hal berikut belum diputuskan. Spesifikasi ini tidak menetapkannya.

### 11.1 Undecided

| Id | Hal | Keterangan |
|---|---|---|
| OPEN-1 | Field frontmatter tiket | Selain field milestone (MIL-5), field frontmatter belum diputuskan |
| OPEN-2 | State machine dan loop penggerak | Bentuk mesin keadaan yang menggerakkan tiket |
| OPEN-3 | Pencatatan agent otomatis oleh hook | |
| OPEN-4 | Penjaga peran mekanis | AGT-33 menyatakan hak perintah worker dijaga secara mekanis; bentuk penjaganya belum diputuskan |
| OPEN-5 | Kunci tes dan jalan tes | |
| OPEN-6 | Tes sebagai proses tersendiri dengan viewer sendiri | |
| OPEN-7 | Viewer | Termasuk tiket `todo` terkelompok per milestone, dan daftar pertanyaan owner yang belum dijawab, setiap butir dengan id-nya (§121) |
| OPEN-8 | Owner settings | Pengaturan yang ditanyakan ke owner, terpisah dari project settings |
| OPEN-9 | Tiket yang berbagi berkas | Apakah dipecah atau tidak |
| OPEN-10 | Bentuk ready | Folder status sendiri, atau tanda di `todo` (TKT-17) |
| OPEN-11 | Tempat worker membaca kode di DoD stage | Dari mana, dan apakah butuh worktree |
| OPEN-12 | Subagent meringkas dirinya sendiri saat konteks penuh | Belum dibuktikan dengan mencoba |
| OPEN-13 | Worker reuse setelah sesi foreman berakhir | Dijawab 2026-12-18 (uji coba agt-coba): tidak ada reuse lintas sesi foreman; `resume` gagal dengan "No transcript found for agent ID" (AGT-45) |
| OPEN-14 | Worker berkonsultasi langsung dengan analyst | Ditunda owner |
| OPEN-15 | Handoff antar analyst | Ditunda owner; analyst tidak bergantung pada sesi (Alasan di bagian 2.2) |

### 11.2 Silent or unclear in the rules

| Id | Hal | Keterangan |
|---|---|---|
| OPEN-16 | Nilai batas jumlah pekerjaan bersamaan | AGT-11 dan LIFE-2 menyebut batasnya dipegang foreman; angkanya, dan apakah ia project settings, tidak disebut |
| OPEN-17 | Batas jumlah berkas light ticket | DOD-29 menyebut "batas jumlah berkas" tanpa nilai, dan tidak menyebut siapa yang menetapkannya atau apakah ia project settings |
| OPEN-18 | Status tiket yang kembali ke worker | Sesudah penolakan reviewer (LIFE-T15), land yang gagal (LIFE-T20), atau amend (LIFE-T22), status tujuannya tidak disebut |
| OPEN-19 | Penulis bagian Review dan jawaban owner di Questions | AGT-32 mengizinkan worker menulis ticket record; reviewer tidak mengubah apa pun selain menambah label (AGT-37); siapa menulis putusan di bagian Review dan siapa mencatat jawaban owner di Questions tidak disebut |
| OPEN-20 | Cakupan seal atas Title dan Background | DOD-22 menyebut "seluruh ticket contract" tetapi hanya mendaftar Request, How to reproduce, Done when, dan Out of scope; TKT-5 juga memuat Title dan Background |
| OPEN-21 | DoD light ticket yang dinaikkan ditolak | Bila reviewer yang ditugaskan saat land (DOD-29) menilai DoD terlalu kosong atau terlalu penuh, jalan kembalinya tidak disebut |
| OPEN-22 | Milestone yang sedang berjalan dan milestone berikutnya | Cara menentukan keduanya (MIL-7, MIL-8), dan siapa yang boleh memindah tiket antar milestone (MIL-11), tidak disebut |
| OPEN-23 | `Decision` pada kode usang | LBL-9 menyatakan `Decision` tidak pernah dihapus; LBL-12 menyatakan kode usang dihapus bersama labelnya |
| OPEN-24 | Bentuk label utang yang diterima | Bentuk label untuk butir yang diterima sebagai `TechDebt` setelah dua penolakan (REV-21 pilihan c), dan untuk utang yang diterima permanen di milestone gate (MIL-14), tidak disebut |
| OPEN-25 | Tiket yang diterima apa adanya | Sesudah owner memilih "diterima apa adanya dengan `TechDebt`" setelah dua penolakan (REV-21 pilihan c), apakah tiket menjadi bertanda lolos dan land tidak disebut |
| OPEN-26 | Langkah sesudah tiket dibawa ke owner | Transisi lanjutan sesudah LIFE-T9 (DoD belum disepakati) dan LIFE-T16 (dua penolakan) tidak disebut |
| OPEN-27 | Tiket hasil pemecahan | Diputuskan §124: tiket hasil pemecahan lahir di `todo` dengan milestone tiket asalnya (MIL-18) |
| OPEN-28 | Jalan tes yang dicatat | REC-3 menyebut setiap jalan tes dicatat; keputusan tentang ulangan tes yang gagal menyebut hanya jalan lengkap yang dicatat dan dipercaya. Apakah ulangan selama memperbaiki juga masuk ticket log tidak tegas |
