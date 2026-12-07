import RiwayatMesin from "../../models/mesin/riwayatMesinModel.js";
import Mesin from "../../models/master/mesinModel.js";
import { formatWaktu, labelAktivitas, labelStatus } from "./riwayatMesinService.js";

/* ── Helper ──────────────────────────────────────────────── */

const includeRelasi = [
  { model: Mesin, as: "mesin", attributes: ["id_mesin", "kode_mesin", "nama_mesin"] }
];

/*
 * Bentuk untuk DAFTAR, sesuai yang dibaca frontend Riwayat:
 *   id, waktu (sudah diformat), mesin (nama), kodeMesin, aktivitas, detail, keterangan, user, status
 * ditambah field aslinya untuk keperluan lain.
 */
const keDtoDaftar = (row) => {
  const d = row.get({ plain: true });
  return {
    id:           d.id_riwayat_mesin,
    waktu:        formatWaktu(d.createdAt),
    mesin:        d.mesin?.nama_mesin ?? null,
    kodeMesin:    d.mesin?.kode_mesin ?? null,
    aktivitas:    labelAktivitas(d.aktivitas),
    detail:       d.detail,
    keterangan:   d.detail,
    user:         d.nama_user || d.nik,
    status:       d.status_mesin,
    // field asli
    id_riwayat_mesin: d.id_riwayat_mesin,
    id_mesin:         d.id_mesin,
    aktivitas_kode:   d.aktivitas,
    status_label:     labelStatus(d.status_mesin),
    waktu_iso:        d.createdAt,
    nik:              d.nik,
    nama_user:        d.nama_user
  };
};

// Bentuk untuk DETAIL: data.mesin.{kode_mesin,nama_mesin}, tanggal_riwayat, status, catatan
const keDtoDetail = (row) => {
  const d = row.get({ plain: true });
  return {
    id_riwayat_mesin: d.id_riwayat_mesin,
    id_mesin:         d.id_mesin,
    mesin:            d.mesin ?? null,
    aktivitas:        labelAktivitas(d.aktivitas),
    aktivitas_kode:   d.aktivitas,
    detail:           d.detail,
    status:           d.status_mesin,
    catatan:          d.catatan,
    tanggal_riwayat:  formatWaktu(d.createdAt),
    waktu_iso:        d.createdAt,
    user:             d.nama_user || d.nik,
    nik:              d.nik,
    nama_user:        d.nama_user
  };
};

/* ── Handler (baca saja; riwayat ditulis oleh registrasi mesin) ── */

// GET /riwayat-mesin : terbaru di atas (frontend mengambil 5 teratas untuk linimasa)
export const getRiwayatMesin = async (req, res) => {
  try {
    const rows = await RiwayatMesin.findAll({
      include: includeRelasi,
      order: [["createdAt", "DESC"], ["id_riwayat_mesin", "DESC"]]
    });
    res.json({ success: true, message: "Data riwayat mesin berhasil diambil", data: rows.map(keDtoDaftar) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Gagal mengambil data riwayat mesin" });
  }
};

// GET /riwayat-mesin/:id
export const getRiwayatMesinById = async (req, res) => {
  try {
    const row = await RiwayatMesin.findByPk(req.params.id, { include: includeRelasi });
    if (!row) return res.status(404).json({ success: false, message: "Data riwayat mesin tidak ditemukan" });

    res.json({ success: true, message: "Data riwayat mesin berhasil diambil", data: keDtoDetail(row) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Gagal mengambil detail riwayat mesin" });
  }
};