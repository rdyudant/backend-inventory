# Dokumentasi API Backend Inventory

Dokumentasi ini mengikuti route dan controller yang terdaftar di `src/routes/routes.js`.
Semua endpoint berada di bawah prefix `/inventory/api`.

## Menjalankan server

Server menggunakan port `6969` jika `PORT` tidak diatur. Koneksi MySQL menggunakan
environment variable berikut:

| Variable | Keterangan |
| --- | --- |
| `PORT` | Port HTTP (opsional, default `6969`) |
| `DB_HOST` | Host MySQL |
| `DB_NAME` | Nama database |
| `DB_USER` | User MySQL |
| `DB_PASS` | Password MySQL |
| `REFRESH_TOKEN_SECRET` | Secret untuk verifikasi JWT |
| `KARYAWAN_DETAIL_API_URL` | URL API detail karyawan (opsional, default `https://herbaemas.com/karyawan-detail`) |

Jalankan server dengan `npm start` atau `npm run dev`.

## Autentikasi dan format umum

Semua endpoint memerlukan JWT yang valid pada header:

```http
Authorization: Bearer <token>
```

Token diverifikasi menggunakan `REFRESH_TOKEN_SECRET`. Klaim `username` pada token
digunakan sebagai NIK untuk mencatat aktivitas Registrasi Mesin.

- Token tidak dikirim: `401 Unauthorized`.
- Token tidak valid/kedaluwarsa: `403 Forbidden`.
- Request dengan body JSON perlu mengirim `Content-Type: application/json`.
- Respons berhasil umumnya berbentuk:

```json
{
  "success": true,
  "message": "Pesan hasil operasi",
  "data": {}
}
```

- Error API umumnya berbentuk `{ "success": false, "message": "..." }`.
- `data` berisi object atau array sesuai endpoint. Penghapusan biasanya mengembalikan
  `data: null`.

## Ringkasan endpoint

| Area | Method | Path |
| --- | --- | --- |
| Dashboard Inventory | GET | `/dashboard-inventory/ringkasan` |
| Dashboard Inventory | GET | `/dashboard-inventory/perlu-perhatian?limit=5` |
| Dashboard Inventory | GET | `/dashboard-inventory/aktivitas?limit=10` |
| Jenis Item | GET, POST | `/master-jenis-item` |
| Jenis Item | GET, PUT, DELETE | `/master-jenis-item/:id` |
| Jenis Mesin | GET, POST | `/master-jenis-mesin` |
| Jenis Mesin | PUT, DELETE | `/master-jenis-mesin/:id` |
| Jenis Lokasi | GET, POST | `/master-jenis-lokasi` |
| Jenis Lokasi | PUT, DELETE | `/master-jenis-lokasi/:id` |
| APD | GET, POST | `/master-apd` |
| APD | GET, PUT, DELETE | `/master-apd/:id` |
| Mesin | GET, POST | `/master-mesin` |
| Mesin | GET, PUT, DELETE | `/master-mesin/:id` |
| Ruangan | GET, POST | `/master-ruangan` |
| Ruangan | PUT, DELETE | `/master-ruangan/:id` |
| Item | GET, POST | `/master-item` |
| Item | GET | `/master-item/next-kode/:idJenisItem` |
| Item | GET, PUT, DELETE | `/master-item/:id` |
| Inventory Item | GET | `/inventory-item` |
| Inventory Item | GET | `/inventory-item/by-item/:idItem` |
| Inventory Item | GET | `/inventory-item/:id` |
| Inventory Item | GET | `/inventory-item/:id/log` |
| Inventory Item | POST | `/inventory-item/:id/penyesuaian` |
| Inventory Item | POST | `/inventory-item/:id/rusak` |
| Inventory APD | GET | `/inventory-apd` |
| Inventory Mesin | GET | `/inventory-mesin` |
| Transaksi Item | GET, POST | `/transaksi-item` |
| Transaksi Item | DELETE | `/transaksi-item/:id` |
| Transaksi APD | GET, POST | `/transaksi-apd` |
| Transaksi APD | DELETE | `/transaksi-apd/:id` |
| Registrasi Mesin | GET, POST | `/registrasi-mesin` |
| Registrasi Mesin | GET | `/registrasi-mesin/search?q=...` |
| Registrasi Mesin | GET | `/registrasi-mesin/belum-terdaftar` |
| Registrasi Mesin | PUT, DELETE | `/registrasi-mesin/:id` |
| Kalibrasi Mesin | GET | `/kalibrasi-mesin` |
| Riwayat Mesin | GET | `/riwayat-mesin` |
| Riwayat Mesin | GET | `/riwayat-mesin/:id` |

