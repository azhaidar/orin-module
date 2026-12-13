# Waktu, modul untuk Orin

Pomodoro, stopwatch, timer, alarm, pencatat tidur, dan progres belajar. Semua data tersimpan di laptop sendiri.

## Pakai
Unduh `waktu-x.y.z.zip` dari halaman Releases, lalu di Orin buka **Modul**, **Pasang dari zip**.

## Ikut mengembangkan
Tidak perlu punya Orin untuk mencoba tampilannya.

1. Fork repositori ini.
2. Jalankan `python -m http.server 5195` di folder modul, lalu buka `http://localhost:5195`.
3. Ubah, coba, lalu kirim pull request. Ceritakan masalah yang diselesaikan dan sertakan tangkapan layar.

Di mode coba browser, catatan tidur baru tidak tersimpan setelah halaman dimuat ulang.

## Isi
- `waktu.js`: Jam dan Progres
- `tidur.js`: tab Tidur
- `jembatan.js`: penghubung ke Orin
- `wk.css`, `lama.css`: tampilan
- `manifest.json`: nama, versi, dan izin
- `_orin/`: tiruan Orin untuk mencoba di browser
- `buat-zip.py`: membuat zip rilis

## Aturan
- Sederhana tapi lengkap. Jangan menambah fitur yang tidak menyelesaikan masalah nyata.
- Modul tidak boleh memakai internet.
- Data lama pengguna tidak boleh hilang.
