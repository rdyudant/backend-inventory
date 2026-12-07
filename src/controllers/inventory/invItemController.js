import InvItem from "../../models/inventory/invItemModel.js";
import Item from "../../models/master/itemModel.js";
import JenisItem from "../../models/master/jenisItemModel.js";
import JenisLokasi from "../../models/master/jenisLokasiModel.js";
import InvItemLog from "../../models/inventory/invItemLogModel.js";
import { sesuaikanStok, ubahKondisiRusak } from "./invItemService.js";

/* ── Helper ──────────────────────────────────────────────── */

const includeRelasi = [
  {
    model: Item,
    as: "item",
    attributes: ["id_item", "kode_item", "nama_item", "uom", "safety_stock"],
    include: [{ model: JenisItem, as: "jenis_item", attributes: ["id_jenis_item", "nama_jenis_item"] }]
  },
  { model: JenisLokasi, as: "jenis_lokasi", attributes: ["id_jenis_lokasi", "nama_jenis_lokasi"] }
];

// Aturan yang sama dengan frontend: habis jika saldo 0; menipis jika saldo <= safety stock
const hitungStatus = (saldo, safety) => {
  if (saldo <= 0) return "habis";
  if (safety > 0 && saldo <= safety) return "menipis";
  return "tersedia";
};

// Bentuk datar yang dibaca frontend (kode_item, nama_item, saldo, jumlah_baik, dst.)
const keDto = (row) => {
  const d = row.get({ plain: true });
  const saldo  = Number(d.saldo ?? 0);
  const rusak  = Number(d.jumlah_rusak ?? 0);
  const safety = Number(d.item?.safety_stock ?? 0);

  return {
    id_inventory_item: d.id_inventory_item,
    id_item:           d.id_item,
    id_jenis_lokasi:   d.id_jenis_lokasi,
    kode_item:         d.item?.kode_item ?? null,
    nama_item:         d.item?.nama_item ?? null,
    uom:               d.item?.uom ?? null,
    safety_stock:      safety,
    nama_jenis_item:   d.item?.jenis_item?.nama_jenis_item ?? null,
    nama_jenis_lokasi: d.jenis_lokasi?.nama_jenis_lokasi ?? null,
    saldo,
    stok_masuk:        Number(d.stok_masuk ?? 0),
    stok_keluar:       Number(d.stok_keluar ?? 0),
    stok_koreksi:      Number(d.stok_koreksi ?? 0),
    jumlah_rusak:      rusak,
    jumlah_baik:       saldo - rusak,
    status_ketersediaan: hitungStatus(saldo, safety),
    tanggal_update:    d.updatedAt,
    // objek bersarang dibaca modal detail di frontend
    item:              d.item ? {
      id_item: d.item.id_item, kode_item: d.item.kode_item, nama_item: d.item.nama_item,
      uom: d.item.uom, safety_stock: safety
    } : null,
    jenis_lokasi:      d.jenis_lokasi ?? null
  };
};

