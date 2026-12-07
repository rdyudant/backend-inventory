import Apd from "../../models/master/apdModel.js";
import JenisItem from "../../models/master/jenisItemModel.js";

// Harus sama dengan pilihan Kategori di frontend dan ENUM di tabel
const KATEGORI_APD = ["Operasional", "Safety K3", "ISO"];

/* ── Helper ──────────────────────────────────────────────── */

// Sertakan jenis item agar frontend menerima nama_jenis_item
const includeJenis = [{
  model: JenisItem,
  as: "jenis_item",
  attributes: ["id_jenis_item", "nama_jenis_item", "kode_prefix"]
}];

// Frontend membaca item.nama_jenis_item (datar) dan item.jenis_item (cadangan),
// jadi keduanya dikirim.
const keDto = (row) => {
  const d = row.get({ plain: true });
  return { ...d, nama_jenis_item: d.jenis_item?.nama_jenis_item ?? null };
};

const bersihkan = (body = {}) => {
  const kategoriInput = String(body.kategori ?? "").trim().toLowerCase();

  return {
    kode_apd:      String(body.kode_apd ?? "").trim(),
    nama_apd:      String(body.nama_apd ?? "").trim().replace(/\s+/g, " "),
    id_jenis_item: Number(body.id_jenis_item),
    // dicocokkan tanpa membedakan huruf besar/kecil, lalu disimpan sesuai penulisan baku
    kategori:      KATEGORI_APD.find(k => k.toLowerCase() === kategoriInput) ?? "",
    uom:           String(body.uom ?? "").trim()
  };
};

const validasi = (p) => {
  if (!p.kode_apd) return "Kode APD wajib diisi";
  if (p.kode_apd.length > 30) return "Kode APD maksimal 30 karakter";
  if (!p.nama_apd) return "Nama APD wajib diisi";
  if (p.nama_apd.length > 150) return "Nama APD maksimal 150 karakter";
  if (!Number.isInteger(p.id_jenis_item) || p.id_jenis_item <= 0) return "Jenis item wajib dipilih";
  if (!p.kategori) return `Kategori wajib dipilih (${KATEGORI_APD.join(", ")})`;
  if (!p.uom) return "UOM wajib diisi";
  if (p.uom.length > 20) return "UOM maksimal 20 karakter";
  return null;
};

const tanganiError = (err, res, pesanDefault, pesanFk) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Kode APD sudah digunakan, gunakan kode lain" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: pesanFk || "Data terkait tidak valid" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

export const getApd = async (req, res) => {
  try {
    const rows = await Apd.findAll({
      include: includeJenis,
      order: [["kode_apd", "ASC"]]
    });
    res.json({ success: true, message: "Data APD berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data APD");
  }
};

// Dipakai tombol Detail di frontend: GET /master-apd/:id
export const getApdById = async (req, res) => {
  try {
    const row = await Apd.findByPk(req.params.id, { include: includeJenis });
    if (!row) return res.status(404).json({ success: false, message: "Data APD tidak ditemukan" });

    res.json({ success: true, message: "Data APD berhasil diambil", data: keDto(row) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data APD");
  }
};

export const createApd = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const jenis = await JenisItem.findByPk(payload.id_jenis_item);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis item tidak ditemukan" });

    const dibuat = await Apd.create(payload);
    const data = await Apd.findByPk(dibuat.id_apd, { include: includeJenis });
    res.status(201).json({ success: true, message: "Data APD berhasil ditambahkan", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data APD", "Jenis item tidak valid");
  }
};

export const updateApd = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const apd = await Apd.findByPk(req.params.id);
    if (!apd) return res.status(404).json({ success: false, message: "Data APD tidak ditemukan" });

    const jenis = await JenisItem.findByPk(payload.id_jenis_item);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis item tidak ditemukan" });

    await apd.update(payload);

    const data = await Apd.findByPk(apd.id_apd, { include: includeJenis });
    res.json({ success: true, message: "Data APD berhasil diperbarui", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui data APD", "Jenis item tidak valid");
  }
};

export const deleteApd = async (req, res) => {
  try {
    const apd = await Apd.findByPk(req.params.id);
    if (!apd) return res.status(404).json({ success: false, message: "Data APD tidak ditemukan" });

    await apd.destroy();
    res.json({ success: true, message: "Data APD berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data APD", "APD masih digunakan oleh data lain");
  }
};