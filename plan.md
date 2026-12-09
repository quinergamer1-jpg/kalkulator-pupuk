# Rencana Penyempurnaan Kalkulator dan Catatan Aplikasi

## Tujuan

Memisahkan perencanaan/estimasi dari pencatatan pemakaian aktual. Pengguna dapat menghitung kebutuhan dan biaya sebelum bekerja, mengoreksi angka berdasarkan keadaan lapangan, lalu hanya mengirim pemakaian yang dikonfirmasi ke Google Sheets.

## Aturan yang disepakati

- Kalkulator formula pupuk yang ada tetap dipertahankan.
- Formula dan kalkulator Spray menghasilkan **rencana/estimasi**, bukan aktivitas aktual.
- Catat Aplikasi menjadi tempat meninjau dan mengubah rencana menjadi **angka aktual**. Hanya konfirmasi aktivitas yang membuat catatan aktual untuk Sheet.
- Nilai rencana dan aktual disimpan terpisah. Selisih tidak ditolak; aplikasi mencatat kenyataan dan tidak mengubah formula asal.
- Spray, Kocor, dan Tabur memiliki formulir dan perhitungan yang berbeda.
- Dosis berasal dari label produk atau masukan pengguna. Aplikasi menghitung, bukan merekomendasikan dosis atau kompatibilitas.
- Harga Master Produk dapat diperbarui dari Sheet/aplikasi. Harga yang digunakan dan biaya aktual menjadi snapshot agar riwayat tidak berubah saat harga master diperbarui.
- Skenario yang belum dikonfirmasi tidak masuk sebagai aktivitas aktual. Kalkulator Spray dapat mengekspor skenario sebagai gambar/CSV.
- Data aktivitas tetap disimpan lokal saat offline dan disinkronkan tanpa membuat duplikat saat koneksi tersedia.

## Alur yang dituju

1. Pengguna membuat formula atau skenario pada kalkulator yang sesuai.
2. Kalkulator menampilkan total air/luas, kebutuhan produk, biaya total, dan metrik satuan yang relevan.
3. Rencana dapat diteruskan ke Catat Aplikasi sebagai draf.
4. Pengguna mengisi lahan dan tanggal, lalu mengoreksi jumlah aktual per produk/batch.
5. Setelah dikonfirmasi, aplikasi menyimpan aktual secara lokal dan menyinkronkannya ke Sheet.

Kalkulator Spray tidak mewajibkan nama lahan. Label skenario boleh diisi untuk gambar/CSV. Lahan dan tanggal diisi pada Catat Aplikasi.

## Tahapan pekerjaan

### 1. Tetapkan model data rencana dan aktual

- [x] Perbarui PRD agar mencakup skenario Spray mandiri, rencana vs aktual, dan penggunaan formula sebagai acuan untuk ketiga metode.
- [x] Definisikan data rencana per produk: dosis, satuan, basis dosis, air/luas/titik acuan, jumlah estimasi, dan estimasi biaya.
- [x] Definisikan data aktual per batch: jumlah produk yang benar-benar digunakan, air/luas aktual bila berlaku, harga snapshot, dan biaya aktual.
- [x] Pertahankan kompatibilitas dengan data aktivitas lama yang belum mempunyai nilai rencana.

### 2. Buat Kalkulator Spray untuk skenario lapangan

- [x] Buat tampilan kalkulator tersendiri, berbeda dari formulir Catat Aplikasi.
- [x] Sediakan jumlah tanaman dan pilihan cara menentukan air: air per tanaman atau total air. Dukung ukuran tangki dan jumlah tangki bila pengguna meracik per tangki.
- [x] Dukung beberapa produk dalam satu skenario, dosis per liter atau per tangki, satuan produk, ukuran kemasan, dan harga.
- [x] Hitung kebutuhan total tiap produk, total biaya produk, biaya per liter, dan biaya per tanaman jika jumlah tanaman tersedia.
- [x] Tampilkan bahwa biaya yang dihitung adalah biaya produk; biaya tenaga kerja/BBM hanya dihitung jika ada input khusus untuk itu.
- [x] Sediakan ekspor gambar dan CSV; ekspor tidak membuat aktivitas aktual.
- [x] Ambil katalog dan harga dari Master Produk; gunakan cache terakhir saat offline dan jelaskan bila harga belum tersedia.

