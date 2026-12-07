import express from 'express';
import { verifyToken } from '../config/middleware.js';
import {
  createJenisItem,
  deleteJenisItem,
  getJenisItem,
  getJenisItemById,
  updateJenisItem,
} from '../controllers/master/jenisItemController.js';
import {
  createJenisMesin,
  deleteJenisMesin,
  getJenisMesin,
  updateJenisMesin,
} from '../controllers/master/jenisMesinController.js';
import {
  createJenisLokasi,
  deleteJenisLokasi,
  getJenisLokasi,
  updateJenisLokasi,
} from '../controllers/master/jenisLokasiController.js';
import {
  createApd,
  deleteApd,
  getApd,
  getApdById,
  updateApd,
} from '../controllers/master/apdController.js';
import {
  createMesin,
  deleteMesin,
  getMesin,
  getMesinById,
  updateMesin,
} from '../controllers/master/mesinController.js';
import {
  createRuangan,
  deleteRuangan,
  getRuangan,
  updateRuangan,
} from '../controllers/master/ruanganController.js';
import {
  createItem,
  deleteItem,
  getItem,
  getItemById,
  getKodeItemBerikutnya,
  updateItem,
} from '../controllers/master/itemController.js';
import {
  createTransaksiItem,
  deleteTransaksiItem,
  getTransaksiItem,
} from '../controllers/transaksi/txItemController.js';
import {
  getInventoryByItem,
  getInventoryItem,
  getInventoryItemById,
  getLogInventoryItem,
  sesuaikanInventoryItem,
  ubahKondisiRusakInventoryItem,
} from '../controllers/inventory/invItemController.js';
import { getInventoryApd } from '../controllers/inventory/invApdController.js';
import { getInventoryMesin } from '../controllers/inventory/invMesinController.js';
import {
  createTransaksiApd,
  deleteTransaksiApd,
  getTransaksiApd,
} from '../controllers/transaksi/txApdController.js';
import {
  createRegistrasiMesin,
  deleteRegistrasiMesin,
  getMesinBelumRegistrasi,
  getRegistrasiMesin,
  searchRegistrasiMesin,
  updateRegistrasiMesin,
} from '../controllers/mesin/registrasiMesinController.js';
import { getKalibrasiMesin } from '../controllers/mesin/kalibrasiMesinController.js';
import {
  getRiwayatMesin,
  getRiwayatMesinById,
} from '../controllers/mesin/riwayatMesinController.js';
import {
  getAktivitasDashboard,
  getPerluPerhatianDashboard,
  getRingkasanDashboard,
} from '../controllers/dashboardInventoryController.js';

const router = express.Router();

router.get('/dashboard-inventory/ringkasan', verifyToken, getRingkasanDashboard);
router.get('/dashboard-inventory/perlu-perhatian', verifyToken, getPerluPerhatianDashboard);
router.get('/dashboard-inventory/aktivitas', verifyToken, getAktivitasDashboard);

router.get('/master-jenis-item', verifyToken, getJenisItem);
router.get('/master-jenis-item/:id', verifyToken, getJenisItemById);
router.post('/master-jenis-item', verifyToken, createJenisItem);
router.put('/master-jenis-item/:id', verifyToken, updateJenisItem);
router.delete('/master-jenis-item/:id', verifyToken, deleteJenisItem);

router.get('/master-jenis-mesin', verifyToken, getJenisMesin);
router.post('/master-jenis-mesin', verifyToken, createJenisMesin);
router.put('/master-jenis-mesin/:id', verifyToken, updateJenisMesin);
router.delete('/master-jenis-mesin/:id', verifyToken, deleteJenisMesin);

router.get('/master-jenis-lokasi', verifyToken, getJenisLokasi);
router.post('/master-jenis-lokasi', verifyToken, createJenisLokasi);
router.put('/master-jenis-lokasi/:id', verifyToken, updateJenisLokasi);
router.delete('/master-jenis-lokasi/:id', verifyToken, deleteJenisLokasi);

router.get('/master-apd', verifyToken, getApd);
router.get('/master-apd/:id', verifyToken, getApdById);
router.post('/master-apd', verifyToken, createApd);
router.put('/master-apd/:id', verifyToken, updateApd);
router.delete('/master-apd/:id', verifyToken, deleteApd);

router.get('/master-mesin', verifyToken, getMesin);
router.get('/master-mesin/:id', verifyToken, getMesinById);
router.post('/master-mesin', verifyToken, createMesin);
router.put('/master-mesin/:id', verifyToken, updateMesin);
router.delete('/master-mesin/:id', verifyToken, deleteMesin);

router.get('/master-ruangan', verifyToken, getRuangan);
router.post('/master-ruangan', verifyToken, createRuangan);
router.put('/master-ruangan/:id', verifyToken, updateRuangan);
router.delete('/master-ruangan/:id', verifyToken, deleteRuangan);

router.get('/master-item', verifyToken, getItem);
router.get('/master-item/next-kode/:idJenisItem', verifyToken, getKodeItemBerikutnya);
router.get('/master-item/:id', verifyToken, getItemById);
router.post('/master-item', verifyToken, createItem);
router.put('/master-item/:id', verifyToken, updateItem);
router.delete('/master-item/:id', verifyToken, deleteItem);

router.get('/inventory-item', verifyToken, getInventoryItem);
router.get('/inventory-item/by-item/:idItem', verifyToken, getInventoryByItem);
router.get('/inventory-item/:id', verifyToken, getInventoryItemById);
router.get('/inventory-item/:id/log', verifyToken, getLogInventoryItem);
router.post('/inventory-item/:id/penyesuaian', verifyToken, sesuaikanInventoryItem);
router.post('/inventory-item/:id/rusak', verifyToken, ubahKondisiRusakInventoryItem);

router.get('/inventory-apd', verifyToken, getInventoryApd);
router.get('/inventory-mesin', verifyToken, getInventoryMesin);

router.get('/transaksi-apd', verifyToken, getTransaksiApd);
router.post('/transaksi-apd', verifyToken, createTransaksiApd);
router.delete('/transaksi-apd/:id', verifyToken, deleteTransaksiApd);

router.get('/transaksi-item', verifyToken, getTransaksiItem);
router.post('/transaksi-item', verifyToken, createTransaksiItem);
router.delete('/transaksi-item/:id', verifyToken, deleteTransaksiItem);

router.get('/registrasi-mesin/search', verifyToken, searchRegistrasiMesin);
router.get('/registrasi-mesin/belum-terdaftar', verifyToken, getMesinBelumRegistrasi);
router.get('/registrasi-mesin', verifyToken, getRegistrasiMesin);
router.post('/registrasi-mesin', verifyToken, createRegistrasiMesin);
router.put('/registrasi-mesin/:id', verifyToken, updateRegistrasiMesin);
router.delete('/registrasi-mesin/:id', verifyToken, deleteRegistrasiMesin);

router.get('/kalibrasi-mesin', verifyToken, getKalibrasiMesin);

router.get('/riwayat-mesin', verifyToken, getRiwayatMesin);
router.get('/riwayat-mesin/:id', verifyToken, getRiwayatMesinById);

export default router;
