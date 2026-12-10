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
- Sesi yang dihapus dari menu Sheet harus dihapus dari laporan dan perangkat pada sinkron berikutnya, serta tidak boleh dibuat ulang oleh retry dari salinan lokal lama.
- Tab Aktivitas dan Ringkasan Sesi adalah laporan turunan; penghapusan sesi dilakukan melalui menu Clipsmart agar tidak muncul kembali saat laporan dibangun ulang.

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
- [x] Sediakan total air sebagai input utama; jumlah tanaman adalah denominator untuk metrik rata-rata per tanaman, bukan dasar wajib untuk menghitung total air. Dukungan air per tanaman hanya boleh dipakai sebagai hasil rata-rata atau opsi turunan yang meminta jumlah tanaman secara eksplisit.
- [x] Dukung beberapa produk dalam satu skenario, dosis per liter atau per hektare, satuan produk, ukuran kemasan, dan harga; volume per tangki ditampilkan sebagai hasil.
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
- [x] Uji koneksi nyata setelah Web App dideploy ke Sheet pengguna dan URL/PIN tersedia; endpoint mengembalikan respons sukses dan katalog kosong (tidak ada produk uji yang dibuat).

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
- Sinkronisasi catatan aktual dari aplikasi ke Sheet belum diverifikasi; Apps Script dan URL/PIN sudah diuji dengan permintaan kosong.
- Validasi langsung 10 Desember 2026: endpoint Web App merespons, menerima PIN yang diberikan, dan mengembalikan katalog produk kosong. Kalkulator lokal menghasilkan 1.400 ml dan Rp 50.400 pada skenario uji; ekspor CSV 550 B berhasil diunduh. Tidak ada catatan/produk contoh yang dikirim ke Sheet. Sinkronisasi record aktual dan mode offline perangkat masih menunggu verifikasi.

## Aturan Penyederhanaan UI Kalkulator Spray

Bagian ini menjadi aturan khusus untuk penyederhanaan tampilan Kalkulator Spray. Penyederhanaan hanya mengubah cara fitur ditampilkan dan diisi; rumus, format data, serta alur pencatatan aktual tidak boleh rusak.

### Prinsip utama

- Alur utama harus dapat dipahami pengguna baru tanpa membaca dokumentasi panjang.
- Pengguna diarahkan melalui urutan sederhana: **tentukan total air → masukkan produk dan dosis → periksa hasil → lanjutkan ke Catat Aktual**.
- **Total air aplikasi (liter)** adalah input utama untuk satu sesi/batch spray. Total ini berarti seluruh air yang benar-benar akan disiapkan/digunakan untuk area atau tanaman yang dipilih.
- Jangan tampilkan “air per tanaman” sebagai metode utama untuk menentukan total air. Air per tanaman adalah metrik rata-rata hasil hitung: total air aktual atau rencana (L) × 1.000 ÷ jumlah tanaman terlayani.
- Ukuran tangki dan jumlah pengisian boleh menjadi cara praktis memasukkan total air; hasilnya harus dikonversi menjadi total air = volume tangki × jumlah pengisian. Pengisian parsial didukung bila masuk akal.
- Input dosis utama dinyatakan per 1 liter air, misalnya ml/L atau g/L. Jangan meminta pengguna menghitung lalu memasukkan format “8 ml untuk 16 L” pada alur utama. Jika label hanya menyebut dosis per tangki/volume tertentu, pengguna menghitung atau mengonversinya menjadi dosis per liter sebelum mengisi; tampilkan petunjuk konversi sederhana bila diperlukan.
- Kebutuhan produk = dosis per liter × total air aplikasi dalam liter. Pastikan satuan dosis tetap konsisten (ml, g, atau satuan Master Produk lain yang didukung). Total air aplikasi tidak boleh disamakan atau ditimpa oleh dosis per liter.
- Jumlah tanaman bersifat opsional untuk estimasi total produk dan biaya. Jika diketahui, tampilkan rata-rata air/tanaman, kebutuhan tiap produk/tanaman, dan biaya/tanaman. Ini adalah rata-rata pembagian total, bukan dosis rekomendasi per tanaman.
- Nama lahan dan tanggal tidak ditambahkan ke Kalkulator Spray; keduanya tetap diisi pada Catat Aktual.
- Satu istilah harus digunakan konsisten. Gunakan “total air”, “dosis produk”, “basis air dosis”, dan “perkiraan kebutuhan”.

