import { Op } from "sequelize";
import InvApd from "../../models/inventory/invApdModel.js";
import Apd from "../../models/master/apdModel.js";
import JenisLokasi from "../../models/master/jenisLokasiModel.js";
import { BATAS_MENIPIS_APD } from "./invApdService.js";

// Stok 1 sampai BATAS_MENIPIS_APD dianggap menipis. Nilai 5 sama dengan aturan yang dipakai frontend
// (master APD belum punya kolom safety stock).
/* ── Helper ──────────────────────────────────────────────── */

const includeRelasi = [
  { model: Apd, as: "apd", attributes: ["id_apd", "kode_apd", "nama_apd", "kategori", "uom"] },
  { model: JenisLokasi, as: "jenis_lokasi", attributes: ["id_jenis_lokasi", "nama_jenis_lokasi"] }
];

const hitungStatus = (stok) => {
  if (stok <= 0) return "Habis";
  if (stok <= BATAS_MENIPIS_APD) return "Menipis";
  return "Aman";
};

// Frontend membaca item.stok, item.apd.{kode_apd,nama_apd,kategori}, dan item.jenis_lokasi.nama_jenis_lokasi
const keDto = (row) => {
  const d = row.get({ plain: true });
  const stok = Number(d.stok ?? 0);
  return {
    id_inventory_apd:  d.id_inventory_apd,
    id_apd:            d.id_apd,
    id_jenis_lokasi:   d.id_jenis_lokasi,
    stok,
    status_stok:       hitungStatus(stok),
    kode_apd:          d.apd?.kode_apd ?? null,
    nama_apd:          d.apd?.nama_apd ?? null,
    kategori:          d.apd?.kategori ?? null,
    uom:               d.apd?.uom ?? null,
    nama_jenis_lokasi: d.jenis_lokasi?.nama_jenis_lokasi ?? null,
    tanggal_update:    d.updatedAt,
    apd:               d.apd ?? null,
    jenis_lokasi:      d.jenis_lokasi ?? null
  };
};

/* ── Handler (baca saja; stok diubah lewat transaksi APD) ── */

/*
 * GET /inventory-apd?search=&lokasi=&status=
 *   search : sebagian kode atau nama APD
 *   lokasi : id jenis lokasi
 *   status : Aman | Menipis | Habis
 * Parameter kosong atau tidak dikenal diabaikan.
 */
export const getInventoryApd = async (req, res) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const lokasi = Number(req.query.lokasi);
    const status = String(req.query.status ?? "").trim().toLowerCase();

    const where = {};

    if (Number.isInteger(lokasi) && lokasi > 0) where.id_jenis_lokasi = lokasi;

    if (status === "habis")        where.stok = 0;
    else if (status === "menipis") where.stok = { [Op.between]: [1, BATAS_MENIPIS_APD] };
    else if (status === "aman")    where.stok = { [Op.gt]: BATAS_MENIPIS_APD };

    if (search) {
      where[Op.or] = [
        { "$apd.kode_apd$": { [Op.like]: `%${search}%` } },
        { "$apd.nama_apd$": { [Op.like]: `%${search}%` } }
      ];
    }

    const rows = await InvApd.findAll({
      where,
      include: includeRelasi,
      order: [
        [{ model: Apd, as: "apd" }, "kode_apd", "ASC"],
        [{ model: JenisLokasi, as: "jenis_lokasi" }, "nama_jenis_lokasi", "ASC"]
      ]
    });

    res.json({ success: true, message: "Data inventory APD berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Gagal mengambil data inventory APD" });
  }
};