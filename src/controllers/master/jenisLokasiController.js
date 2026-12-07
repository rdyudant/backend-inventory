import JenisLokasi from "../../models/master/jenisLokasiModel.js";

const bersihkan = (body = {}) => {
  const payload = {
    nama_jenis_lokasi: String(body.nama_jenis_lokasi ?? "").trim().replace(/\s+/g, " ")
  };

  // keterangan hanya diproses jika dikirim, supaya edit yang tidak menyertakannya
  // tidak menghapus nilai lama. Kosong atau hanya spasi disimpan sebagai NULL.
  if (body.keterangan !== undefined) {
    payload.keterangan = String(body.keterangan ?? "").trim() || null;
  }

  return payload;
};

const validasi = ({ nama_jenis_lokasi }) => {
  if (!nama_jenis_lokasi) return "Nama jenis lokasi wajib diisi";
  if (nama_jenis_lokasi.length > 100) return "Nama jenis lokasi maksimal 100 karakter";
  return null;
};

const tanganiError = (err, res, pesanDefault) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Nama jenis lokasi sudah digunakan" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: "Jenis lokasi masih digunakan oleh data lokasi" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

export const getJenisLokasi = async (req, res) => {
  try {
    const data = await JenisLokasi.findAll({ order: [["nama_jenis_lokasi", "ASC"]] });
    res.json({ success: true, message: "Data jenis lokasi berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data jenis lokasi");
  }
};

export const createJenisLokasi = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisLokasi.create(payload);
    res.status(201).json({ success: true, message: "Data jenis lokasi berhasil ditambahkan", data });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan data jenis lokasi");
  }
};

export const updateJenisLokasi = async (req, res) => {
  const payload = bersihkan(req.body);
  const pesan = validasi(payload);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const data = await JenisLokasi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis lokasi tidak ditemukan" });

    await data.update(payload);
    res.json({ success: true, message: "Data jenis lokasi berhasil diperbarui", data });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui data jenis lokasi");
  }
};

export const deleteJenisLokasi = async (req, res) => {
  try {
    const data = await JenisLokasi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: "Data jenis lokasi tidak ditemukan" });

    await data.destroy();
    res.json({ success: true, message: "Data jenis lokasi berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus data jenis lokasi");
  }
};