### Aturan visual dan kemudahan penggunaan

- Jangan gunakan warna abu-abu untuk teks, latar, tombol, garis, badge, atau status. Gunakan warna yang tegas dan kontras tinggi.
- Pastikan label, angka, satuan, hasil biaya, status produk, serta tombol mudah dibaca di luar ruangan dan di layar HP.
- Tempatkan tindakan utama tepat setelah isian yang diprosesnya; pisahkan konfirmasi aktual dari tambah produk, dan minta konfirmasi sebelum membersihkan draf sesi.
- Tempatkan ekspor, backup, panduan, kalibrasi, dan pengaturan sinkron pada bagian tambahan yang dapat dibuka saat diperlukan.
- Gunakan area sentuh yang nyaman untuk satu tangan. Hindari tampilan padat, istilah teknis tanpa penjelasan, dan tombol yang sulit dibedakan.
- Perjelas hirarki visual untuk input, hasil, kelengkapan data, dan tindakan selanjutnya.
- Status tidak boleh dibedakan hanya dengan warna; sertakan teks seperti **Terdaftar di Master**, **Belum ada di Master**, **Harga belum tersedia**, atau **Data belum lengkap**.
- Periksa keterbacaan pada kondisi normal, fokus, dipilih, nonaktif, berhasil, dan gagal di HP maupun desktop.

### Kolom input Kalkulator Spray

#### Input utama

- **Total air aplikasi (L)** — volume air untuk seluruh area/tanaman dalam satu rencana atau batch. Pengguna boleh mengetik total langsung.
- **Produk** — pilih dari Master Produk bila tersedia atau ketik nama manual. Produk manual tetap dapat dihitung kebutuhan totalnya saat Master Produk kosong.
- **Dosis produk (ml/L atau g/L)** — konsentrasi produk per satu liter air, sesuai label atau keputusan pengguna. Satuan mengikuti produk dan tidak dicampur.
- Tombol **Tambah produk** untuk memasukkan beberapa produk ke satu campuran.

#### Input opsional untuk hasil rata-rata dan biaya

- **Jumlah tanaman terlayani** — kolom selalu ditampilkan pada kalkulator, tetapi pengisiannya opsional. Jika diisi, dipakai untuk menghitung rata-rata air, kebutuhan setiap produk, biaya, dan unsur hara per tanaman. Jika kosong, total kebutuhan aplikasi dan biaya total tetap dihitung; semua metrik per tanaman disembunyikan.
- **Harga dan isi kemasan** — diambil dari Master Produk; pengguna dapat melengkapi Master Produk bila belum tersedia. Perhitungan biaya ditandai belum lengkap jika data ini kosong.
- Jika produk belum terdaftar, pengguna tetap boleh mengisi **isi kemasan dan harga kemasan secara manual** pada kalkulator. Biaya estimasi dihitung dari kebutuhan produk dibagi isi kemasan lalu dikali harga kemasan. Pengisian manual ini hanya berlaku untuk skenario/draf tersebut dan tidak otomatis membuat atau mengubah Master Produk.
- **Label skenario** — opsional, hanya untuk mengenali hasil yang disimpan/diekspor.
- **Volume tangki dan jumlah pengisian** — cara alternatif untuk menghasilkan total air, ditempatkan sebagai opsi tambahan. Bila dipakai, total air otomatis = volume tangki × jumlah pengisian.

#### Input yang tidak menjadi kolom utama

- “Air per tanaman” bukan metode input dosis. Nilainya ditampilkan sebagai hasil rata-rata hanya setelah jumlah tanaman diisi.
- “Dosis untuk berapa liter” tidak menjadi kolom input utama; dosis langsung dinyatakan per liter.
- Nama lahan dan tanggal diisi di Catat Aktual, bukan di kalkulator skenario.

### Aturan input produk

