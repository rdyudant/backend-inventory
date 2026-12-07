import TxApd from "../../models/transaksi/txApdModel.js";
import Apd from "../../models/master/apdModel.js";
import JenisLokasi from "../../models/master/jenisLokasiModel.js";
import { cariLokasiPusat, periksaAturanLokasi, catatMutasiApd, batalkanMutasiApd } from "../inventory/invApdService.js";

const JENIS_TRANSAKSI = ["masuk", "keluar"];
const MAKS_BARIS = 200;
const MAKS_JUMLAH = 2147483647;
const MAKS_PERCOBAAN = 3;

/* ── Helper ──────────────────────────────────────────────── */

const includeRelasi = [
  { model: Apd, as: "apd", attributes: ["id_apd", "kode_apd", "nama_apd", "kategori", "uom"] },
  { model: JenisLokasi, as: "jenis_lokasi", attributes: ["id_jenis_lokasi", "nama_jenis_lokasi"] }
];

// Frontend membaca item.apd.{nama_apd,kode_apd,uom} dan item.jenis_lokasi.nama_jenis_lokasi (bersarang);
// nama datarnya ikut dikirim sebagai kemudahan.
const keDto = (row) => {
  const d = row.get({ plain: true });
  return {
    ...d,
    kode_apd:          d.apd?.kode_apd ?? null,
    nama_apd:          d.apd?.nama_apd ?? null,
    uom:               d.apd?.uom ?? null,
    nama_jenis_lokasi: d.jenis_lokasi?.nama_jenis_lokasi ?? null
  };
};

const tanggalValid = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

/*
 * Membersihkan dan memvalidasi body.
 * Bentuk body yang diterima:
 *   { jenis_transaksi, tanggal_transaksi, nama_lengkap, id_jenis_lokasi,
 *     details: [{ id_apd, jumlah, keterangan? }] }
 * Bentuk lama (satu APD, tanpa details) juga diterima:
 *   { ..., id_apd, jumlah, keterangan }
 * Mengembalikan { header, baris } jika valid, atau { pesan } jika tidak.
 */
const siapkan = (body = {}) => {
  const header = {
    jenis_transaksi:   String(body.jenis_transaksi ?? "").trim().toLowerCase(),
    tanggal_transaksi: String(body.tanggal_transaksi ?? "").trim().slice(0, 10),
    nama_lengkap:      String(body.nama_lengkap ?? "").trim().replace(/\s+/g, " "),
    id_jenis_lokasi:   Number(body.id_jenis_lokasi)
  };

  if (!JENIS_TRANSAKSI.includes(header.jenis_transaksi)) return { pesan: "Jenis transaksi harus masuk atau keluar" };
  if (!tanggalValid(header.tanggal_transaksi)) return { pesan: "Tanggal transaksi wajib diisi (format YYYY-MM-DD)" };
  if (!header.nama_lengkap) return { pesan: "Nama lengkap / PIC wajib diisi" };
  if (header.nama_lengkap.length > 150) return { pesan: "Nama lengkap / PIC maksimal 150 karakter" };
  if (!Number.isInteger(header.id_jenis_lokasi) || header.id_jenis_lokasi <= 0) return { pesan: "Jenis lokasi wajib dipilih" };

  let details = Array.isArray(body.details) ? body.details : null;
  if (!details && body.id_apd !== undefined) {
    details = [{ id_apd: body.id_apd, jumlah: body.jumlah, keterangan: body.keterangan }];
  }
  details = details ?? [];

  if (!details.length) return { pesan: "Tambahkan minimal 1 APD" };
  if (details.length > MAKS_BARIS) return { pesan: `Maksimal ${MAKS_BARIS} APD dalam satu transaksi` };

  const baris = [];
  for (let i = 0; i < details.length; i++) {
    const d = details[i] ?? {};
    const no = i + 1;

    const id_apd = Number(d.id_apd);
    const jumlah = Number(d.jumlah);

    if (!Number.isInteger(id_apd) || id_apd <= 0) return { pesan: `Baris ${no}: APD wajib dipilih` };
    if (!Number.isInteger(jumlah) || jumlah < 1) return { pesan: `Baris ${no}: jumlah harus bilangan bulat minimal 1` };
    if (jumlah > MAKS_JUMLAH) return { pesan: `Baris ${no}: jumlah terlalu besar` };

    baris.push({ id_apd, jumlah, keterangan: String(d.keterangan ?? "").trim() || null });
  }

  return { header, baris };
};

// Urutan pemrosesan stok berdasarkan id_apd (tetap), agar dua transaksi bersamaan tidak saling mengunci
const urutkanUntukStok = (baris) => [...baris].sort((a, b) => a.id_apd - b.id_apd);

// Menjalankan database transaction; diulang jika MySQL membatalkannya karena deadlock
const jalankanTransaksi = async (fn) => {
  for (let percobaan = 1; ; percobaan++) {
    try {
      return await TxApd.sequelize.transaction(fn);
    } catch (err) {
      const kode = err?.parent?.code ?? err?.original?.code;
      if (kode !== "ER_LOCK_DEADLOCK" || percobaan >= MAKS_PERCOBAAN) throw err;
    }
  }
};

