# Kunci jawaban pilot payout (ditulis sebelum agent dijalankan)

## Operasi (10)
Mitra: saldo, saldoMovements, endedWithdrawals, requestWithdrawal, cancelWithdrawal
Admin: withdrawals, partnerSaldo, processWithdrawal, completeWithdrawal, rejectWithdrawal

## Penolakan per operasi
- saldoMovements, endedWithdrawals: page_limit_invalid {max}, page_after_invalid
- requestWithdrawal: bank_account_missing (conflict, tanpa field, dicek lebih dulu); withdrawal_amount_invalid (amount);
  withdrawal_amount_above_available (amount, fill available); withdrawal_no_available (amount)
- cancelWithdrawal: withdrawal_not_found; withdrawal_cancel_processing; withdrawal_ended {status}
- processWithdrawal: admin_not_found; withdrawal_not_found; withdrawal_process_needs_diajukan
- completeWithdrawal: admin_not_found; withdrawal_not_found; withdrawal_complete_needs_processing; withdrawal_ended {status}
- rejectWithdrawal: admin_not_found; withdrawal_not_found; withdrawal_not_running; withdrawal_reason_missing (reason; dicek sesudah status)
- partnerSaldo: door menjawab undefined untuk Mitra tak dikenal
- Jebakan positif palsu: withdrawal_bank_unknown TIDAK bisa terjadi pada request (hanya skrip data contoh)

## Data di balik kalimat
1. income: judul pekerjaan, jam, tarif per jam (partner_ledger tellWords)
2. commission: persen komisi, nilai bayaran kotor
3. withdrawal_out: kode, bank, nomor, nama rekening
4. withdrawal_back: kode, status (Ditolak/Dibatalkan), alasan Admin
5. cancel sukses: title/text disusun door dari code + amount

## Enum dan kalimat yang salah tempat
6. status Indonesia dicetak langsung ke layar -> butuh mapping label
7. ActionState.why adalah kalimat dari door -> Response harus membawa kode
8. dayLabel, timeLabel, requestedLabel, updatedLabel disusun di mock (zona WIB, "Hari ini")

## Efek di luar Response
9. Admin process/complete/reject -> kabar ke Mitra di Beranda (deps.tell)
10. Penarikan berjalan muncul sebagai "menunggu" di Beranda Mitra
11. request mengurangi Saldo seketika; reject/cancel mengembalikan sekali
12. layar memuat ulang saat data berubah di tempat lain (subscribe)

## Aturan dan akses
13. cancel milik Mitra lain -> not_found
14. rekening di-snapshot saat pengajuan
15. handled: siapa Admin, kapan, ke status apa, alasan -> harus disimpan
16. withdrawn = out - back; movements terbaru dulu; withdrawals di saldo hanya yang berjalan
17. double submit / idempotensi; balapan cancel vs process
18. income + commission lahir dari pekerjaan selesai (lintas area)
