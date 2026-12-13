# Membuat modul Orin

Modul itu **halaman web biasa** dalam satu zip. Kalau bisa membuat halaman HTML, kamu bisa membuat modul. Tidak perlu punya Orin untuk mencobanya.

## Mulai dalam 4 langkah
1. Salin folder `contoh-modul`, beri nama baru.
2. Di dalam folder itu jalankan `python -m http.server 5200`, lalu buka `http://localhost:5200`.
3. Ubah `manifest.json` (id dan nama) lalu `index.html`. Muat ulang browser untuk melihat hasilnya.
4. Jalankan `python buat-zip.py`. Di Orin: **Modul**, **Pasang dari zip**.

## Tidak bisa coding? Pakai AI
Kirim berkas ini beserta `index.html` dan `manifest.json` ke asisten AI, lalu tulis:

> Buatkan modul Orin untuk (masalahku). Ikuti panduan ini. Sederhana, satu layar, bisa hapus dan urungkan.

## Isi folder
| Berkas | Guna |
|---|---|
| `manifest.json` | Identitas modul. Wajib |
| `index.html` | Tampilan dan logika. Wajib |
| `_orin/` | Tiruan Orin untuk mencoba di browser. Jangan diubah, tidak ikut ke zip |
| `buat-zip.py` | Membuat zip |

## manifest.json
| Isian | Aturan |
|---|---|
| `id` | 2 sampai 32 huruf kecil, angka, atau tanda hubung. Diawali huruf. Jangan diganti setelah dirilis |
| `nama` | Paling panjang 30 huruf |
| `versi` | Bentuk `1.2.3`. Naikkan tiap rilis |
| `kontrak` | `1` |
| `grup` | `Harian`, `Belajar`, `Usaha`, atau `Alat` |
| `deskripsi` | Paling panjang 200 huruf |
| `ikon` | Daftar jalur SVG pada bidang 24 x 24 |

## Yang paling sering dipakai
```js
orin.data.tulis("kunci", nilai)    // simpan, hanya milik modulmu
orin.data.baca("kunci")            // Promise berisi nilai, atau null
orin.ui.toast("Tersimpan")
orin.ui.urungkan("Dihapus", fn)
orin.ui.konfirmasi({ judul: "Hapus semua?" })
orin.notifikasi("Judul", "Isi")
```
Daftar lengkap ada di komentar paling atas `_orin/orin.js`.

## Batasan
- **Tidak ada internet.** Modul tidak bisa memanggil server, memuat pustaka dari CDN, atau menampilkan gambar dari web. Semua berkas harus ada di dalam zip.
- Simpan data lewat `orin.data`, bukan `localStorage`.
- Zip paling besar 60 MB.
- AI dipanggil lewat `orin.ai`, butuh izin di manifest dan kunci milik pemakai. Bagian ini masih berubah, jadi buat modul tetap jalan tanpa AI.

## Membagikan
Kirim zip-nya langsung, atau ajukan ke katalog: kirim *pull request* yang menambah folder modulmu. Pemilik katalog memeriksa kodenya dulu sebelum dirilis.

## Sebelum dibagikan
- [ ] Bisa dipakai tanpa membaca petunjuk
- [ ] Ada tulisan yang menuntun saat masih kosong
- [ ] Hapus bisa diurungkan
- [ ] Tidak ada data pribadimu di dalam folder
