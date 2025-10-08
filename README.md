# fendermoney

Aplikasi web sederhana untuk mencatet pemasukan/pengeluaran, ringkasan saldo, dan grafik kategori. Data disimpan secara lokal di browser (localStorage).

## Fitur

- Tambah, edit, hapus transaksi
- Ringkasan saldo: pemasukan, pengeluaran, saldo total
- Filter, cari, dan urutkan transaksi
- Ekspor/Impor data ke/dari file JSON
- Grafik batang pengeluaran per kategori (kanvas, tanpa library)
- Desain responsif dan gelap (dark theme)

## Cara Menjalankan

1. Buka file `index.html` langsung di browser, atau
2. Jalankan server static (opsional):

   - Python: `python -m http.server 8080`
   - Node: `npx serve .`

dan buka `http://localhost:8080` (atau port sesuai perintah yang Anda gunakan).

## Catatan Data

- Data akan disimpan di `localStorage` dengan key `fendermoney:data`.
- Menghapus cache situs/browser dapat menghapus data. Gunakan fitur ekspor untuk membuat cadangan.
