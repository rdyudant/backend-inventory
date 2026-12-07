import { Op } from "sequelize";
import RegistrasiMesin from "../../models/mesin/registrasiMesinModel.js";
import Mesin from "../../models/master/mesinModel.js";
import JenisMesin from "../../models/master/jenisMesinModel.js";
import Ruangan from "../../models/master/ruanganModel.js";
import { hariIni, hitungSisaHari, hitungStatusKalibrasi } from "./kalibrasiService.js";
import {
  ambilIdentitas, catatRiwayat, NamaKaryawanTidakTersediaError,
  catatanRegistrasiBaru, catatanPerubahan, catatanPenghapusan
} from "./riwayatMesinService.js";

const STATUS_MESIN = ["tersedia", "dipinjam", "perbaikan", "rusak", "delisting", "kalibrasi"];
const MIN_KARAKTER_CARI = 2;

/* ── Helper ──────────────────────────────────────────────── */

// Error yang sengaja dilempar dari dalam transaction, dengan status HTTP-nya
class ErrorPermintaan extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ErrorPermintaan";
    this.status = status;
  }
}

const includeRelasi = [
  {
    model: Mesin,
    as: "mesin",
    attributes: ["id_mesin", "kode_mesin", "nama_mesin", "id_jenis_mesin"],
    include: [{ model: JenisMesin, as: "jenis_mesin", attributes: ["id_jenis_mesin", "nama_jenis_mesin"] }]
  },
  { model: Ruangan, as: "ruangan", attributes: ["id_ruangan", "kode_ruangan", "nama_ruangan"] }
];

// Frontend membaca item.mesin.{kode_mesin,nama_mesin,id_jenis_mesin,jenis_mesin.nama_jenis_mesin} dan item.ruangan.nama_ruangan
const keDto = (row, acuan = hariIni()) => {
  const d = row.get({ plain: true });
  return {
    id_registrasi_mesin: d.id_registrasi_mesin,
    id_mesin:            d.id_mesin,
    id_ruangan:          d.id_ruangan,
    status_mesin:        d.status_mesin,
    tanggal_kalibrasi:   d.tanggal_kalibrasi,
    next_due:            d.next_due,
    keterangan:          d.keterangan,
    status_kalibrasi:    hitungStatusKalibrasi(d.next_due, acuan),
    sisa_hari:           hitungSisaHari(d.next_due, acuan),
    kode_mesin:          d.mesin?.kode_mesin ?? null,
    nama_mesin:          d.mesin?.nama_mesin ?? null,
    nama_jenis_mesin:    d.mesin?.jenis_mesin?.nama_jenis_mesin ?? null,
    nama_ruangan:        d.ruangan?.nama_ruangan ?? null,
    mesin:               d.mesin ?? null,
    ruangan:             d.ruangan ?? null,
    createdAt:           d.createdAt,
    updatedAt:           d.updatedAt
  };
};

const tanggalValid = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

// Tanggal opsional: tidak dikirim = tidak diubah; kosong atau null = dikosongkan
const bacaTanggal = (body, kunci, label) => {
  if (body[kunci] === undefined) return { ada: false };
  const mentah = body[kunci];
  if (mentah === null || String(mentah).trim() === "") return { ada: true, nilai: null };
  const s = String(mentah).trim().slice(0, 10);
  if (!tanggalValid(s)) return { pesan: `${label} tidak valid (format YYYY-MM-DD)` };
  return { ada: true, nilai: s };
};

/*
 * Menyiapkan data dari body. `lama` adalah registrasi yang sudah ada (saat edit);
 * field yang tidak dikirim mengikuti nilai lama. Mengembalikan { payload } atau { pesan }.
 * Catatan: id_jenis_mesin dari form diabaikan karena jenis mesin milik data master mesin.
 */
