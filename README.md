# OtaShelf

OtaShelf memakai scraper Hidoristream yang diadaptasi ke struktur proyek ini. Nama dan susunan file lama dipertahankan, termasuk `otakudesu.js`; isi file tersebut sekarang menjadi adapter Hidoristream.

## Fitur

- **Home** — mengambil kartu anime dari halaman utama Hidoristream dan mengacak urutannya setiap kali home dimuat. Kartu pertama juga diusahakan tidak sama dengan pemuatan sebelumnya.
- **Search** — mencari anime berdasarkan judul.
- **Ongoing / Complete** — menyaring kartu yang ditemukan di beranda berdasarkan status atau nama section sumber.
- **Detail anime** — mengambil metadata dan daftar episode, lalu mengurutkan episode secara menaik supaya dimulai dari episode 1.
- **Pemutar** — embed episode pertama otomatis dimuat di bagian atas. Memilih episode lain mengganti embed pada tempat yang sama.
- **Tanpa download** — parser tidak mengambil atau menampilkan daftar tautan unduhan.
- **Cache singkat** — respons sumber disimpan di memori selama 60 detik untuk mengurangi permintaan berulang.

## Menjalankan

Persyaratan: Node.js 18 atau lebih baru.

```bash
npm start
```

Buka `http://localhost:3000` di browser. Tidak perlu `npm install` karena proyek memakai modul bawaan Node.js.

Pengecekan sintaks:

```bash
npm run check
```

## API

| Method | Endpoint | Parameter |
|---|---|---|
| GET | `/api/home` | — |
| GET | `/api/search?q=one%20piece` | `q` |
| GET | `/api/ongoing` | — |
| GET | `/api/complete` | — |
| GET | `/api/detail?slug=one-piece-subtitle-indonesia` | `slug` |
| GET | `/api/episode?slug=one-piece-episode-1-subtitle-indonesia` | `slug` |

Format respons tetap `{ "status": true, "creator": "...", "data": ... }` atau `{ "status": false, "error": "..." }`.

## Konfigurasi sumber

Secara default scraper memakai `https://v10.hidoristream.online`. Domain dapat diganti melalui environment variable `HIDORISTREAM_BASE`. User-Agent dapat diganti melalui `HIDORISTREAM_UA`.

Contoh:

```bash
HIDORISTREAM_BASE=https://v10.hidoristream.online npm start
```

## Catatan

- Nama file `otakudesu.js` sengaja tidak diubah agar struktur proyek tetap sama; isinya sudah diganti menjadi scraper adapter Hidoristream.
- Hasil parser bergantung pada struktur HTML dan ketersediaan situs sumber.
- Pemutar mengambil URL embed utama dari halaman episode. Ketersediaan pemutaran tetap bergantung pada situs sumber dan browser.
- Gunakan sumber hanya sesuai aturan dan hak akses yang berlaku.