const tanganiError = (err, res, pesanDefault, pesanFk) => {
  if (err.name === "StokApdTidakCukupError") {
    return res.status(409).json({ success: false, message: err.message });
  }
  if (err.name === "PermintaanStokApdError") {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: pesanFk || "Data terkait tidak valid" });
  }
  const kode = err?.parent?.code ?? err?.original?.code;
  if (kode === "ER_LOCK_DEADLOCK" || kode === "ER_LOCK_WAIT_TIMEOUT") {
    return res.status(503).json({ success: false, message: "Sistem sedang sibuk memproses stok, silakan coba lagi" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

// Riwayat: satu elemen per baris APD, transaksi terbaru di atas
export const getTransaksiApd = async (req, res) => {
  try {
    const rows = await TxApd.findAll({
      include: includeRelasi,
      order: [["tanggal_transaksi", "DESC"], ["id_transaksi_apd", "DESC"]]
    });
    res.json({ success: true, message: "Data transaksi APD berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data transaksi APD");
  }
};

/*
 * Simpan satu transaksi yang berisi banyak APD.
 *   masuk  : lokasi harus Office; stok Office bertambah
 *   keluar : lokasi adalah tujuan distribusi (bukan Office); stok Office berkurang, stok tujuan bertambah
 * Baris transaksi DAN perubahan stoknya berada dalam satu database transaction:
 * jika satu baris gagal (misalnya stok Office tidak cukup), tidak ada yang tersimpan.
 */
export const createTransaksiApd = async (req, res) => {
  const { header, baris, pesan } = siapkan(req.body);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const pusat = await cariLokasiPusat();
    periksaAturanLokasi({ jenis: header.jenis_transaksi, id_jenis_lokasi: header.id_jenis_lokasi, pusat });

    const lokasi = await JenisLokasi.findByPk(header.id_jenis_lokasi);
    if (!lokasi) return res.status(400).json({ success: false, message: "Jenis lokasi tidak ditemukan" });

    const idApd = [...new Set(baris.map(b => b.id_apd))];
    const ditemukan = await Apd.findAll({
      attributes: ["id_apd", "kode_apd", "nama_apd"],
      where: { id_apd: idApd },
      raw: true
    });
    const labelApd = new Map(ditemukan.map(a => [a.id_apd, `${a.kode_apd} - ${a.nama_apd}`]));
    const hilang = idApd.filter(id => !labelApd.has(id));
    if (hilang.length) {
      return res.status(400).json({ success: false, message: `APD tidak ditemukan (ID: ${hilang.join(", ")})` });
    }

    const ids = await jalankanTransaksi(async (t) => {
      // 1. simpan baris transaksi sesuai urutan di form
      const dibuat = [];
      for (const b of baris) {
        const row = await TxApd.create({ ...header, ...b }, { transaction: t });
        dibuat.push(row.id_transaksi_apd);
      }

      // 2. terapkan efeknya ke stok (urutan tetap, lihat urutkanUntukStok)
      for (const b of urutkanUntukStok(baris)) {
        try {
          await catatMutasiApd({
            id_apd: b.id_apd,
            jenis: header.jenis_transaksi,
            id_jenis_lokasi: header.id_jenis_lokasi,
            jumlah: b.jumlah,
            pusat
          }, t);
        } catch (err) {
          // Sebut APD yang bermasalah agar jelas baris mana yang ditolak
          if (err.name === "StokApdTidakCukupError") err.message = `${labelApd.get(b.id_apd)}: ${err.message}`;
          throw err;
        }
      }

      return dibuat;
    });

    const data = await TxApd.findAll({
      where: { id_transaksi_apd: ids },
      include: includeRelasi,
      order: [["id_transaksi_apd", "ASC"]]
    });

    res.status(201).json({
      success: true,
      message: `Transaksi APD berhasil disimpan (${ids.length} APD)`,
      data: data.map(keDto)
    });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan transaksi APD", "APD atau jenis lokasi tidak valid");
  }
};

/*
 * Menghapus satu baris APD dari riwayat, sekaligus membatalkan efeknya pada stok:
 *   - transaksi masuk dihapus  : stok Office dikurangi; ditolak jika stok itu sudah didistribusikan
 *   - transaksi keluar dihapus : stok dikembalikan ke Office, stok lokasi tujuan dikurangi
 */
export const deleteTransaksiApd = async (req, res) => {
  try {
    const pusat = await cariLokasiPusat();

    const terhapus = await jalankanTransaksi(async (t) => {
      const row = await TxApd.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!row) return false;

      await batalkanMutasiApd({
        id_apd: row.id_apd,
        jenis: row.jenis_transaksi,
        id_jenis_lokasi: row.id_jenis_lokasi,
        jumlah: row.jumlah,
        pusat
      }, t);

      await row.destroy({ transaction: t });
      return true;
    });

    if (!terhapus) return res.status(404).json({ success: false, message: "Data transaksi tidak ditemukan" });

    res.json({ success: true, message: "Transaksi berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus transaksi APD");
  }
};