## Dashboard Inventory

| Method dan path | Keterangan |
| --- | --- |
| `GET /dashboard-inventory/ringkasan` | Ringkasan item/APD yang perlu restock, kalibrasi mendesak, dan status mesin |
| `GET /dashboard-inventory/perlu-perhatian?limit=5` | Daftar teratas item/APD stok rendah, kalibrasi mendesak, serta mesin rusak/perbaikan |
| `GET /dashboard-inventory/aktivitas?limit=10` | Aktivitas terbaru transaksi item/APD, penyesuaian stok, dan riwayat mesin |

Parameter `limit` pada daftar perhatian menerima nilai 1–20 (default 5), sedangkan
aktivitas menerima 1–50 (default 10). Respons dashboard menyertakan `peringatan`;
bagian `data` yang gagal dihitung bernilai `null` dan bagian lain tetap dapat ditampilkan.

Contoh base URL lokal:

```text
http://localhost:6969/inventory/api
```

## Master Data

### Jenis Item

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-jenis-item` | Daftar jenis item, diurutkan berdasarkan nama |
| `GET /master-jenis-item/:id` | Detail jenis item berdasarkan ID |
| `POST /master-jenis-item` | Membuat jenis item |
| `PUT /master-jenis-item/:id` | Mengganti data jenis item |
| `DELETE /master-jenis-item/:id` | Menghapus jenis item jika tidak sedang digunakan |

Body create/update:

```json
{
  "nama_jenis_item": "Alat Tulis",
  "kode_prefix": "ATK",
  "keterangan": "Opsional"
}
```

`nama_jenis_item` dan `kode_prefix` wajib diisi; prefix maksimal 10 karakter dan
disimpan dalam huruf kapital. `kode_prefix` harus unik. Data jenis item yang masih
dipakai tidak dapat dihapus (`409`).

### Jenis Mesin dan Jenis Lokasi

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-jenis-mesin` | Daftar jenis mesin |
| `POST /master-jenis-mesin` | Membuat jenis mesin |
| `PUT /master-jenis-mesin/:id` | Mengganti data jenis mesin |
| `DELETE /master-jenis-mesin/:id` | Menghapus jenis mesin yang tidak digunakan |
| `GET /master-jenis-lokasi` | Daftar jenis lokasi |
| `POST /master-jenis-lokasi` | Membuat jenis lokasi |
| `PUT /master-jenis-lokasi/:id` | Mengganti data jenis lokasi |
| `DELETE /master-jenis-lokasi/:id` | Menghapus jenis lokasi yang tidak digunakan |

Body jenis mesin: `nama_jenis_mesin` wajib (maksimal 100 karakter), `keterangan`
opsional.

Body jenis lokasi: `nama_jenis_lokasi` wajib (maksimal 100 karakter), `keterangan`
opsional. Nama pada kedua master harus unik.

```json
{
  "nama_jenis_mesin": "Pompa",
  "keterangan": "Opsional"
}
```

Untuk jenis lokasi, gunakan field `nama_jenis_lokasi`.

### Ruangan

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-ruangan` | Daftar ruangan, diurutkan berdasarkan kode |
| `POST /master-ruangan` | Membuat ruangan |
| `PUT /master-ruangan/:id` | Mengganti data ruangan |
| `DELETE /master-ruangan/:id` | Menghapus ruangan yang tidak digunakan |

Body create/update:

```json
{
  "kode_ruangan": "R-01",
  "nama_ruangan": "Ruang Produksi",
  "keterangan": "Opsional"
}
```

Kode dan nama wajib; kode maksimal 30 karakter, nama maksimal 150 karakter.
Kode ruangan harus unik.

### Mesin

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-mesin` | Daftar mesin beserta jenis mesin |
| `GET /master-mesin/:id` | Detail mesin |
| `POST /master-mesin` | Membuat mesin |
| `PUT /master-mesin/:id` | Mengganti data mesin |
| `DELETE /master-mesin/:id` | Menghapus mesin yang tidak digunakan |

Body create/update:

```json
{
  "kode_mesin": "M-001",
  "nama_mesin": "Mesin Produksi",
  "id_jenis_mesin": 1,
  "merk": "Contoh",
  "spesifikasi": "Opsional",
  "status_aktif": "aktif"
}
```

`kode_mesin`, `nama_mesin`, dan `id_jenis_mesin` wajib. Status aktif yang diterima
adalah `aktif` atau `nonaktif` (default `aktif`). Kode harus unik. Respons juga
menyertakan `nama_jenis_mesin` dan object `jenis_mesin`.