- Master Produk boleh kosong. Kalkulator tetap menghitung kebutuhan saat pengguna mengetik nama produk manual, memilih satuan, dan memasukkan dosis per liter. Tampilkan status **Belum ada di Master**.
- Jika nama cocok dengan entri Master Produk, tampilkan status **Terdaftar di Master** dan gunakan data yang tersedia untuk mengisi satuan, harga/kemasan, kategori, dan analisis unsur hara.
- Produk yang belum terdaftar tidak boleh menghambat hitung kebutuhan. Biaya dan unsur hara yang datanya belum tersedia ditandai belum lengkap.
- Untuk produk belum terdaftar, sediakan input manual isi kemasan dan harga kemasan agar estimasi biaya tetap dapat dihitung. Tandai sumber harga sebagai input manual dan jangan menganggap produk sudah masuk Master Produk.
- Nama produk manual tetap dapat diteruskan ke Catat Aktual dan disimpan lokal/offline; status master-nya harus terlihat pada draf.
- Master Produk menjadi sumber resmi data nama, kategori/jenis, satuan, ukuran dan harga kemasan, serta kandungan unsur hara bila tersedia. Jangan membuat nilai dengan asumsi.
- Harga kemasan dan ukuran kemasan digunakan untuk menghitung biaya pemakaian proporsional: biaya produk = kuantitas yang dibutuhkan ÷ isi kemasan × harga kemasan.
- Produk, dosis, jumlah air acuan, dan satuan harus terlihat jelas. Detail kemasan/harga dapat diletakkan pada bagian tambahan bila sudah terisi otomatis dari Master Produk.
- Data harga atau unsur hara yang belum tersedia harus ditandai sebagai belum lengkap; jangan menampilkan total biaya atau total unsur hara seolah-olah lengkap.
- Master Produk tetap dapat mengisi otomatis nama, kategori, satuan, harga/kemasan, dan kandungan unsur hara jika tersedia.
- Produk lebih dari satu tetap didukung, termasuk tambah, edit, dan hapus produk.

### Aturan satuan, biaya, dan format Rupiah

- Produk yang dipilih dari Master memakai satuan dosis dari Master dan tidak meminta satuan itu diisi ulang. Satuan selalu terlihat di samping input dosis, misalnya **g/L** atau **ml/L**.
- Untuk produk yang belum terdaftar, pengguna dapat memilih satuan manual. Perhitungan tidak berjalan bila satuan belum jelas.
- Semua harga dan biaya ditampilkan dengan awalan **Rp** dan pemisah ribuan Indonesia, misalnya **Rp 125.000**. Ekspor juga harus menyebut Rupiah.
- Jika isi kemasan dan harganya tersedia, tampilkan harga per satuan produk (Rp/g atau Rp/ml) serta estimasi biaya kuantitas yang dipakai.
- Harga per satuan = harga kemasan ÷ isi kemasan. Biaya pemakaian = jumlah produk yang dibutuhkan × harga per satuan. Jangan mengonversi gram ke ml atau sebaliknya tanpa data densitas yang diketahui.
- Nilai master terisi otomatis. Pengguna boleh mengoreksi atau melengkapi nilai untuk skenario dan melihat label **Harga manual skenario**; nilai tersebut tidak mengubah Master Produk.
- Jika isi/harga kosong atau tidak valid, kebutuhan produk tetap dihitung, sedangkan harga per satuan dan biaya ditandai belum tersedia. Total parsial tidak boleh ditampilkan sebagai total penuh.

### Aturan unsur hara produk pupuk

- Produk kategori **Pupuk** menampilkan analisis unsur hara di bawah produknya. Jika data sudah tersedia di Master Produk, tampilkan sebagai data Master tanpa meminta input ulang setiap skenario.
- Jika produk pupuk belum terdaftar atau data analisis belum tersedia, sediakan panel **Unsur hara** yang dapat dibuka untuk input analisis khusus skenario. Nilai tersebut tidak otomatis mengubah Master Produk.
- Setiap unsur harus memiliki angka, satuan, dan basis analisis yang jelas (misalnya persen massa produk). Jangan mengasumsikan basis atau mengubah satuan tanpa aturan konversi yang sah.
- Dukung satu atau beberapa unsur seperti N, P₂O₅, K₂O, Ca, Mg, S, dan unsur mikro. Hitung kontribusi berdasarkan kuantitas produk dan basis analisis.
- Tampilkan jumlah unsur per sesi dan rata-rata per tanaman hanya jika analisis, kuantitas produk, dan jumlah tanaman tersedia. Jika belum lengkap, tampilkan status **Data unsur hara belum lengkap**.
- Untuk kategori selain Pupuk, sembunyikan panel unsur hara kecuali Master secara eksplisit menandai analisis nutrisi yang relevan.

