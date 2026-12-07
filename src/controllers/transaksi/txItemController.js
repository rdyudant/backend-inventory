import TransaksiItem from "../../models/transaksi/txItemModel.js";
import Item from "../../models/master/itemModel.js";
import JenisLokasi from "../../models/master/jenisLokasiModel.js";
import { catatMutasiStok, batalkanMutasiStok } from "../inventory/invItemService.js";

const JENIS_TRANSAKSI = ["masuk", "keluar"];
const NAMA_LOKASI_PUSAT = "Office";
const MAKS_BARIS = 200;
const MAKS_JUMLAH = 2147483647;
const MAKS_PERCOBAAN = 3;

/* ── Helper ──────────────────────────────────────────────── */

// Sertakan data item dan jenis lokasi agar riwayat bisa menampilkan namanya
const includeRelasi = [
  { model: Item, as: "item", attributes: ["id_item", "kode_item", "nama_item", "uom"] },
  { model: JenisLokasi, as: "jenis_lokasi", attributes: ["id_jenis_lokasi", "nama_jenis_lokasi"] }
];

// Frontend membaca nama_item, kode_item, uom, dan nama_jenis_lokasi secara datar
const keDto = (row) => {
  const d = row.get({ plain: true });
  return {
    ...d,
    kode_item:         d.item?.kode_item ?? null,
    nama_item:         d.item?.nama_item ?? null,
    uom:               d.item?.uom ?? null,
    nama_jenis_lokasi: d.jenis_lokasi?.nama_jenis_lokasi ?? null
  };
};

const tanggalValid = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

/*
 * Membersihkan dan memvalidasi body.
 * Bentuk body:
 *   { tanggal_transaksi, sumber_transaksi, id_jenis_lokasi,
 *     jenis_transaksi?,                       // opsional, dipakai jika baris tidak punya sendiri
 *     details: [{ id_item, jumlah, keterangan?, jenis_transaksi? }] }
 * Mengembalikan { header, baris } jika valid, atau { pesan } jika tidak.
 */
const siapkan = (body = {}) => {
  const header = {
    tanggal_transaksi: String(body.tanggal_transaksi ?? "").trim().slice(0, 10),
    sumber_transaksi:  String(body.sumber_transaksi ?? "").trim().replace(/\s+/g, " "),
    id_jenis_lokasi:   Number(body.id_jenis_lokasi)
  };

  if (!tanggalValid(header.tanggal_transaksi)) return { pesan: "Tanggal transaksi wajib diisi (format YYYY-MM-DD)" };
  if (!header.sumber_transaksi) return { pesan: "Supplier / PIC wajib diisi" };
  if (header.sumber_transaksi.length > 150) return { pesan: "Supplier / PIC maksimal 150 karakter" };
  if (!Number.isInteger(header.id_jenis_lokasi) || header.id_jenis_lokasi <= 0) return { pesan: "Jenis lokasi wajib dipilih" };

  const details = Array.isArray(body.details) ? body.details : [];
  if (!details.length) return { pesan: "Tambahkan minimal 1 item transaksi" };
  if (details.length > MAKS_BARIS) return { pesan: `Maksimal ${MAKS_BARIS} item dalam satu transaksi` };

  const baris = [];
  for (let i = 0; i < details.length; i++) {
    const d = details[i] ?? {};
    const no = i + 1;

    const jenis   = String(d.jenis_transaksi ?? body.jenis_transaksi ?? "").trim().toLowerCase();
    const id_item = Number(d.id_item);
    const jumlah  = Number(d.jumlah);

    if (!Number.isInteger(id_item) || id_item <= 0) return { pesan: `Baris ${no}: item wajib dipilih` };
    if (!JENIS_TRANSAKSI.includes(jenis)) return { pesan: `Baris ${no}: jenis transaksi harus masuk atau keluar` };
    if (!Number.isInteger(jumlah) || jumlah < 1) return { pesan: `Baris ${no}: jumlah harus bilangan bulat minimal 1` };
    if (jumlah > MAKS_JUMLAH) return { pesan: `Baris ${no}: jumlah terlalu besar` };

    baris.push({
      id_item,
      jenis_transaksi: jenis,
      jumlah,
      keterangan: String(d.keterangan ?? "").trim() || null
    });
  }

  return { header, baris };
};

/*
 * Urutan pemrosesan stok: berdasarkan id_item, dan untuk item yang sama "masuk" lebih dulu
 * daripada "keluar".
 *  - Urutan tetap berdasarkan id_item mencegah dua transaksi yang berjalan bersamaan
 *    saling mengunci (deadlock) karena memproses item yang sama dalam urutan berlawanan.
 *  - "Masuk" lebih dulu berarti satu transaksi yang memasukkan lalu mengeluarkan item yang
 *    sama dihitung berdasarkan hasil akhirnya, bukan urutan baris di form.
 */
const urutkanUntukStok = (baris) =>
  [...baris].sort((a, b) =>
    a.id_item - b.id_item ||
    (a.jenis_transaksi === b.jenis_transaksi ? 0 : a.jenis_transaksi === "masuk" ? -1 : 1)
  );

// Menjalankan database transaction; diulang jika MySQL membatalkannya karena deadlock
const jalankanTransaksi = async (fn) => {
  for (let percobaan = 1; ; percobaan++) {
    try {
      return await TransaksiItem.sequelize.transaction(fn);
    } catch (err) {
      const kode = err?.parent?.code ?? err?.original?.code;
      if (kode !== "ER_LOCK_DEADLOCK" || percobaan >= MAKS_PERCOBAAN) throw err;
    }
  }
};

