import RegistrasiMesin from "../../models/mesin/registrasiMesinModel.js";
import Mesin from "../../models/master/mesinModel.js";
import { hariIni, hitungSisaHari, hitungStatusKalibrasi } from "./kalibrasiService.js";

/*
 * GET /kalibrasi-mesin
 * Tampilan turunan dari registrasi mesin: tidak punya tabel sendiri dan tidak bisa ditulis.
 * Jadwal kalibrasi diubah lewat Registrasi Mesin, dan setiap perubahannya tercatat di Riwayat.
 *
 * Bentuk baris mengikuti yang dibaca frontend: id_kalibrasi, kode_mesin, nama_mesin,
 * tanggal_kalibrasi, next_due, catatan. Status dan sisa hari dihitung di server
 * (aturannya di kalibrasiService).
 */
export const getKalibrasiMesin = async (req, res) => {
  try {
    const acuan = hariIni();
    const rows = await RegistrasiMesin.findAll({
      include: [{ model: Mesin, as: "mesin", attributes: ["id_mesin", "kode_mesin", "nama_mesin"] }],
      order: [[{ model: Mesin, as: "mesin" }, "kode_mesin", "ASC"]]
    });

    const data = rows.map(row => {
      const d = row.get({ plain: true });
      return {
        id_kalibrasi:        d.id_registrasi_mesin,
        id_registrasi_mesin: d.id_registrasi_mesin,
        id_mesin:            d.id_mesin,
        kode_mesin:          d.mesin?.kode_mesin ?? null,
        nama_mesin:          d.mesin?.nama_mesin ?? null,
        status_mesin:        d.status_mesin,
        tanggal_kalibrasi:   d.tanggal_kalibrasi,
        next_due:            d.next_due,
        catatan:             d.keterangan,
        status_kalibrasi:    hitungStatusKalibrasi(d.next_due, acuan),
        sisa_hari:           hitungSisaHari(d.next_due, acuan)
      };
    });

    res.json({ success: true, message: "Data kalibrasi mesin berhasil diambil", data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Gagal mengambil data kalibrasi mesin" });
  }
};