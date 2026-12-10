# PRD: Kalkulator dan Catatan Aktivitas Pertanian

Status: Aturan produk untuk implementasi lapangan

## Tujuan

Mempertahankan kalkulator formula/racikan pupuk, lalu menjadikan hasil racikan dan pemakaian aktual sebagai catatan aktivitas per lahan. Aplikasi harus mudah dipakai di lapangan, tetap menyimpan data saat offline, mengambil Master Produk dan harga terbaru dari Google Sheets saat online, serta mencatat pemakaian dan biaya dengan konsisten.

## Prinsip produk

- Kalkulator Formula dan Kalkulator Spray dipakai untuk membuat rencana/estimasi. Keduanya tidak membuat catatan aktivitas aktual.
- Catat Aplikasi menampilkan rencana sebagai acuan yang dapat dikoreksi. Hanya angka aktual yang dikonfirmasi pengguna menjadi aktivitas.
- Tiga alur aktivitas: **Spray**, **Kocor**, dan **Tabur**. Tugal dan pupuk dasar adalah teknik Tabur, bukan alur terpisah.
- Setiap alur memiliki formulir dan perhitungan yang berbeda. Tabur tidak memiliki input volume air atau pengulangan tangki.
- Rencana dan aktual disimpan terpisah agar selisih dapat dianalisis; pengguna boleh mencatat aktual yang lebih banyak, sama, atau lebih sedikit dari rencana.
- Aplikasi tidak merekomendasikan dosis, interval, atau kompatibilitas produk. Angka berasal dari formula, label produk, atau input pengguna.
- Master Produk di Sheet adalah sumber harga terbaru. Harga, ukuran kemasan, dan biaya disalin sebagai snapshot ke aktivitas saat dikonfirmasi; perubahan harga berikutnya tidak mengubah riwayat biaya.
- Catatan dan Master Produk memiliki salinan lokal agar aplikasi dapat digunakan offline. Perubahan master saat offline masuk antrean sinkronisasi.
- Tidak ada panggilan AI otomatis. Data disusun agar pengguna dapat menyalin atau mengekspor rekap untuk dianalisis sendiri.

## Modul dan alur lapangan

### Kalkulator Formula/Racikan

Alur formula dan biaya yang ada tetap dipertahankan. Formula dapat diteruskan ke Catat Aplikasi sebagai rencana Kocor atau komposisi acuan Tabur. Rencana formula, takaran, dan estimasi tidak pernah dianggap sebagai pemakaian aktual tanpa konfirmasi di Catat Aplikasi.

### Kalkulator Spray Skenario

Kalkulator Spray adalah alat simulasi mandiri dan tidak mewajibkan nama lahan. Pengguna dapat memberi label skenario untuk gambar/CSV. Isian meliputi jumlah tanaman, basis kebutuhan air (air per tanaman, total air, atau ukuran tangki dan jumlah tangki), serta beberapa produk dengan dosis per liter atau per tangki. Kalkulator menampilkan total air, kebutuhan tiap produk, total biaya produk, biaya produk per liter, dan biaya produk per tanaman bila jumlah tanaman tersedia. Skenario dapat diteruskan ke Catat Aplikasi sebagai draf atau diekspor tanpa membuat aktivitas.

### Spray

1. Teruskan skenario dari Kalkulator Spray atau isi rencana langsung di Catat Aplikasi.
2. Isi lahan, tanggal, jumlah tanaman terlayani, dan air aktual.
3. Tinjau rencana produk/dosis, lalu koreksi jumlah produk dan air menjadi angka aktual.
4. Lihat biaya total aktual, biaya produk per liter, biaya produk per tanaman, dan pemakaian per tanaman sebelum konfirmasi.
5. Setelah dikonfirmasi, catatan menyimpan rencana dan aktual. Biaya memakai jumlah aktual dan snapshot harga kemasan.
6. Untuk batch Spray pada lahan dan produk yang sama, Sheet menghitung jarak hari dari aktivitas Spray sebelumnya. Aplikasi tidak menetapkan jadwal atau dosis yang disarankan.

### Kocor