### Aturan menyimpan produk baru ke Master

- Produk belum terdaftar tetap bisa dihitung dengan nama, satuan, dosis/L, serta harga dan isi kemasan manual.
- Input skenario tidak otomatis membuat atau mengubah Master Produk.
- Sediakan tindakan eksplisit **Simpan produk ke Master** dengan ringkasan dan validasi sebelum penyimpanan. Setelah berhasil, status produk menjadi **Terdaftar di Master**.
- Jika offline, jelaskan apakah data tersimpan lokal dan menunggu sinkronisasi. Jika gagal, pertahankan skenario dan izinkan kalkulasi tetap berjalan.

### Hasil yang wajib jelas untuk lapangan

- Hasil rencana menampilkan total air, jumlah tanaman (bila diisi), rata-rata air per tanaman, kebutuhan setiap produk, estimasi biaya tiap produk, total biaya produk, biaya per liter, serta biaya rata-rata per tanaman bila datanya tersedia.
- Bila Master Produk memiliki analisis unsur hara, hitung kontribusi unsur dari kuantitas produk yang digunakan dan tampilkan total serta rata-rata per tanaman dengan satuan yang benar. Tampilkan nama unsur dan basis perhitungannya; jangan menjumlahkan nilai dengan satuan atau basis berbeda.
- Bedakan dengan tegas **rencana sebelum penyemprotan** dan **aktual setelah penyemprotan**. Rencana memakai total air/tanaman/produk yang direncanakan; aktual memakai total air/tanaman/produk yang benar-benar digunakan.
- Pada Catat Aktual, simpan jumlah tanaman yang benar-benar terlayani, total air aktual, kuantitas aktual tiap produk, dan snapshot harga/kemasan/analisis Master Produk yang dipakai. Biaya dan rata-rata aktual dihitung dari angka aktual.
- Per sesi atau batch, hindari menggandakan jumlah tanaman saat ada beberapa produk. Jumlah tanaman terlayani adalah tanaman unik yang menerima aplikasi.
- Jangan menyebut angka rata-rata per tanaman sebagai dosis rekomendasi. Aplikasi hanya merangkum pembagian pemakaian yang dicatat.
- Rincian biaya menampilkan kebutuhan produk, harga per satuan (Rp/g atau Rp/ml bila dapat dihitung), biaya produk, dan sumber harga (Master atau manual skenario).
- Rincian nutrisi menampilkan kontribusi per produk dan total campuran dengan basis/satuan yang konsisten; rata-rata per tanaman hanya jika jumlah tanaman tersedia.

### Aturan fitur tambahan

- Sinkronisasi Master Produk dan pengaturan URL/PIN ditempatkan pada bagian tambahan yang dapat dibuka saat diperlukan.
- Ekspor gambar dan CSV tetap tersedia, tetapi bukan tombol utama.
- Tombol utama tetap **Lanjutkan ke Catat Aktual** dan hasilnya hanya membuat draf, bukan aktivitas aktual.
- Pesan validasi harus menjelaskan kolom yang belum lengkap dengan bahasa sederhana.
- Pengelolaan Master Produk dasar termasuk dalam Tahap 2. Skenario kalkulator tetap dapat berjalan dengan Master kosong; pembahasan administrasi Master lanjutan dapat dilakukan setelah kalkulator siap.

### Aturan kompatibilitas dan keamanan data

- Jangan mengubah nama localStorage key, struktur draf, struktur skenario, atau format data yang dipakai `spray.js` tanpa migrasi yang jelas.
- Rumus wajib konsisten: kebutuhan produk = dosis per liter × total air aplikasi; biaya produk = kebutuhan produk ÷ ukuran kemasan × harga kemasan; rata-rata per tanaman = nilai total ÷ jumlah tanaman terlayani. Rumus yang sama dipakai untuk rencana dan aktual dengan sumber input masing-masing.
- Perubahan tampilan tidak boleh menghapus skenario tersimpan, katalog lokal, data offline, atau draf yang sudah dibuat.
- Setiap tahap perubahan harus dapat diuji secara terpisah dan diperiksa dengan `git diff --check`.

### Status implementasi UI

