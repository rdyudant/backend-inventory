import RegistrasiMesin from "../../models/mesin/registrasiMesinModel.js";
import Mesin from "../../models/master/mesinModel.js";
import JenisMesin from "../../models/master/jenisMesinModel.js";
import Ruangan from "../../models/master/ruanganModel.js";
import { ZONA_WAKTU, hariIni, hitungSisaHari, hitungStatusKalibrasi } from "../mesin/kalibrasiService.js";

/*
 * GET /inventory-mesin
 *
 * Inventory Mesin tidak punya tabel sendiri. Semua yang ditampilkan halamannya
 * (kode, nama, jenis, ruangan, status, jadwal kalibrasi, keterangan) adalah data registrasi mesin,
 * jadi ini hanya tampilan baca-saja dari prod_registrasi_mesin, sama seperti Kalibrasi Mesin.
 * Mesin ditambah, diubah, dan dihapus lewat Registrasi Mesin; perubahannya langsung terlihat di sini.
 *
 * Bentuk baris mengikuti yang dibaca frontend: id_inventory_mesin, kode_mesin, nama_mesin,
 * nama_jenis_mesin, nama_ruangan, status_mesin, tanggal_input, tanggal_kalibrasi, next_due, keterangan.
 */

const includeRelasi = [
  {
    model: Mesin,
    as: "mesin",
    attributes: ["id_mesin", "kode_mesin", "nama_mesin", "id_jenis_mesin"],
    include: [{ model: JenisMesin, as: "jenis_mesin", attributes: ["id_jenis_mesin", "nama_jenis_mesin"] }]
  },
  { model: Ruangan, as: "ruangan", attributes: ["id_ruangan", "kode_ruangan", "nama_ruangan"] }
];

// Tanggal registrasi menurut WIB (YYYY-MM-DD), supaya tidak bergeser sehari karena zona waktu
const tanggalWIB = (nilai) => {
  const d = new Date(nilai);
  return isNaN(d) ? null : new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA_WAKTU }).format(d);
};

export const getInventoryMesin = async (req, res) => {
  try {
    const acuan = hariIni();
    const rows = await RegistrasiMesin.findAll({
      include: includeRelasi,
      order: [[{ model: Mesin, as: "mesin" }, "kode_mesin", "ASC"]]
    });

    const data = rows.map(row => {
      const d = row.get({ plain: true });
      return {
        id_inventory_mesin:  d.id_registrasi_mesin,
        id_registrasi_mesin: d.id_registrasi_mesin,
        id_mesin:            d.id_mesin,
        id_ruangan:          d.id_ruangan,
        kode_mesin:          d.mesin?.kode_mesin ?? null,
        nama_mesin:          d.mesin?.nama_mesin ?? null,
        id_jenis_mesin:      d.mesin?.id_jenis_mesin ?? null,
        nama_jenis_mesin:    d.mesin?.jenis_mesin?.nama_jenis_mesin ?? null,
        nama_ruangan:        d.ruangan?.nama_ruangan ?? null,
        status_mesin:        d.status_mesin,
        tanggal_input:       tanggalWIB(d.createdAt),
        tanggal_kalibrasi:   d.tanggal_kalibrasi,
        next_due:            d.next_due,
        keterangan:          d.keterangan,
        status_kalibrasi:    hitungStatusKalibrasi(d.next_due, acuan),
        sisa_hari:           hitungSisaHari(d.next_due, acuan),
        // objek bersarang: cadangan yang juga dibaca helper di frontend
        mesin:               d.mesin ?? null,
        ruangan:             d.ruangan ?? null
      };
    });

    res.json({ success: true, message: "Data inventory mesin berhasil diambil", data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Gagal mengambil data inventory mesin" });
  }
};