1. Pilih lahan dan tanggal, lalu pilih Kocor.
2. Teruskan formula sebagai rencana atau masukkan rencana produk/air secara langsung.
3. Koreksi volume air dan jumlah aktual tiap produk; jumlah tanaman opsional.
4. Tinjau biaya aktual total dan biaya per liter/tanaman bila datanya tersedia, lalu konfirmasi.

### Tabur

1. Pilih lahan dan tanggal, lalu pilih Tabur.
2. Pilih teknik: sebar, tugal/lubang, atau pupuk dasar.
3. Gunakan formula sebagai komposisi acuan bila ada. Sebar/pupuk dasar dapat dihitung dengan luas dan dosis acuan per luas; tugal dapat dihitung dengan jumlah lubang/titik dan dosis acuan per titik. Pengguna juga dapat langsung mengisi jumlah aktual.
4. Koreksi jumlah aktual tiap produk; tidak ada kolom air atau pengulangan tangki.
5. Tinjau total biaya dan biaya per luas/tanaman/titik bila data tersedia, lalu konfirmasi pemakaian.

### Batch dan sesi

- Satu sesi berisi satu lahan, tanggal, metode, dan beberapa batch dari aktivitas yang sama.
- **Racik lagi** menambah batch; produk dan jumlah dapat berbeda.
- Jumlah tanaman terlayani adalah jumlah unik untuk sesi tersebut, bukan jumlah tanaman dikalikan jumlah batch.
- Pengguna boleh membiarkan jumlah tanaman kosong; aplikasi tetap menyimpan pemakaian, tetapi tidak menampilkan biaya per tanaman.
- Rencana setiap batch disimpan sebagai snapshot terpisah dari air dan jumlah produk aktual yang dikonfirmasi.

## Master Produk dan harga

- Tidak ada daftar pestisida atau harga buatan di kode. Master Produk dapat dimulai kosong; produk dapat dimasukkan di Sheet atau ditambahkan lewat aplikasi.
- Field produk dapat memilih item dari cache Master Produk dan riwayat lokal, atau menerima nama baru.
- Master mencakup nama, kategori, satuan default, ukuran kemasan, harga kemasan, dan status aktif.
- Harga yang dipakai untuk menghitung aktivitas adalah harga master yang tersimpan di perangkat pada saat itu.
- Edit Master Produk di aplikasi disimpan lokal dan dikirim ke Sheet saat online. Perubahan langsung di Sheet masuk ke aplikasi pada sinkronisasi berikutnya.
- Saat offline, gunakan harga cache terakhir; sinkronisasi berikutnya memperbarui harga untuk pemakaian selanjutnya saja.
- Konflik harga harus dilaporkan, bukan ditimpa diam-diam. Harga snapshot dalam aktivitas lama tidak berubah.
- Jika ada produk tanpa harga, biaya item yang diketahui tetap ditampilkan, tetapi total dan metrik biaya gabungan ditandai belum lengkap/tidak dihitung sebagai nilai penuh.

## Data yang dicatat

### Sesi

ID, label lahan, tanggal, metode, teknik Tabur (bila berlaku), jumlah tanaman terlayani (bila diketahui), catatan, waktu perubahan, dan status sinkronisasi.

### Batch dan detail produk

ID batch, metode, jumlah pengulangan atau basis luas/titik bila berlaku, rencana air dan produk, jumlah air dan produk aktual, satuan, dosis/basis acuan, ukuran/harga kemasan, estimasi biaya, biaya aktual produk, selisih rencana-aktual, serta waktu konfirmasi.

## Google Sheets

Apps Script menjadi jembatan aplikasi dengan spreadsheet milik pengguna. Rancangan tab:

- **_data** — data kanonis untuk sinkronisasi.
- **Master Produk** — sumber harga dan nilai awal produk.
- **Aktivitas** — satu baris per produk per batch, termasuk lahan, tanggal, metode/teknik, rencana dan aktual, selisih, snapshot biaya, biaya per liter/tanaman/luas bila berlaku, dan interval Spray sebelumnya.
- **Ringkasan Sesi** — total batch, rencana dan aktual air/produk, tanaman/luas, biaya aktual, biaya per liter/tanaman, serta catatan.
- **Rekap Lahan** — total pemakaian dan biaya per lahan/periode/metode.
- **Rekap Produk** — total pemakaian dan biaya per produk/periode/lahan.