const tanganiError = (err, res, pesanDefault, pesanFk) => {
  // Aturan stok: ditolak dengan alasan yang jelas, bukan error server
  if (err.name === "StokTidakCukupError" || err.name === "StokTidakKonsistenError") {
    return res.status(409).json({ success: false, message: err.message });
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({ success: false, message: pesanFk || "Data terkait tidak valid" });
  }
  const kode = err?.parent?.code ?? err?.original?.code;
  if (kode === "ER_LOCK_DEADLOCK" || kode === "ER_LOCK_WAIT_TIMEOUT") {
    return res.status(503).json({ success: false, message: "Sistem sedang sibuk memproses stok, silakan coba lagi" });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: pesanDefault });
};

/* ── Handler ─────────────────────────────────────────────── */

// Riwayat: satu elemen per baris item, transaksi terbaru di atas
export const getTransaksiItem = async (req, res) => {
  try {
    const rows = await TransaksiItem.findAll({
      include: includeRelasi,
      order: [["tanggal_transaksi", "DESC"], ["id_transaksi_item", "DESC"]]
    });
    res.json({ success: true, message: "Data transaksi item berhasil diambil", data: rows.map(keDto) });
  } catch (err) {
    tanganiError(err, res, "Gagal mengambil data transaksi item");
  }
};

/*
 * Simpan satu transaksi yang berisi banyak item.
 * Semua baris transaksi DAN perubahan stoknya berada dalam satu database transaction:
 * jika satu baris gagal (misalnya stok keluar tidak cukup), tidak ada yang tersimpan.
 */
export const createTransaksiItem = async (req, res) => {
  const { header, baris, pesan } = siapkan(req.body);
  if (pesan) return res.status(400).json({ success: false, message: pesan });

  try {
    const lokasi = await JenisLokasi.findByPk(header.id_jenis_lokasi);
    if (!lokasi) return res.status(400).json({ success: false, message: "Jenis lokasi tidak ditemukan" });

    if (baris.some(b => b.jenis_transaksi === "masuk")) {
      const office = await JenisLokasi.findOne({
        where: { nama_jenis_lokasi: NAMA_LOKASI_PUSAT }
      });
      if (!office) {
        return res.status(400).json({
          success: false,
          message: `Jenis lokasi "${NAMA_LOKASI_PUSAT}" belum ada di Master Data Jenis Lokasi`
        });
      }
      if (header.id_jenis_lokasi !== Number(office.id_jenis_lokasi)) {
        return res.status(400).json({
          success: false,
          message: `Transaksi masuk hanya bisa ke lokasi ${office.nama_jenis_lokasi}`
        });
      }
    }

    const idItem = [...new Set(baris.map(b => b.id_item))];
    const ditemukan = await Item.findAll({
      attributes: ["id_item", "kode_item", "nama_item"],
      where: { id_item: idItem },
      raw: true
    });
    const labelItem = new Map(ditemukan.map(i => [i.id_item, `${i.kode_item} - ${i.nama_item}`]));
    const hilang = idItem.filter(id => !labelItem.has(id));
    if (hilang.length) {
      return res.status(400).json({ success: false, message: `Item tidak ditemukan (ID: ${hilang.join(", ")})` });
    }

    const ids = await jalankanTransaksi(async (t) => {
      // 1. simpan baris transaksi sesuai urutan di form
      const dibuat = [];
      for (const b of baris) {
        const row = await TransaksiItem.create({ ...header, ...b }, { transaction: t });
        dibuat.push(row.id_transaksi_item);
      }

      // 2. terapkan efeknya ke stok (urutan khusus, lihat urutkanUntukStok)
      for (const b of urutkanUntukStok(baris)) {
        try {
          await catatMutasiStok({
            id_item: b.id_item,
            id_jenis_lokasi: header.id_jenis_lokasi,
            jenis: b.jenis_transaksi,
            jumlah: b.jumlah
          }, t);
        } catch (err) {
          // Sebut item yang bermasalah agar jelas baris mana yang ditolak
          if (err.name === "StokTidakCukupError") err.message = `${labelItem.get(b.id_item)}: ${err.message}`;
          throw err;
        }
      }

      return dibuat;
    });

    const data = await TransaksiItem.findAll({
      where: { id_transaksi_item: ids },
      include: includeRelasi,
      order: [["id_transaksi_item", "ASC"]]
    });

    res.status(201).json({
      success: true,
      message: `Transaksi berhasil disimpan (${ids.length} item)`,
      data: data.map(keDto)
    });
  } catch (err) {
    tanganiError(err, res, "Gagal menyimpan transaksi item", "Item atau jenis lokasi tidak valid");
  }
};

/*
 * Menghapus satu baris item dari riwayat, sekaligus membatalkan efeknya pada stok:
 *   - transaksi "keluar" dihapus  : stok dikembalikan
 *   - transaksi "masuk" dihapus   : stok dikurangi; ditolak jika stok itu sudah terpakai
 */
export const deleteTransaksiItem = async (req, res) => {
  try {
    const terhapus = await jalankanTransaksi(async (t) => {
      const row = await TransaksiItem.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!row) return false;

      await batalkanMutasiStok({
        id_item: row.id_item,
        id_jenis_lokasi: row.id_jenis_lokasi,
        jenis: row.jenis_transaksi,
        jumlah: row.jumlah
      }, t);

      await row.destroy({ transaction: t });
      return true;
    });

    if (!terhapus) return res.status(404).json({ success: false, message: "Data transaksi tidak ditemukan" });

    res.json({ success: true, message: "Transaksi berhasil dihapus", data: null });
  } catch (err) {
    tanganiError(err, res, "Gagal menghapus transaksi item");
  }
};