import Ruangan from "../../models/master/ruanganModel.js";

const bersihkan = (body = {}) => {
  const payload = {
    kode_ruangan: String(body.kode_ruangan ?? "").trim(),
    nama_ruangan: String(body.nama_ruangan ?? "").trim().replace(/\s+/g, " ")
  };

  // keterangan hanya diproses jika dikirim, supaya edit yang tidak menyertakannya
  // tidak menghapus nilai lama. Kosong atau hanya spasi disimpan sebagai NULL.
  if (body.keterangan !== undefined) {
    payload.keterangan = String(body.keterangan ?? "").trim() || null;
  }

  return payload;
};

const validasi = ({ kode_ruangan, nama_ruangan }) => {
  if (!kode_ruangan) return "Kode ruangan wajib diisi";
  if (kode_ruangan.length > 30) return "Kode ruangan maksimal 30 karakter";
  if (!nama_ruangan) return "Nama ruangan wajib diisi";
  if (nama_ruangan.length > 150) return "Nama ruangan maksimal 150 karakter";
  return null;
};

const tanganiError = (err, res, pesanDefault) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Kode ruangan sudah digunakan" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: "Ruangan masih digunakan oleh data lain" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

export const getRuangan = async (req, res) => {
  try {
    const data = await Ruangan.findAll({ order: [["kode_ruangan", "ASC"]] });
    res.json({ success: true, message: "Data ruangan berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data ruangan");
  }
};

export const createRuangan = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await Ruangan.create(payload);
    res.status(201).json({ success: true, message: "Data ruangan berhasil ditambahkan", data });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data ruangan");
  }
};

export const updateRuangan = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await Ruangan.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data ruangan tidak ditemukan" });

    await data.update(payload);
    res.json({ success: true, message: "Data ruangan berhasil diperbarui", data });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui data ruangan");
  }
};

export const deleteRuangan = async (req, res) => {
  try {
    const data = await Ruangan.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data ruangan tidak ditemukan" });

    await data.destroy();
    res.json({ success: true, message: "Data ruangan berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data ruangan");
  }
};