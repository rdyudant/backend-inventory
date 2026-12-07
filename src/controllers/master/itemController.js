import Item from "../../models/master/itemModel.js";
import JenisItem from "../../models/master/jenisItemModel.js";

const TIPE_PEMAKAIAN = ["consumable", "non_consumable"];

/* ── Helper ──────────────────────────────────────────────── */

// Sertakan data jenis item agar frontend menerima nama_jenis_item
const includeJenis = [{
  model: JenisItem,
  as: "jenis_item",
  attributes: ["id_jenis_item", "nama_jenis_item", "kode_prefix"]
}];

// Frontend membaca item.nama_jenis_item (datar), jadi diratakan di sini.
// Objek jenis_item tetap ikut dikirim karena frontend juga memakainya sebagai cadangan.
const keDto = (row) => {
  const d = row.get({ plain: true });
  return { ...d, nama_jenis_item: d.jenis_item?.nama_jenis_item ?? null };
};

const bersihkan = (body = {}) => ({
  kode_item:      String(body.kode_item ?? "").trim(),
  nama_item:      String(body.nama_item ?? "").trim(),
  id_jenis_item:  Number(body.id_jenis_item),
  tipe_pemakaian: String(body.tipe_pemakaian ?? "").trim().toLowerCase(),
  uom:            String(body.uom ?? "").trim() || null,
  safety_stock:   body.safety_stock === "" || body.safety_stock == null ? 0 : Number(body.safety_stock),
  keterangan:     String(body.keterangan ?? "").trim() || null
});

const validasi = (p) => {
  if (!p.kode_item) return "Kode item wajib diisi";
  if (p.kode_item.length > 30) return "Kode item maksimal 30 karakter";
  if (!p.nama_item) return "Nama item wajib diisi";
  if (p.nama_item.length > 255) return "Nama item maksimal 255 karakter";
  if (!Number.isInteger(p.id_jenis_item) || p.id_jenis_item <= 0) return "Jenis item wajib dipilih";
  if (!TIPE_PEMAKAIAN.includes(p.tipe_pemakaian)) return "Tipe pemakaian tidak valid";
  if (p.uom && p.uom.length > 20) return "UOM maksimal 20 karakter";
  if (!Number.isInteger(p.safety_stock) || p.safety_stock < 0) return "Safety stock harus bilangan bulat 0 atau lebih";
  return null;
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/*
 * Kode item = kode_prefix jenis + nomor urut 3 digit (APD001, APD002, ...).
 * Nomor berikutnya diambil dari nomor TERBESAR yang sudah ada, bukan dari jumlah data,
 * sehingga tetap benar setelah ada item yang dihapus.
 */
const buatKodeBerikutnya = async (jenis) => {
  const rows = await Item.findAll({
    attributes: ["kode_item"],
    where: { id_jenis_item: jenis.id_jenis_item },
    raw: true
  });

  const pola = new RegExp(`^${escapeRegex(jenis.kode_prefix)}(\\d+)$`);
  let maks = 0;
  for (const r of rows) {
    const m = pola.exec(r.kode_item);
    if (m) maks = Math.max(maks, Number(m[1]));
  }
  return `${jenis.kode_prefix}${String(maks + 1).padStart(3, "0")}`;
};

const tanganiError = (err, res, pesanDefault, pesanFk) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Kode item bentrok dengan data lain, silakan simpan ulang" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: pesanFk || "Data terkait tidak valid" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

export const getItem = async (req, res) => {
  try {
    const rows = await Item.findAll({
      include: includeJenis,
      order: [["kode_item", "ASC"]]
    });
    res.json({ success: true, message: "Data item berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data item");
  }
};

export const getItemById = async (req, res) => {
  try {
    const row = await Item.findByPk(req.params.id, { include: includeJenis });
    if (!row) return res.status(404).json({ success: false, message: "Data item tidak ditemukan" });

    res.json({ success: true, message: "Data item berhasil diambil", data: keDto(row) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data item");
  }
};

// Pratinjau kode untuk form: GET /master-item/next-kode/:idJenisItem
export const getKodeItemBerikutnya = async (req, res) => {
  try {
    const jenis = await JenisItem.findByPk(req.params.idJenisItem);
    if (!jenis) return res.status(404).json({ success: false, message: "Jenis item tidak ditemukan" });

    const kode_item = await buatKodeBerikutnya(jenis);
    res.json({ success: true, message: "Kode item berhasil dibuat", data: { kode_item } });
  } catch (err) {
    tanganiError(err, res, "Gagal membuat kode item");
  }
};

export const createItem = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const jenis = await JenisItem.findByPk(payload.id_jenis_item);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis item tidak ditemukan" });

    const dibuat = await Item.create(payload);
    const data = await Item.findByPk(dibuat.id_item, { include: includeJenis });
    res.status(201).json({ success: true, message: "Data item berhasil ditambahkan", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data item", "Jenis item tidak valid");
  }
};

export const updateItem = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const item = await Item.findByPk(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Data item tidak ditemukan" });

    const jenis = await JenisItem.findByPk(payload.id_jenis_item);
    if (!jenis) return res.status(400).json({ success: false, message: "Jenis item tidak ditemukan" });

    // Kode lama dipertahankan. Kode dibuat ulang hanya jika jenis item diganti,
    // supaya prefix kode tetap sesuai dengan jenisnya.
    let kode_item = item.kode_item;
    if (item.id_jenis_item !== payload.id_jenis_item) {
      kode_item = await buatKodeBerikutnya(jenis);
    }

    await item.update({ ...payload, kode_item });

    const data = await Item.findByPk(item.id_item, { include: includeJenis });
    res.json({ success: true, message: "Data item berhasil diupdate", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengupdate data item", "Jenis item tidak valid");
  }
};

export const deleteItem = async (req, res) => {
  try {
    const item = await Item.findByPk(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Data item tidak ditemukan" });

    await item.destroy();
    res.json({ success: true, message: "Data item berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data item", "Item masih digunakan oleh data lain");
  }
};