const siapkan = (body = {}, lama = null) => {
  const idRuangan = body.id_ruangan === undefined && lama ? lama.id_ruangan : Number(body.id_ruangan);
  if (!Number.isInteger(idRuangan) || idRuangan <= 0) return { pesan: "Ruangan wajib dipilih" };

  const status = body.status_mesin === undefined && lama
    ? lama.status_mesin
    : String(body.status_mesin ?? "").trim().toLowerCase();
  if (!STATUS_MESIN.includes(status)) return { pesan: `Status mesin harus salah satu dari: ${STATUS_MESIN.join(", ")}` };

  const tgl = bacaTanggal(body, "tanggal_kalibrasi", "Tanggal kalibrasi");
  if (tgl.pesan) return { pesan: tgl.pesan };
  const due = bacaTanggal(body, "next_due", "Next due");
  if (due.pesan) return { pesan: due.pesan };

  const tanggal_kalibrasi = tgl.ada ? tgl.nilai : (lama?.tanggal_kalibrasi ?? null);
  const next_due          = due.ada ? due.nilai : (lama?.next_due ?? null);

  if (tanggal_kalibrasi && next_due && next_due < tanggal_kalibrasi) {
    return { pesan: "Next due tidak boleh lebih awal dari tanggal kalibrasi" };
  }

  const keterangan = body.keterangan === undefined && lama
    ? lama.keterangan
    : (String(body.keterangan ?? "").trim() || null);

  return { payload: { id_ruangan: idRuangan, status_mesin: status, tanggal_kalibrasi, next_due, keterangan } };
};

const tanganiError = (err, res, pesanDefault) => {
  if (err.name === "ErrorPermintaan") {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  if (err.name === "IdentitasTidakDitemukanError") {
    return res.status(401).json({ success: false, message: err.message });
  }
  if (err.name === "NamaKaryawanTidakTersediaError") {
    return res.status(502).json({ success: false, message: err.message });
  }
  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ success: false, message: "Mesin ini sudah diregistrasi" });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: "Mesin atau ruangan tidak valid" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

