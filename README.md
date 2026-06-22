# Teman Kerja - Inventory dan Penjualan

Aplikasi web inventory dan penjualan untuk usaha minuman kopi **Teman Kerja**. Dibuat dengan React, Supabase, dan Tailwind CSS.

## Fitur

- Dashboard omzet, laba, margin, nilai stok, dan stok menipis.
- Master bahan baku dengan stok, satuan, minimal stok, dan harga rata-rata.
- Master produk dengan harga jual dan HPP otomatis.
- Resep produk untuk menghitung HPP dan batas produksi.
- Pembelian bahan baku yang otomatis menambah stok dan memperbarui harga rata-rata.
- Penjualan dengan keranjang, validasi stok, HPP otomatis, dan pengurangan stok berdasarkan resep.
- Laporan omzet dan laba per periode, per produk, dan per transaksi.
- Mode lokal langsung jalan, serta sinkronisasi Supabase jika kredensial disediakan.

## Menjalankan aplikasi

```bash
pnpm install
pnpm dev
```

Buka alamat lokal yang ditampilkan oleh Vite.

## Menghubungkan Supabase

1. Buat project Supabase.
2. Jalankan SQL di `supabase/schema.sql` lewat SQL Editor Supabase.
3. Salin `.env.example` menjadi `.env`.
4. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
5. Jalankan ulang aplikasi.

Tanpa `.env`, aplikasi tetap bisa dipakai dalam mode demo lokal menggunakan `localStorage`.

## Catatan produksi

Skema Supabase di proyek ini memakai satu tabel workspace berbasis JSON agar MVP cepat dicoba. Untuk operasional multi-cabang atau multi-user, pisahkan data ke tabel bahan baku, produk, resep, pembelian, dan penjualan dengan autentikasi pengguna serta row level security per akun.