Google Sheet belum dianggap terhubung sampai Web App Apps Script dideploy dan URL/PIN yang benar disimpan di aplikasi. Sinkronisasi harus idempoten, menunjukkan gagal/konflik secara eksplisit, dan tidak menimpa harga snapshot aktivitas.

### Pemasangan Web App

1. Buat atau buka spreadsheet tujuan, lalu pilih **Extensions → Apps Script**.
2. Salin seluruh isi `Code.gs` ke editor Apps Script dan simpan. Muat ulang spreadsheet, lalu gunakan menu **Clipsmart → Atur PIN sinkronisasi** untuk membuat PIN minimal 8 karakter.
3. Pilih **Deploy → New deployment → Web app**. Jalankan sebagai akun pemilik spreadsheet dan pilih tingkat akses yang memungkinkan aplikasi mengirim permintaan. Untuk aplikasi statis tanpa login Google, akses anonim mungkin diperlukan; PIN hanya pembatas sederhana, jadi batasi akses spreadsheet dan jangan gunakan data yang memerlukan perlindungan kuat.
4. Deploy, izinkan otorisasi yang diminta Google, lalu salin URL Web App berakhiran `/exec` dan PIN ke bagian **Sinkron Google Sheets** di aplikasi.
5. Setelah mengubah `Code.gs`, perbarui deployment Web App ke versi baru. Tab laporan dan `Master Produk` dibuat otomatis saat sinkronisasi pertama.
6. Untuk menghapus aktivitas, pilih satu baris sesi pada tab **Aktivitas** atau **Ringkasan Sesi**, lalu pilih **Clipsmart → Hapus sesi terpilih (semua produk)** dan konfirmasi. Aksi ini menghapus seluruh batch/produk sesi tersebut dari laporan; perangkat akan menghapus salinannya saat sinkron berikutnya. Jangan menghapus baris laporan dengan tombol hapus baris biasa, karena laporan dibangun ulang dari `_data`.
7. Produk di tab **Master Produk** dapat dihapus dengan menghapus baris produk; perubahan akan terlihat di aplikasi setelah katalog diperbarui.

## Offline, privasi, dan analisis

- Aktivitas, cache Master Produk, dan perubahan master tertunda tersimpan di perangkat.
- Sinkronisasi berjalan manual dan/atau saat koneksi kembali.
- Setiap aktivitas dan perubahan produk memakai identitas stabil agar retry tidak membuat data ganda.
- PIN adalah pembatas sederhana, bukan autentikasi kuat. Jangan menaruh PIN di tautan atau source code.
- Ekspor CSV/rekap dapat digunakan untuk analisis manual dengan AI; data tidak dikirim otomatis ke layanan AI.

## Kriteria penerimaan

1. Kalkulator formula dan Kalkulator Spray dapat membuat rencana tanpa membuat aktivitas aktual.
2. Kalkulator Spray dapat menghitung total air/produk, biaya total, biaya per liter, dan biaya per tanaman; nama lahan tidak wajib dan skenario dapat diekspor.
3. Formula dapat diteruskan sebagai rencana Kocor atau komposisi acuan Tabur.
4. Pilihan aktivitas hanya Spray, Kocor, dan Tabur; setiap metode punya formulir yang sesuai dan Tabur memiliki teknik sebar, tugal/lubang, dan pupuk dasar.
5. Jumlah rencana dan aktual tampil terpisah. Pengguna dapat mengoreksi aktual dan hanya konfirmasi aktual yang masuk ke aktivitas/Sheet.
6. Spray/Kocor menampilkan metrik biaya per liter/tanaman bila data tersedia; Tabur menampilkan metrik per luas/tanaman/titik sesuai basisnya.
7. Jarak Spray di Sheet dihitung antar tanggal Spray sebelumnya pada lahan dan produk yang sama, tanpa membuat rekomendasi interval.
8. Harga master dapat diedit dari aplikasi atau Sheet; perubahan offline tersimpan sampai tersinkron, sedangkan biaya aktivitas lama tetap memakai snapshot.
9. Batch berikutnya boleh menggunakan produk berbeda; sinkronisasi ulang tidak menduplikasi catatan.
10. Rekap dan ekspor menampilkan jumlah rencana/aktual, air/luas bila berlaku, biaya, tanaman, teknik, dan interval yang relevan.