Daftar ceklis resmi dan satu-satunya berada pada **Urutan Penyelesaian Kalkulator Spray untuk Lapangan** di bawah. Bagian tersebut mencatat hasil bertahap agar tidak ada daftar tugas ganda yang berbeda status.

## Urutan Penyelesaian Kalkulator Spray untuk Lapangan

Tahapan berikut wajib dikerjakan berurutan. Setiap kotak hanya boleh diceklis setelah implementasi dan pemeriksaan tahap selesai. Jika pemeriksaan gagal, perbaiki sebelum lanjut.

### Tahap 1 — Input inti dan kejelasan hasil

- [x] Rapikan baris produk baru; satuan dosis dan isi kemasan selalu mengikuti satuan produk (pupuk kristal g menampilkan g/L dan isi kemasan g).
- [x] Jumlah tanaman selalu terlihat dan opsional; tanpa jumlah tanaman, total tetap dihitung dan metrik per tanaman disembunyikan.
- [x] Total air aplikasi menjadi input utama; mode tangki menghitung volume tangki × jumlah pengisian. Tidak ada input air per tanaman untuk menentukan total air.
- [x] Tombol Hitung Estimasi dan Reset bekerja; Reset meminta konfirmasi dan tidak menghapus Master Produk atau catatan aktual.
- [x] Semua uang berformat Rp Indonesia; tampilkan harga per g/ml serta biaya pemakaian jika ukuran dan harga kemasan tersedia.
- [x] Cocokkan kebutuhan produk, biaya satuan, biaya total, dan biaya per tanaman dengan hitung tangan; verifikasi UI HP.

### Tahap 2 — Master Produk dan unsur hara

- [x] Perluas Master Produk dengan kolom hara yang terlihat satu per satu (% b/b), densitas opsional, bahan aktif, kadar, dan satuan kadar.
- [x] Siapkan header Master Produk untuk Sheet kosong yang sudah memiliki enam kolom dasar; tambahkan kolom baru tanpa mengubah data yang ada. Tidak perlu kolom JSON/migrasi karena Master belum berisi data.
- [x] Sinkronkan hara serta bahan aktif melalui penyimpanan lokal/offline, Apps Script, Master Produk, dan snapshot aktivitas.
- [x] Produk terdaftar mengisi metadata dan satuan otomatis. Produk manual tetap dapat dihitung; harga manual hanya untuk skenario.
- [x] Pupuk menampilkan panel hara; pestisida menampilkan bahan aktif/kadar. Data master terisi otomatis dan data skenario tidak otomatis mengubah Master.
- [x] Cantumkan nama serta kadar/satuan bahan aktif pada hasil estimasi, catatan aktivitas, dan ekspor; beri tanda jelas bila kandungan belum diisi.
- [x] Hitung hara per tanaman hanya saat data tersedia; produk cair hanya dikonversi dengan densitas.
- [x] Simpan produk baru ke Master hanya lewat tindakan eksplisit. Kegagalan/offline tidak menghapus skenario kalkulator.
- [x] Uji master kosong/berisi, hara tidak lengkap, tambah/edit/sinkron, dan konflik lewat simulasi lokal Apps Script.
- [x] Letakkan bahan aktif dan NPK pada kolom G–J Master Produk agar langsung tampak di layar; kunci header/nama produk dan format angka/harga dengan gaya kontras.
- [x] Pastikan tombol hitung berada sesudah input produk; kalibrasi dipindah ke bagian opsional setelah hasil.
- [x] Tampilkan contoh angka berformat Indonesia dan Rupiah di bawah input angka yang tetap memakai kontrol numerik HP.
- [x] Pisahkan tombol konfirmasi aktual dari tombol tambah produk; beri penjelasan sebelum simpan dan konfirmasi sebelum memulai sesi baru yang menghapus draf.
- [x] Pindahkan ekspor sesi/riwayat dan panduan panjang ke panel tambahan agar alur input utama lebih ringkas.

### Tahap 3 — Dosis berbasis luas dan hasil per tangki

- [x] Tambahkan mode dosis per luas (per ha) selain dosis per liter; minta luas aplikasi untuk mode ini.
- [x] Tampilkan kebutuhan per tangki pada mode dosis per liter dan total kebutuhan seluruh air/tangki.
- [x] Pisahkan rumus konsentrasi per liter dari dosis per luas; jangan mencampur basis.
- [x] Dukung satuan massa/volume tanpa konversi g↔ml kecuali densitas diketahui.
- [x] Cocokkan kedua mode dengan hitung tangan sebelum tahap diceklis.

