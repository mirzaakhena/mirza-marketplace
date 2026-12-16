# Transkrip percakapan 16 Desember 2026, diringkas

Sesi "Skeleto guideline frontend development", antara pemilik dan Claude. Bukan kata per kata: yang dicatat pertanyaan, temuan, angka, dan keputusan. Kutipan dalam tanda petik adalah kata-kata pemilik.

## 1. Pertanyaan pembuka

Pemilik: alurnya punya dua jalur yang ingin diparalelkan (frontend + controller, dan use case + gateway + entity), tetapi Request dan Response pada controller ternyata harus stabil dulu, termasuk bentuk error. Kalau frontend sudah memisahkan tampilan, logic, dan data, bukankah bentuk itu sudah jelas? Dan bagaimana best practice frontend yang tidak terikat framework?

Jawaban Claude, dengan bukti dari Nukitu:
- Pemisahan memberi tahu data apa, belum bentuk persisnya. Contoh Saldo Mitra: layar minta `dayLabel: "Kemarin"`, `status: "Diajukan"`, error `{code, field, fill}`; hasil modeler punya `at: string`, `stage: "Requested"`, error tanpa `field` dan `fill`.
- `skeleto-express` secara default menjawab penolakan dengan `{ message }`, jadi `code` pun tidak sampai ke layar.
- Model: View, screen logic, port (kontrak), adapter mock atau HTTP.
- Yang harus selesai sebelum paralel hanya kontraknya.

## 2. "Modeler belum punya reviewer"

Pemilik: hasil modeler idealnya sudah cocok dengan frontend, termasuk semua response sukses dan error. Modeler butuh reviewer. Di backend satuannya use case; di frontend apa? Perlu label di frontend, atau agent pelabel? Zero documentation external file. Semua wording di frontend, dengan satu mapping.

Temuan dan kesimpulan:
- Frontend Nukitu punya 206 kode error dengan kalimat; hanya 33 yang muncul di `src/` hasil modeler. Kode penarikan: 11 di frontend, 0 di `src/`. `modeler.md` memang tidak pernah menyuruh mengambilnya.
- Satuannya bukan screen, form, submit, atau button, melainkan satu method interface backend = satu use case.
- Label di frontend dan agent pelabel tidak diperlukan.

## 3. Rancangan pilot

Pemilik: uji di satu area saja, dua subagent menyamar sebagai modeler plus tugas mengambil daftar penolakan, plus reviewer, di folder temp. "inti dari ini semua adalah saya ingin mendapatkan bentuk frontend yang mudah dibaca oleh modeler. sehingga ada spesifikasi khusus pada frontend. Selain itu, kita juga bisa membuat modeler yang lebih baik dan membuat agent review khusus untuk masalah ini."

Temuan sebelum pilot: wording error di Nukitu sudah siap, wording sukses belum. Kalimat riwayat Saldo disusun di dalam mock, sehingga kebutuhan data (judul pekerjaan, jam, tarif) tersembunyi dari modeler.

## 4. Pilot baseline

Rincian di [04-pilot-payout.md](04-pilot-payout.md).
- Kedua modeler mendapat daftar penolakan lengkap dan identik, dan tersandung di tempat yang sama.
- Yang lolos: layar tidak pernah refresh (A), entity tanpa field `status` (B), mode Admin "lihat sebagai Mitra" (A dan B).
- Reviewer menangkapnya, karena membaca dari layar ke interface.
- Lahir tiga draft: sembilan aturan FE, perubahan modeler, agent reviewer.

## 5. Uji balik

Rincian di [06-uji-balik.md](06-uji-balik.md).
- Frontend payout dirapikan dalam 23 menit, 1992/1992 tes hijau.
- Dengan `modeler.md` dan brief yang sama persis: "lihat sebagai Mitra" naik dari 0/2 ke 2/2, `status` tersimpan dari 1/2 ke 2/2.
- Sisa temuan terbelah: satu salah Skeleto (`BusinessError`), beberapa salah modeler, dua aturan FE perlu diubah. FE-9 tidak bekerja.
- Satu layar sempat menampilkan `processing` walau typecheck dan semua tes hijau, jadi membandingkan layar di browser wajib.

## 6. Totalitas

Claude menyarankan merapikan per area menjelang backend area itu. Pemilik: "Kalau saya sebenarnya lebih senang kalau kita bisa 'bersihkan' dulu semua bagian frontend. Saya ingin totalitas."

Tahap yang disepakati:
1. selesaikan payout + uji balik (selesai)
2. perbaiki aturan FE, jadikan skill (selesai, `skeleto/skills/frontend/SKILL.md`)
3. fondasi bersama, satu agent
4. semua area, 3-4 agent paralel per gelombang
5. sapuan antar area
6. pemilik mencoba ketiga aplikasinya

## 7. Keputusan penutup dan penyerahan

Claude mengajukan dua keputusan: (1) aturan FE sesuai kolom usul di 06-uji-balik.md, (2) menambah `code`, `field`, `fill` ke `BusinessError`. Jawaban pemilik: "1. setuju 2. boleh".

Lalu pemilik, sebelum tidur, menulis:

> Saya ngantuk ingin tidur dulu. Bisakah bagian "Perbaiki aturan FE, jadikan skill" kamu lakukan sendiri (tanpa saya)?
>
> yang saya ingin kamu lakukan adalah :
> - buat skill untuk FE disesi ini sampai selesai (tahap 2)
> - hubungi sesi `nukitu-214201`, itu adalah sesi baru yang masih kosong.
> - pekerjaan selanjutnya dimulai dari sana.
> - buat branch baru untuk nukitu
> - selanjutnya jalankan tahap 3, 4, 5, 6
>
> mulai dari tahap 3, di nukitu kerjakan dengan agent-tickets
>
> Saya juga sudah menyiapkan empat sesi lagi untuk estafet pekerjaan jika perlu handoff yaitu `nukitu-214202`, `nukitu-214203`, `nukitu-214204`, `nukitu-214205`
>
> Kelima agent itu tidak saling kenal jadi informasi estafet ini seharusnya mereka tahu nantinya.

## Cara kerja yang pemilik sukai, terlihat sepanjang sesi

- Bicara dalam bahasa Indonesia, hangat, sapaan "kamu". Penjelasan dengan contoh nyata dari kodenya sendiri, tabel, dan diagram kecil.
- Ia senang membahas dulu sebelum hal besar diputuskan, dan menguji gagasan dengan pilot kecil yang terisolasi.
- Ia memilih totalitas untuk kebersihan fondasi, walau lebih lama.
