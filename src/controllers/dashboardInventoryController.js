import { ambilRingkasan, ambilPerluPerhatian, ambilAktivitas, bacaLimit } from "./dashboardInventoryService.js";

/*
 * Dashboard Inventory: tiga endpoint kecil supaya satu bagian yang lambat atau gagal
 * tidak menahan seluruh halaman. Semuanya baca-saja dan berada di belakang verifyToken.
 *
 * Bagian yang gagal bernilai null di `data`, dan alasannya ada di `peringatan`
 * (respons tetap success: true selama ada bagian yang berhasil).
 */

const balas = (res, message, { data, peringatan }) =>
  res.json({ success: true, message, data, peringatan });

const gagal = (res, err, pesan) => {
  console.error(err);
  return res.status(500).json({ success: false, message: pesan });
};

// GET /dashboard-inventory/ringkasan : kartu (item, APD, kalibrasi, mesin) dan jumlah mesin per status
export const getRingkasanDashboard = async (req, res) => {
  try {
    balas(res, "Ringkasan dashboard berhasil diambil", await ambilRingkasan());
  } catch (err) {
    gagal(res, err, "Gagal mengambil ringkasan dashboard");
  }
};

// GET /dashboard-inventory/perlu-perhatian?limit=5 : daftar teratas per kategori (bawaan 5, maksimal 20)
export const getPerluPerhatianDashboard = async (req, res) => {
  try {
    const limit = bacaLimit(req.query.limit, 5, 20);
    balas(res, "Daftar perlu perhatian berhasil diambil", await ambilPerluPerhatian(limit));
  } catch (err) {
    gagal(res, err, "Gagal mengambil daftar perlu perhatian");
  }
};

// GET /dashboard-inventory/aktivitas?limit=10 : aktivitas terbaru dari semua sumber (bawaan 10, maksimal 50)
export const getAktivitasDashboard = async (req, res) => {
  try {
    const limit = bacaLimit(req.query.limit, 10, 50);
    balas(res, "Aktivitas terbaru berhasil diambil", await ambilAktivitas(limit));
  } catch (err) {
    gagal(res, err, "Gagal mengambil aktivitas terbaru");
  }
};