### Tahap 4 — Bantuan kalibrasi sprayer

- [x] Sediakan pencatatan uji kalibrasi dengan air bersih untuk mengetahui keluaran alat pada kondisi operasi pengguna.
- [x] Catat kapasitas tangki terukur, volume keluaran saat uji, waktu, luas uji, serta tekanan/kecepatan bila diketahui.
- [x] Kalibrasi hanya membantu menghitung volume aplikasi; aplikasi tidak merekomendasikan dosis, tekanan, kompatibilitas, atau setelan.
- [x] Pengguna tetap dapat melewati kalibrasi dan memasukkan total air langsung. Tandai nilai ukur dan asumsi secara jelas.
- [x] Verifikasi rumus kalibrasi dengan hitung tangan sebelum tahap diceklis.

### Tahap 5 — Rencana, aktual, dan uji lapangan

- [x] Tampilkan rencana dan aktual terpisah untuk air, tanaman/luas, tangki, produk, biaya, dan hara.
- [x] Koreksi aktual tidak mengubah rencana; biaya aktual memakai kuantitas dan snapshot harga/analisis yang digunakan.
- [x] Uji alur kalkulator → Catat Aktual → koreksi aktual → konfirmasi. Jumlah aktual, air, biaya, dan hara dibandingkan dengan rencana.
- [x] Uji tombol Hitung dan ekspor CSV Kalkulator Spray di browser lokal; skenario 7 ml/L × 200 L menghasilkan 1.400 ml, Rp 50.400 (kemasan 1.000 ml/Rp 36.000), dan file CSV berhasil diunduh.
- [x] Uji endpoint Sheet nyata dengan permintaan sinkron kosong; URL/PIN diterima dan katalog merespons (0 produk).
- [x] Sediakan penghapusan satu sesi lewat aplikasi HTML dan menu Sheet, dengan konfirmasi; hapus semua batch/produk dalam sesi, antrekan tombstone saat offline, dan cegah sync lama menghidupkan ulang sesi yang sudah dihapus.
- [ ] Validasi langsung penghapusan sesi dari aplikasi hingga tombstone tersimpan di Sheet dan salinan perangkat lain ikut terhapus saat sinkron.
- [ ] Uji pengiriman satu aktivitas aktual ke Sheet setelah ada catatan nyata yang siap disinkronkan.
- [ ] Uji hapus satu sesi dari menu Sheet; semua baris laporan hilang dan salinan perangkat terhapus pada sinkron berikutnya.
- [ ] Uji offline di perangkat, Master kosong/berisi, produk manual dan data harga/hara parsial, reset skenario di browser, ekspor Catat Aktual, serta pemulihan backup.
- [x] Uji UI HP untuk kontras, keterbacaan, ukuran sentuh, pesan error, dan scroll horizontal pada kalkulator dan ringkasan aktual.
- [x] Jalankan tes hitung, pemeriksaan sintaks relevan, dan `git diff --check`; catat hasil dan keterbatasan sebelum menyebut siap.
- [x] Perbarui teks petunjuk setelah alur baru tervalidasi.

### Prinsip lapangan dan batas rekomendasi

- Kalkulator menghitung dari dosis label atau input pengguna; tidak merekomendasikan dosis, interval, campuran, atau kompatibilitas.
- Dosis label dapat berbasis konsentrasi atau luas; UI harus meminta basis yang benar dan memakai rumus sesuai.
- Volume aplikasi dipengaruhi kapasitas aktual, nozzle, tekanan, kecepatan, dan cara pemakaian. Ikuti label produk dan petunjuk alat.
- Rujukan desain: [Oklahoma State University Extension — kalibrasi sprayer](https://extension.okstate.edu/fact-sheets/calibrating-a-low-pressure-ground-sprayer-boom-mounted-nozzles), [Penn State Extension — kalibrasi sprayer](https://extension.psu.edu/calibration-how-tos-easy-way-to-sprayer-calibration), [University of Minnesota Extension — dosis dan kalibrasi](https://extension.umn.edu/agriculture/crop-production/weed-management/how-to-calculate-herbicide-rates-and-calibrate-herbicide-applicators).
