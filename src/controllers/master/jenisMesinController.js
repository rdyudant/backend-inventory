import JenisMesin from "../../models/master/jenisMesinModel.js";

const bersihkan = (body = {}) => {
  const payload = {
    nama_jenis_mesin: String(body.nama_jenis_mesin ?? "").trim().replace(/\s+/g, " ")
  };

  // keterangan hanya diproses jika memang dikirim. Jika tidak dikirim (misalnya form
  // belum punya inputnya), nilai lama di database tidak ikut terhapus saat edit.
  if (body.keterangan !== undefined) {
    payload.keterangan = String(body.keterangan ?? "").trim() || null;
  }

  return payload;
};

const validasi = ({ nama_jenis_mesin }) => {
  if (!nama_jenis_mesin) return "Nama jenis mesin wajib diisi";
  if (nama_jenis_mesin.length > 100) return "Nama jenis mesin maksimal 100 karakter";
  return null;
};

const tanganiError = (err, res, pesanDefault) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Nama jenis mesin sudah digunakan" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: "Jenis mesin masih digunakan oleh data mesin" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

export const getJenisMesin = async (req, res) => {
  try {
    const data = await JenisMesin.findAll({ order: [["nama_jenis_mesin", "ASC"]] });
    res.json({ success: true, message: "Data jenis mesin berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data jenis mesin");
  }
};

export const createJenisMesin = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisMesin.create(payload);
    res.status(201).json({ success: true, message: "Data jenis mesin berhasil ditambahkan", data });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data jenis mesin");
  }
};

// id_jenis_mesin yang ikut terkirim di body saat edit diabaikan; yang dipakai id dari URL
export const updateJenisMesin = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisMesin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis mesin tidak ditemukan" });

    await data.update(payload);
    res.json({ success: true, message: "Data jenis mesin berhasil diperbarui", data });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui data jenis mesin");
  }
};

export const deleteJenisMesin = async (req, res) => {
  try {
    const data = await JenisMesin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis mesin tidak ditemukan" });

    await data.destroy();
    res.json({ success: true, message: "Data jenis mesin berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data jenis mesin");
  }
};