### APD

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-apd` | Daftar APD beserta jenis item |
| `GET /master-apd/:id` | Detail APD |
| `POST /master-apd` | Membuat APD |
| `PUT /master-apd/:id` | Mengganti data APD |
| `DELETE /master-apd/:id` | Menghapus APD yang tidak digunakan |

Body create/update:

```json
{
  "kode_apd": "APD-001",
  "nama_apd": "Helm",
  "id_jenis_item": 1,
  "kategori": "Safety K3",
  "uom": "pcs"
}
```

Semua field wajib. Kategori harus `Operasional`, `Safety K3`, atau `ISO`.
Kode maksimal 30 karakter, nama maksimal 150, UOM maksimal 20. Kode harus unik.

### Item

| Method dan path | Keterangan |
| --- | --- |
| `GET /master-item` | Daftar item beserta jenis item |
| `GET /master-item/:id` | Detail satu item beserta jenis item |
| `GET /master-item/next-kode/:idJenisItem` | Pratinjau kode item berikutnya |
| `POST /master-item` | Membuat item |
| `PUT /master-item/:id` | Mengganti data item |
| `DELETE /master-item/:id` | Menghapus item yang tidak digunakan |

Body create/update:

```json
{
  "kode_item": "ATK001",
  "nama_item": "Kertas A4",
  "id_jenis_item": 1,
  "tipe_pemakaian": "consumable",
  "uom": "rim",
  "safety_stock": 5,
  "keterangan": "Opsional"
}
```

`kode_item`, `nama_item`, dan `id_jenis_item` wajib. `tipe_pemakaian` adalah
`consumable` atau `non_consumable`; `uom` opsional; `safety_stock` bilangan bulat
minimal 0 dan default 0. Saat jenis item diubah, server membuat kode baru dari
prefix jenis tersebut. Kode item harus unik.

## Inventory

### Inventory Item

| Method dan path | Keterangan |
| --- | --- |
| `GET /inventory-item` | Daftar stok per item dan jenis lokasi |
| `GET /inventory-item/by-item/:idItem` | Total stok item dan rincian per lokasi |
| `GET /inventory-item/:id` | Detail stok dan total stok item di semua lokasi |
| `GET /inventory-item/:id/log` | Riwayat penyesuaian/perubahan barang rusak |
| `POST /inventory-item/:id/penyesuaian` | Mencatat hasil opname |
| `POST /inventory-item/:id/rusak` | Menandai, memulihkan, atau membuang barang rusak |

Item inventory merepresentasikan satu item di satu jenis lokasi. Properti utama pada
baris inventory mencakup `id_inventory_item`, `id_item`, `id_jenis_lokasi`,
`kode_item`, `nama_item`, `uom`, `safety_stock`, `nama_jenis_item`,
`nama_jenis_lokasi`, `saldo`, `stok_masuk`, `stok_keluar`, `stok_koreksi`,
`jumlah_rusak`, `jumlah_baik`, `status_ketersediaan`, dan `tanggal_update`.
`jumlah_baik` dihitung sebagai `saldo - jumlah_rusak`.

Penyesuaian:

```json
{
  "stok_fisik": 12,
  "alasan": "Hasil opname",
  "pic": "Nama PIC"
}
```

`stok_fisik` adalah jumlah fisik barang baik, bilangan bulat minimal 0.
`alasan` dan `pic` wajib; maksimal 255 dan 100 karakter.

Perubahan barang rusak:

```json
{
  "aksi": "tandai",
  "jumlah": 2,
  "alasan": "Opsional kecuali aksi buang",
  "pic": "Nama PIC"
}
```

`aksi`: `tandai`, `pulihkan`, atau `buang`; `jumlah` bilangan bulat minimal 1;
`pic` wajib. `alasan` wajib untuk `buang`. Operasi yang melebihi stok tersedia
ditolak. Kedua endpoint perubahan mengembalikan `data` inventory terbaru dan
object `log`.

`GET /inventory-item/by-item/:idItem` mengembalikan `data.total_stok`, `data.item`,
dan `data.per_lokasi`. Log mempunyai field `jenis_log`, `jumlah`, kondisi saldo
dan rusak sebelum/sesudah, selisih, alasan, PIC, dan tanggal.

### Inventory APD

`GET /inventory-apd` mendukung query:

| Parameter | Keterangan |
| --- | --- |
| `search` | Pencarian sebagian kode atau nama APD |
| `lokasi` | Filter berdasarkan `id_jenis_lokasi` |
| `status` | `Aman`, `Menipis`, atau `Habis` (tidak peka huruf besar/kecil) |

Status dihitung dari stok: `Habis` jika 0, `Menipis` jika 1–5, `Aman` jika lebih
dari 5. Parameter kosong atau status yang tidak dikenal diabaikan. Respons berisi
array `data` dengan `id_inventory_apd`, `id_apd`, `id_jenis_lokasi`, `stok`,
`status_stok`, informasi APD/lokasi, dan `tanggal_update`.

### Inventory Mesin

`GET /inventory-mesin` adalah endpoint baca-saja. Data berasal dari registrasi mesin,
bukan tabel inventory mesin terpisah. Setiap baris berisi antara lain
`id_inventory_mesin`, `id_registrasi_mesin`, `id_mesin`, `id_ruangan`,
`kode_mesin`, `nama_mesin`, `id_jenis_mesin`, `nama_jenis_mesin`, `nama_ruangan`,
`status_mesin`, `tanggal_input`, `tanggal_kalibrasi`, `next_due`, `keterangan`,
`status_kalibrasi`, dan `sisa_hari`. Perubahan dilakukan lewat Registrasi Mesin.

## Transaksi

### Transaksi Item

| Method dan path | Keterangan |
| --- | --- |
| `GET /transaksi-item` | Riwayat transaksi per baris item |
| `POST /transaksi-item` | Menyimpan satu transaksi dengan satu atau lebih item |
| `DELETE /transaksi-item/:id` | Menghapus satu baris transaksi dan membalik efek stoknya |

Body:

```json
{
  "tanggal_transaksi": "2026-12-03",
  "sumber_transaksi": "Supplier / PIC",
  "id_jenis_lokasi": 1,
  "jenis_transaksi": "masuk",
  "details": [
    {
      "id_item": 1,
      "jumlah": 10,
      "keterangan": "Opsional"
    }
  ]
}
```

Tanggal harus `YYYY-MM-DD`; sumber transaksi wajib (maksimal 150 karakter); lokasi
wajib; `details` berisi 1–200 baris. Setiap detail memerlukan `id_item`, `jumlah`
(bilangan bulat 1 atau lebih), dan jenis `masuk`/`keluar`. Jenis transaksi dapat
diberikan pada header sebagai default, atau pada tiap detail untuk mengesampingkan
default. `masuk` hanya dapat dicatat ke jenis lokasi `Office`. Stok keluar tidak
boleh melebihi stok baik yang tersedia. Baris transaksi dan perubahan stok
disimpan atomik.

### Transaksi APD

| Method dan path | Keterangan |
| --- | --- |
| `GET /transaksi-apd` | Riwayat transaksi per baris APD |
| `POST /transaksi-apd` | Menyimpan satu transaksi dengan satu atau lebih APD |
| `DELETE /transaksi-apd/:id` | Menghapus satu baris transaksi dan membalik efek stoknya |

Body:

```json
{
  "jenis_transaksi": "keluar",
  "tanggal_transaksi": "2026-12-03",
  "nama_lengkap": "Nama PIC",
  "id_jenis_lokasi": 2,
  "details": [
    {
      "id_apd": 1,
      "jumlah": 3,
      "keterangan": "Opsional"
    }
  ]
}
```

Jenis transaksi harus `masuk`/`keluar`; tanggal format `YYYY-MM-DD`; PIC dan lokasi
wajib; `details` berisi 1–200 baris dengan `id_apd` dan jumlah minimal 1.
`masuk` hanya untuk lokasi `Office`; `keluar` mendistribusikan dari `Office` ke
lokasi tujuan selain `Office`. Stok Office harus mencukupi. Payload lama satu APD
tanpa array `details` juga diterima dengan `id_apd`, `jumlah`, dan `keterangan`
di tingkat teratas.

Pada kedua API transaksi, respons create menggunakan HTTP `201` dengan array baris
transaksi di `data`. Penghapusan membalik mutasi inventory dalam transaksi database
yang sama; penghapusan ditolak jika stok sudah digunakan dan tidak dapat dibalik.

## Operasional Mesin

### Registrasi Mesin

| Method dan path | Keterangan |
| --- | --- |
| `GET /registrasi-mesin` | Daftar registrasi, diurutkan berdasarkan kode mesin |
| `GET /registrasi-mesin/search?q=...` | Cari berdasarkan kode/nama mesin atau nama ruangan |
| `GET /registrasi-mesin/belum-terdaftar` | Daftar master mesin yang belum diregistrasi |
| `POST /registrasi-mesin` | Registrasi mesin |
| `PUT /registrasi-mesin/:id` | Mengubah ruangan, status, jadwal, atau keterangan |
| `DELETE /registrasi-mesin/:id` | Menghapus registrasi |

Search menerima `q` minimal 2 karakter; panjang pencarian dibatasi 100 karakter.
Payload registrasi:

```json
{
  "id_mesin": 1,
  "id_ruangan": 2,
  "status_mesin": "tersedia",
  "tanggal_kalibrasi": "2026-12-01",
  "next_due": "2027-12-01",
  "keterangan": "Opsional"
}
```

`id_mesin`, `id_ruangan`, dan `status_mesin` wajib saat create. Status yang diterima:
`tersedia`, `dipinjam`, `perbaikan`, `rusak`, `delisting`, `kalibrasi`.
Tanggal memakai `YYYY-MM-DD`; tanggal dan `next_due` opsional, dan `next_due` tidak
boleh lebih awal daripada tanggal kalibrasi.

Pada update, field yang tidak dikirim tetap memakai nilai lama. Kirim `null` atau
string kosong untuk mengosongkan `tanggal_kalibrasi`, `next_due`, atau
`keterangan`. Mesin pada registrasi tidak dapat diganti. Satu mesin hanya boleh
memiliki satu registrasi aktif.

Setiap create/update/delete dan perubahan status, ruangan, atau jadwal kalibrasi
mencatat riwayat secara atomik bersama perubahan registrasinya. Identitas pencatat
diambil dari klaim `username` token. Backend meneruskan token tersebut dan NIK ke
API detail karyawan untuk mengambil `nama`, kemudian menyimpan snapshot `nik` dan
`nama_user` pada riwayat; identitas tidak dikirim melalui request body. Jika API
detail karyawan gagal atau tidak mengembalikan nama, operasi gagal dengan HTTP `502`.

Response baris registrasi mencakup ID, ID mesin/ruangan, status, tanggal kalibrasi,
`next_due`, `keterangan`, `status_kalibrasi`, `sisa_hari`, nama/kode/jenis mesin,
nama ruangan, object `mesin`/`ruangan`, serta `createdAt`/`updatedAt`.

### Kalibrasi Mesin

| Method dan path | Keterangan |
| --- | --- |
| `GET /kalibrasi-mesin` | Daftar jadwal kalibrasi dari registrasi mesin |

Endpoint ini hanya baca-saja. Jadwal diubah melalui `PUT /registrasi-mesin/:id`.
Status dihitung menurut WIB: tanpa `next_due` = `Belum Kalibrasi`; tanggal lewat =
`Expired`; jatuh tempo dalam 0–30 hari = `Next Due`; lebih dari 30 hari = `Aman`.
Baris respons mencakup `id_kalibrasi`, `id_registrasi_mesin`, informasi mesin,
`tanggal_kalibrasi`, `next_due`, `catatan`, `status_kalibrasi`, dan `sisa_hari`.

### Riwayat Mesin

| Method dan path | Keterangan |
| --- | --- |
| `GET /riwayat-mesin` | Daftar aktivitas terbaru lebih dulu |
| `GET /riwayat-mesin/:id` | Detail satu aktivitas |

Riwayat dibuat otomatis oleh operasi Registrasi Mesin dan tidak dapat ditulis,
diubah, atau dihapus lewat endpoint riwayat. Data daftar memuat waktu WIB,
identitas mesin, aktivitas, detail, status, nama pengguna, dan NIK. Field `user`
berisi nama pengguna (atau NIK untuk riwayat lama); `nama_user` dan `nik` juga
tersedia. Detail juga menyertakan `catatan` dan `waktu_iso`.

## Status HTTP dan error umum

| Status | Arti umum |
| --- | --- |
| `200` | Request berhasil |
| `201` | Data/transaksi berhasil dibuat |
| `400` | Body tidak valid, field wajib kosong, atau aturan bisnis dilanggar |
| `401` | Token tidak ada atau identitas pencatat tidak ditemukan |
| `403` | Token gagal diverifikasi |
| `404` | Data berdasarkan ID tidak ditemukan |
| `409` | Duplikasi, foreign key sedang digunakan, atau saldo tidak mencukupi |
| `503` | Konflik/deadlock stok; request dapat dicoba ulang |
| `502` | API detail karyawan gagal atau tidak memberikan nama pengguna |
| `500` | Kesalahan server/database yang tidak ditangani sebagai validasi |

## Contoh request

```bash
curl -X GET "http://localhost:6969/inventory/api/inventory-mesin" \
  -H "Authorization: Bearer <token>" \
  -H "Accept: application/json"
```

```bash
curl -X POST "http://localhost:6969/inventory/api/master-ruangan" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d "{\"kode_ruangan\":\"R-01\",\"nama_ruangan\":\"Ruang Produksi\"}"
```
