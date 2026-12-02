# OtaShelf

Antarmuka web sederhana untuk menjalankan fitur scraper Otakudesu dari kode yang kamu kirim.

## Fitur yang dipakai

- **Home** — mengambil anime ongoing dan complete dari halaman utama.
- **Search** — mencari judul anime.
- **Ongoing** — menampilkan daftar anime yang sedang tayang.
- **Complete** — menampilkan daftar anime tamat.
- **Detail** — menampilkan metadata, sinopsis, batch, dan daftar episode. Sesuai fungsi asli `animeLinks()`, detail juga mengambil info stream dan unduhan tiap episode secara paralel dengan batas 3 permintaan.
- **Episode** — mengambil stream, pilihan kualitas, ukuran file, dan tautan host untuk satu episode.

Ada cache singkat 45 detik agar navigasi berulang tidak terus meminta halaman yang sama. URL detail/episode dari API dibatasi ke domain `otakudesu.blog`.

## Menjalankan

Persyaratan: Node.js 18 atau lebih baru.

```bash
npm start
```

Buka `http://localhost:3000` di browser. Tidak perlu `npm install` karena proyek ini memakai modul bawaan Node.js.

Pengecekan sintaks:

```bash
npm run check
```

## API

| Method | Endpoint | Parameter |
|---|---|---|
| GET | `/api/home` | — |
| GET | `/api/search?q=naruto` | `q` |
| GET | `/api/ongoing` | — |
| GET | `/api/complete` | — |
| GET | `/api/detail?url=https%3A%2F%2Fotakudesu.blog%2F...` | `url` |
| GET | `/api/episode?url=https%3A%2F%2Fotakudesu.blog%2F...` | `url` |

Semua endpoint mengembalikan format `{ "status": true, "creator": "t.me/luyatiem", "data": ... }` atau `{ "status": false, "creator": "t.me/luyatiem", "error": ... }`.

## Catatan

- Parser mengambil struktur HTML dari situs sumber. Jika struktur situs berubah, parser mungkin perlu diperbarui.
- Ketersediaan dan kualitas stream/tautan bergantung pada situs sumber dan host pihak ketiga.
- Gunakan hanya sesuai aturan dan hak akses yang berlaku di wilayahmu. Proyek ini tidak menyimpan atau meng-host video.