### 3. Bedakan formulir aktivitas berdasarkan metode

- [x] **Spray:** terima draf dari Kalkulator Spray; isi lahan/tanggal dan koreksi air, produk, jumlah tangki, serta jumlah aktual sebelum konfirmasi.
- [x] **Kocor:** terima formula sebagai rencana; tampilkan rencana dan jumlah aktual secara terpisah serta izinkan koreksi produk/air.
- [x] **Tabur:** terima racikan sebagai acuan komposisi. Sebar/pupuk dasar mendukung basis luas; tugal mendukung basis jumlah lubang/titik. Tetap izinkan jumlah aktual langsung bila pengguna tidak memakai hitungan acuan.
- [x] Pastikan Tabur tidak menampilkan kolom air/tangki, dan tiap metode hanya menampilkan input serta ringkasan yang relevan.
- [x] Dukung beberapa batch dalam satu sesi, termasuk produk dan jumlah yang berbeda antar-batch.

### 4. Siapkan sinkronisasi Google Sheets

- [x] Lengkapi `Code.gs` sebagai jembatan untuk membaca/memperbarui Master Produk serta mengirim dan mengambil aktivitas.
- [x] Catat satu baris per produk per batch di Sheet Aktivitas, dengan nilai rencana, aktual, selisih, biaya snapshot, lahan, tanggal, dan metode.
- [x] Sediakan Ringkasan Sesi dan rekap per lahan/produk yang memakai nilai aktual untuk biaya dan pemakaian.
- [x] Pastikan perubahan harga master tidak mengubah biaya aktivitas lama.
- [x] Pastikan retry sinkronisasi tidak menggandakan aktivitas; tampilkan status gagal atau konflik secara jelas.
- [x] Sertakan petunjuk pemasangan, konfigurasi PIN/URL, dan deployment Web App.
- [x] Uji bentuk laporan dan produk master dengan mock Apps Script.
- [ ] Uji koneksi nyata setelah Web App dideploy ke Sheet pengguna dan URL/PIN tersedia.

### 5. Validasi sebelum dinyatakan selesai

- [x] Kalkulator Spray menghitung total air, produk, biaya, biaya/liter, dan biaya/tanaman dengan benar; kosongnya jumlah tanaman tidak menghalangi estimasi lain.
- [x] Ekspor gambar/CSV menampilkan skenario, jumlah, satuan, dan biaya tanpa mencatatnya sebagai aktivitas.
- [x] Draf formula Spray/Kocor/Tabur dapat diedit; nilai rencana tetap tersimpan saat nilai aktual dikoreksi.
- [x] Konfirmasi aktivitas menyimpan nilai aktual; batch tambahan boleh mempunyai produk dan takaran berbeda.
- [x] Harga katalog offline dapat dipakai untuk produk baru tertunda; biaya gabungan yang tidak lengkap ditandai, bukan disajikan sebagai total penuh.
- [x] Uji sinkronisasi Apps Script dengan mock.
- [ ] Uji Sheet nyata setelah URL/PIN dideploy.
- [x] Jalankan pemeriksaan sintaks, tes terarah, dan `git diff --check`.

## Batasan dan catatan

- Prototipe `foliar_aplikasi_v8.html` tidak disertakan; pola kalkulator yang relevan sudah diimplementasikan pada halaman Kalkulator Spray. Integrasi Supabase/inventaris prototipe tidak digunakan.
- Skenario yang belum diaplikasikan tidak dicampur ke laporan pemakaian aktual. Jika kelak perlu menyimpan skenario di Sheet, buat pemisahan eksplisit dari tabel aktivitas.
- Aplikasi belum terhubung ke Sheet sungguhan sampai Apps Script dideploy dan konfigurasi aplikasi diisi.