const tanganiError = (err, res, pesanDefault) => {
  // Aturan stok: ditolak dengan alasan yang jelas, bukan error server
  if (err.name === "StokTidakCukupError" || err.name === "StokTidakKonsistenError") {
    return res.status(409).json({ success: false, message: err.message });
  }
  if (err.name === "PermintaanStokTidakValidError") {
    return res.status(400).json({ success: false, message: err.message });
  }
  const kode = err?.parent?.code ?? err?.original?.code;
  if (kode === "ER_LOCK_DEADLOCK" || kode === "ER_LOCK_WAIT_TIMEOUT") {
    return res.status(503).json({ success: false, message: "Sistem sedang sibuk memproses stok, silakan coba lagi" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler (baca saja; stok diubah lewat invItemService) ── */

// GET /inventory-item : satu baris per item per jenis lokasi
export const getInventoryItem = async (req, res) => {
  try {
    const rows = await InvItem.findAll({ include: includeRelasi });
    const data = rows.map(keDto).sort((a, b) =>
      String(a.kode_item ?? "").localeCompare(String(b.kode_item ?? ""), "id", { numeric: true }) ||
      String(a.nama_jenis_lokasi ?? "").localeCompare(String(b.nama_jenis_lokasi ?? ""), "id")
    );
    res.json({ success: true, message: "Data inventory item berhasil diambil", data });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data inventory item");
  }
};

// GET /inventory-item/:id : detail satu baris + total stok item di semua lokasi
export const getInventoryItemById = async (req, res) => {
  try {
    const row = await InvItem.findByPk(req.params.id, { include: includeRelasi });
    if (!row) return res.status(404).json({ success: false, message: "Data inventory item tidak ditemukan" });

    const total_stok = (await InvItem.sum("saldo", { where: { id_item: row.id_item } })) || 0;

    res.json({
      success: true,
      message: "Data inventory item berhasil diambil",
      data: {
        ...keDto(row),
        total_stok,
        // Diisi setelah model Transaksi Habis Pakai dibuat (riwayat pemakaian item ini)
        transaksi_habis_pakai: []
      }
    });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil detail inventory item");
  }
};

/*
 * GET /inventory-item/by-item/:idItem : dipakai halaman Transaksi untuk "Stok Saat Ini".
 * Mengembalikan total stok item di semua lokasi beserta rinciannya per lokasi.
 * Item yang belum pernah bertransaksi tetap dijawab (stok 0), selama item-nya ada di master.
 */
export const getInventoryByItem = async (req, res) => {
  try {
    const item = await Item.findByPk(req.params.idItem, {
      attributes: ["id_item", "kode_item", "nama_item", "uom", "safety_stock"]
    });
    if (!item) return res.status(404).json({ success: false, message: "Item tidak ditemukan" });

    const rows = await InvItem.findAll({
      where: { id_item: item.id_item },
      include: [{ model: JenisLokasi, as: "jenis_lokasi", attributes: ["id_jenis_lokasi", "nama_jenis_lokasi"] }]
    });

    const per_lokasi = rows.map(r => {
      const d = r.get({ plain: true });
      const saldo = Number(d.saldo ?? 0);
      const rusak = Number(d.jumlah_rusak ?? 0);
      return {
        id_inventory_item: d.id_inventory_item,
        id_jenis_lokasi:   d.id_jenis_lokasi,
        nama_jenis_lokasi: d.jenis_lokasi?.nama_jenis_lokasi ?? null,
        saldo,
        jumlah_baik: saldo - rusak
      };
    });

    const total_stok = per_lokasi.reduce((jumlah, r) => jumlah + r.saldo, 0);

    res.json({
      success: true,
      message: "Stok item berhasil diambil",
      data: {
        id_item: item.id_item,
        total_stok,
        item: item.get({ plain: true }),
        per_lokasi
      }
    });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil stok item");
  }
};

/* ── Penyesuaian stok (opname) & kondisi rusak ───────────── */

const MAKS_ANGKA = 2147483647;
const AKSI_RUSAK = ["tandai", "pulihkan", "buang"];

// Angka wajib diisi: string kosong tidak boleh diam-diam dianggap 0
const bacaAngka = (nilai) =>
  nilai === undefined || nilai === null || String(nilai).trim() === "" ? NaN : Number(nilai);

// PIC wajib untuk semua kejadian; alasan wajib untuk yang mengubah total stok
const bacaCatatan = (body, { alasanWajib }) => {
  const alasan = String(body.alasan ?? "").trim() || null;
  const pic    = String(body.pic ?? "").trim();

  if (!pic) return { pesan: "PIC wajib diisi" };
  if (pic.length > 100) return { pesan: "PIC maksimal 100 karakter" };
  if (alasanWajib && !alasan) return { pesan: "Alasan wajib diisi" };
  if (alasan && alasan.length > 255) return { pesan: "Alasan maksimal 255 karakter" };
  return { alasan, pic };
};

const logKeDto = (l) => {
  const d = l.get({ plain: true });
  return {
    id_log:            d.id_log,
    id_inventory_item: d.id_inventory_item,
    jenis_log:         d.jenis_log,
    jumlah:            d.jumlah,
    saldo_sebelum:     d.saldo_sebelum,
    saldo_sesudah:     d.saldo_sesudah,
    rusak_sebelum:     d.rusak_sebelum,
    rusak_sesudah:     d.rusak_sesudah,
    selisih_saldo:     d.saldo_sesudah - d.saldo_sebelum,
    selisih_rusak:     d.rusak_sesudah - d.rusak_sebelum,
    alasan:            d.alasan,
    pic:               d.pic,
    tanggal:           d.createdAt
  };
};

const ambilBarisDto = async (id) => keDto(await InvItem.findByPk(id, { include: includeRelasi }));

// POST /inventory-item/:id/penyesuaian   body: { stok_fisik, alasan, pic }
export const sesuaikanInventoryItem = async (req, res) => {
  const body = req.body ?? {};

  const stokFisik = bacaAngka(body.stok_fisik);
  if (!Number.isInteger(stokFisik) || stokFisik < 0 || stokFisik > MAKS_ANGKA) {
    return res.status(400).json({ success: false, message: "Stok fisik wajib diisi (bilangan bulat 0 atau lebih)" });
  }

  const catatan = bacaCatatan(body, { alasanWajib: true });
  if (catatan.pesan) return res.status(400).json({ success: false, message: catatan.pesan });

  try {
    const ada = await InvItem.findByPk(req.params.id, { attributes: ["id_inventory_item"] });
    if (!ada) return res.status(404).json({ success: false, message: "Data inventory item tidak ditemukan" });

    const log = await InvItem.sequelize.transaction(t =>
      sesuaikanStok({ id_inventory_item: ada.id_inventory_item, stok_fisik: stokFisik, ...catatan }, t)
    );

    res.status(201).json({
      success: true,
      message: "Penyesuaian stok berhasil dicatat",
      data: await ambilBarisDto(ada.id_inventory_item),
      log: logKeDto(log)
    });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan penyesuaian stok");
  }
};

// POST /inventory-item/:id/rusak   body: { aksi: "tandai" | "pulihkan" | "buang", jumlah, alasan?, pic }
export const ubahKondisiRusakInventoryItem = async (req, res) => {
  const body = req.body ?? {};

  const aksi = String(body.aksi ?? "").trim().toLowerCase();
  if (!AKSI_RUSAK.includes(aksi)) {
    return res.status(400).json({ success: false, message: `Aksi harus salah satu dari: ${AKSI_RUSAK.join(", ")}` });
  }

  const jumlah = bacaAngka(body.jumlah);
  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > MAKS_ANGKA) {
    return res.status(400).json({ success: false, message: "Jumlah wajib diisi (bilangan bulat minimal 1)" });
  }

  const catatan = bacaCatatan(body, { alasanWajib: aksi === "buang" });
  if (catatan.pesan) return res.status(400).json({ success: false, message: catatan.pesan });

  try {
    const ada = await InvItem.findByPk(req.params.id, { attributes: ["id_inventory_item"] });
    if (!ada) return res.status(404).json({ success: false, message: "Data inventory item tidak ditemukan" });

    const log = await InvItem.sequelize.transaction(t =>
      ubahKondisiRusak({ id_inventory_item: ada.id_inventory_item, aksi, jumlah, ...catatan }, t)
    );

    const pesan = {
      tandai:   "Barang berhasil ditandai rusak",
      pulihkan: "Barang rusak berhasil dikembalikan ke stok baik",
      buang:    "Barang rusak berhasil dibuang dari stok"
    }[aksi];

    res.status(201).json({
      success: true,
      message: pesan,
      data: await ambilBarisDto(ada.id_inventory_item),
      log: logKeDto(log)
    });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan perubahan kondisi barang");
  }
};

// GET /inventory-item/:id/log : riwayat penyesuaian dan perubahan kondisi, terbaru di atas
export const getLogInventoryItem = async (req, res) => {
  try {
    const ada = await InvItem.findByPk(req.params.id, { attributes: ["id_inventory_item"] });
    if (!ada) return res.status(404).json({ success: false, message: "Data inventory item tidak ditemukan" });

    const rows = await InvItemLog.findAll({
      where: { id_inventory_item: ada.id_inventory_item },
      order: [["createdAt", "DESC"], ["id_log", "DESC"]]
    });
    res.json({ success: true, message: "Riwayat stok berhasil diambil", data: rows.map(logKeDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil riwayat stok");
  }
};