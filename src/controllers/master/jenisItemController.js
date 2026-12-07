import JenisItem from "../../models/master/jenisItemModel.js";

const bersihkan = (body = {}) => ({
  nama_jenis_item: String(body.nama_jenis_item ?? "").trim(),
  kode_prefix: String(body.kode_prefix ?? "").trim().toUpperCase(),
  keterangan: String(body.keterangan ?? "").trim() || null
});

const validasi = ({ nama_jenis_item, kode_prefix }) => {
  if (!nama_jenis_item) return "Nama jenis item wajib diisi";
  if (!kode_prefix) return "Kode prefix wajib diisi";
  if (kode_prefix.length > 10) return "Kode prefix maksimal 10 karakter";
  return null;
};

const tanganiError = (err, res, pesanDefault) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Kode prefix sudah digunakan" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: "Jenis item masih digunakan oleh data lain" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

export const getJenisItem = async (req, res) => {
  try {
    const data = await JenisItem.findAll({ order: [["nama_jenis_item", "ASC"]] });
    res.json({ success: true, message: "Data jenis item berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data jenis item");
  }
};

export const getJenisItemById = async (req, res) => {
  try {
    const data = await JenisItem.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis item tidak ditemukan" });

    res.json({ success: true, message: "Data jenis item berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data jenis item");
  }
};

export const createJenisItem = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisItem.create(payload);
    res.status(201).json({ success: true, message: "Data jenis item berhasil ditambahkan", data });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data jenis item");
  }
};

export const updateJenisItem = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisItem.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis item tidak ditemukan" });

    await data.update(payload);
    res.json({ success: true, message: "Data jenis item berhasil diupdate", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengupdate data jenis item");
  }
};

export const deleteJenisItem = async (req, res) => {
  try {
    const data = await JenisItem.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis item tidak ditemukan" });

    await data.destroy();
    res.json({ success: true, message: "Data jenis item berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data jenis item");
  }
};