export const getRegistrasiMesin = async (req, res) => {
  try {
    const acuan = hariIni();
    const rows = await RegistrasiMesin.findAll({
      include: includeRelasi,
      order: [[{ model: Mesin, as: "mesin" }, "kode_mesin", "ASC"]]
    });
    res.json({ success: true, message: "Data registrasi mesin berhasil diambil", data: rows.map(r => keDto(r, acuan)) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data registrasi mesin");
  }
};

// GET /registrasi-mesin/search?q= : kode mesin, nama mesin, atau nama ruangan (minimal 2 karakter)
export const searchRegistrasiMesin = async (req, res) => {
  try {
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    if (q.length < MIN_KARAKTER_CARI) {
      return res.json({ success: true, message: "Kata kunci terlalu pendek", data: [] });
    }

    const acuan = hariIni();
    const rows = await RegistrasiMesin.findAll({
      where: {
        [Op.or]: [
          { "$mesin.kode_mesin$":     { [Op.like]: `%${q}%` } },
          { "$mesin.nama_mesin$":     { [Op.like]: `%${q}%` } },
          { "$ruangan.nama_ruangan$": { [Op.like]: `%${q}%` } }
        ]
      },
      include: includeRelasi,
      order: [[{ model: Mesin, as: "mesin" }, "kode_mesin", "ASC"]]
    });
    res.json({ success: true, message: "Pencarian berhasil", data: rows.map(r => keDto(r, acuan)) });
  } catch (err) {
    tanganiError(err, res, "Gagal mencari data registrasi mesin");
  }
};

// GET /registrasi-mesin/belum-terdaftar : pilihan mesin untuk form registrasi baru
export const getMesinBelumRegistrasi = async (req, res) => {
  try {
    const rows = await Mesin.findAll({
      attributes: ["id_mesin", "kode_mesin", "nama_mesin", "id_jenis_mesin", "status_aktif"],
      include: [{ model: RegistrasiMesin, as: "registrasi", attributes: [], required: false }],
      where: { "$registrasi.id_registrasi_mesin$": null },
      order: [["kode_mesin", "ASC"]]
    });
    res.json({ success: true, message: "Data mesin berhasil diambil", data: rows });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data mesin");
  }
};

/*
 * Registrasi baru. Registrasi dan catatan riwayatnya disimpan dalam satu database transaction.
 * Body: { id_mesin, id_ruangan, status_mesin, tanggal_kalibrasi?, next_due?, keterangan? }
 */
export const createRegistrasiMesin = async (req, res) => {
  const body = req.body ?? {};

  const idMesin = Number(body.id_mesin);
  if (!Number.isInteger(idMesin) || idMesin <= 0) {
    return res.status(400).json({ success: false, message: "Mesin wajib dipilih" });
  }
  const { payload, pesan } = siapkan(body);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const identitas = await ambilIdentitas(req);

    const mesin = await Mesin.findByPk(idMesin);
    if (!mesin) return res.status(400).json({ success: false, message: "Mesin tidak ditemukan" });

    const ruangan = await Ruangan.findByPk(payload.id_ruangan);
    if (!ruangan) return res.status(400).json({ success: false, message: "Ruangan tidak ditemukan" });

    const sudah = await RegistrasiMesin.findOne({ where: { id_mesin: idMesin }, attributes: ["id_registrasi_mesin"] });
    if (sudah) {
      return res.status(409).json({ success: false, message: "Mesin ini sudah diregistrasi. Ubah data registrasinya, jangan buat yang baru" });
    }

    const dibuat = await RegistrasiMesin.sequelize.transaction(async (t) => {
      const row = await RegistrasiMesin.create({ id_mesin: idMesin, ...payload }, { transaction: t });
      await catatRiwayat(
        catatanRegistrasiBaru({ nama_ruangan: ruangan.nama_ruangan, ...payload }),
        { id_mesin: idMesin, status_mesin: payload.status_mesin, catatan: payload.keterangan, identitas },
        t
      );
      return row;
    });

    const data = await RegistrasiMesin.findByPk(dibuat.id_registrasi_mesin, { include: includeRelasi });
    res.status(201).json({ success: true, message: "Registrasi mesin berhasil ditambahkan", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan registrasi mesin");
  }
};

/*
 * Ubah registrasi. Perubahan dicatat otomatis ke riwayat (lihat catatanPerubahan).
 * Mesin pada registrasi tidak bisa diganti; jika ingin, hapus lalu registrasikan ulang.
 */
export const updateRegistrasiMesin = async (req, res) => {
  const body = req.body ?? {};

  try {
    const identitas = await ambilIdentitas(req);

    await RegistrasiMesin.sequelize.transaction(async (t) => {
      const row = await RegistrasiMesin.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!row) throw new ErrorPermintaan(404, "Data registrasi mesin tidak ditemukan");

      if (body.id_mesin !== undefined && Number(body.id_mesin) !== row.id_mesin) {
        throw new ErrorPermintaan(400, "Mesin pada registrasi tidak bisa diganti. Hapus lalu registrasikan ulang");
      }

      const { payload, pesan } = siapkan(body, row);
      if (pesan) throw new ErrorPermintaan(400, pesan);

      const ruanganBaru = await Ruangan.findByPk(payload.id_ruangan, { transaction: t });
      if (!ruanganBaru) throw new ErrorPermintaan(400, "Ruangan tidak ditemukan");
      const ruanganLama = row.id_ruangan === ruanganBaru.id_ruangan
        ? ruanganBaru
        : await Ruangan.findByPk(row.id_ruangan, { transaction: t });

      const sebelum = {
        status_mesin: row.status_mesin,
        id_ruangan: row.id_ruangan,
        nama_ruangan: ruanganLama?.nama_ruangan ?? "-",
        tanggal_kalibrasi: row.tanggal_kalibrasi,
        next_due: row.next_due
      };
      const sesudah = { ...payload, nama_ruangan: ruanganBaru.nama_ruangan };

      await row.update(payload, { transaction: t });

      await catatRiwayat(
        catatanPerubahan({ sebelum, sesudah }),
        { id_mesin: row.id_mesin, status_mesin: payload.status_mesin, catatan: payload.keterangan, identitas },
        t
      );
    });

    const data = await RegistrasiMesin.findByPk(req.params.id, { include: includeRelasi });
    res.json({ success: true, message: "Registrasi mesin berhasil diperbarui", data: keDto(data) });
  } catch (err) {
    tanganiError(err, res, "Gagal memperbarui registrasi mesin");
  }
};

// Hapus registrasi. Riwayat mesin tetap ada, dan penghapusannya sendiri dicatat.
export const deleteRegistrasiMesin = async (req, res) => {
  try {
    const identitas = await ambilIdentitas(req);

    await RegistrasiMesin.sequelize.transaction(async (t) => {
      const row = await RegistrasiMesin.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!row) throw new ErrorPermintaan(404, "Data registrasi mesin tidak ditemukan");

      const ruangan = await Ruangan.findByPk(row.id_ruangan, { transaction: t });

      await catatRiwayat(
        catatanPenghapusan({ nama_ruangan: ruangan?.nama_ruangan }),
        { id_mesin: row.id_mesin, status_mesin: row.status_mesin, catatan: row.keterangan, identitas },
        t
      );
      await row.destroy({ transaction: t });
    });

    res.json({ success: true, message: "Registrasi mesin berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus registrasi mesin");
  }
};