import Mesin from "../../models/master/mesinModel.js";
import JenisMesin from "../../models/master/jenisMesinModel.js";

const STATUS_AKTIF = ["aktif", "nonaktif"];

/* ── Helper ──────────────────────────────────────────────── */

// Sertakan jenis mesin agar frontend menerima nama_jenis_mesin
const includeJenis = [{
  model: JenisMesin,
  as: "jenis_mesin",
  attributes: ["id_jenis_mesin", "nama_jenis_mesin"]
}];

// Frontend membaca item.nama_jenis_mesin (datar) dan item.jenis_mesin (cadangan),
// jadi keduanya dikirim.
const keDto = (row) => {
  const d = row.get({ plain: true });
  return { ...d, nama_jenis_mesin: d.jenis_mesin?.nama_jenis_mesin ?? null };
};

const bersihkan = (body = {}) => {
  const payload = {
    kode_mesin:     String(body.kode_mesin ?? "").trim().toUpperCase(),
    nama_mesin:     String(body.nama_mesin ?? "").trim(),
    id_jenis_mesin: Number(body.id_jenis_mesin),
    merk:           String(body.merk ?? "").trim() || null,
    spesifikasi:    String(body.spesifikasi ?? "").trim() || null
  };

  // status_aktif hanya diproses jika dikirim: saat tambah default 'aktif' (dari model),
  // saat edit nilai lama dipertahankan.
  if (body.status_aktif !== undefined && String(body.status_aktif).trim() !== "") {
    payload.status_aktif = String(body.status_aktif).trim().toLowerCase();
  }

  return payload;
};

const validasi = (p) => {
  if (!p.kode_mesin) return "Kode mesin wajib diisi";
  if (p.kode_mesin.length > 30) return "Kode mesin maksimal 30 karakter";
  if (!p.nama_mesin) return "Nama mesin wajib diisi";
  if (p.nama_mesin.length > 150) return "Nama mesin maksimal 150 karakter";
  if (!Number.isInteger(p.id_jenis_mesin) || p.id_jenis_mesin <= 0) return "Jenis mesin wajib dipilih";
  if (p.merk && p.merk.length > 100) return "Merk maksimal 100 karakter";
  if (p.status_aktif !== undefined && !STATUS_AKTIF.includes(p.status_aktif)) return "Status aktif tidak valid";
  return null;
};

const tanganiError = (err, res, pesanDefault, pesanFk) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Kode mesin sudah digunakan" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: pesanFk || "Data terkait tidak valid" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

export const getMesin = async (req, res) => {
  try {
    const rows = await Mesin.findAll({
      include: includeJenis,
      order: [["kode_mesin", "ASC"]]
    });
    res.json({ success: true, message: "Data mesin berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data mesin");
  }
};

export const getMesinById = async (req, res) => {
  try {
    const row = await Mesin.findByPk(req.params.id, { include: includeJenis });
    if (!row) return res.status(404).json({ success: false, message: "Data mesin tidak ditemukan" });

    res.json({ success: true, message: "Data mesin berhasil diambil", data: keDto(row) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data mesin");
  }
};

export const createMesin = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const jenis = await JenisMesin.findByPk(payload.id_jenis_mesin);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis mesin tidak ditemukan" });

    const dibuat = await Mesin.create(payload);
    const data = await Mesin.findByPk(dibuat.id_mesin, { include: includeJenis });
    res.status(201).json({ success: true, message: "Data mesin berhasil ditambahkan", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data mesin", "Jenis mesin tidak valid");
  }
};

export const updateMesin = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const mesin = await Mesin.findByPk(req.params.id);
    if (!mesin) return res.status(404).json({ success: false, message: "Data mesin tidak ditemukan" });

    const jenis = await JenisMesin.findByPk(payload.id_jenis_mesin);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis mesin tidak ditemukan" });

    await mesin.update(payload);

    const data = await Mesin.findByPk(mesin.id_mesin, { include: includeJenis });
    res.json({ success: true, message: "Data mesin berhasil diperbarui", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui data mesin", "Jenis mesin tidak valid");
  }
};

export const deleteMesin = async (req, res) => {
  try {
    const mesin = await Mesin.findByPk(req.params.id);
    if (!mesin) return res.status(404).json({ success: false, message: "Data mesin tidak ditemukan" });

    await mesin.destroy();
    res.json({ success: true, message: "Data mesin berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data mesin", "Mesin masih digunakan oleh data lain");
  }
};