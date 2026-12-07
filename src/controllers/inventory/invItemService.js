import { Op, literal } from "sequelize";
import InvItem from "../../models/inventory/invItemModel.js";
import InvItemLog from "../../models/inventory/invItemLogModel.js";

/*
 * Satu-satunya tempat stok diubah. Dipanggil oleh controller transaksi
 * (Transaksi Item, Transaksi Habis Pakai, dst.) DI DALAM database transaction mereka,
 * sehingga data transaksi dan stok selalu berubah bersamaan atau batal bersamaan.
 *
 * Semua perubahan memakai satu perintah UPDATE atomik (saldo = saldo + n),
 * bukan baca-lalu-tulis, jadi aman walau dua orang menyimpan transaksi bersamaan.
 */

export class StokTidakCukupError extends Error {
  constructor(message) {
    super(message);
    this.name = "StokTidakCukupError";
  }
}

export class StokTidakKonsistenError extends Error {
  constructor(message) {
    super(message);
    this.name = "StokTidakKonsistenError";
  }
}

const cekJumlah = (jumlah) => {
  if (!Number.isInteger(jumlah) || jumlah < 1) {
    throw new Error("Jumlah mutasi stok harus bilangan bulat minimal 1");
  }
};

// Stok yang bisa dikeluarkan = saldo - jumlah_rusak (barang rusak tidak ikut keluar)
const stokTersedia = async ({ id_item, id_jenis_lokasi }, transaction) => {
  const row = await InvItem.findOne({
    attributes: ["saldo", "jumlah_rusak"],
    where: { id_item, id_jenis_lokasi },
    transaction,
    raw: true
  });
  return row ? Number(row.saldo) - Number(row.jumlah_rusak) : 0;
};

/*
 * Mencatat efek sebuah transaksi pada stok.
 *   jenis "masuk"  : stok bertambah (baris inventory dibuat jika belum ada)
 *   jenis "keluar" : stok berkurang; ditolak jika stok baik tidak cukup
 */
export const catatMutasiStok = async ({ id_item, id_jenis_lokasi, jenis, jumlah }, transaction) => {
  cekJumlah(jumlah);
  const where = { id_item, id_jenis_lokasi };

  if (jenis === "masuk") {
    await InvItem.findOrCreate({ where, defaults: { ...where }, transaction });
    await InvItem.update(
      { saldo: literal(`saldo + ${jumlah}`), stok_masuk: literal(`stok_masuk + ${jumlah}`) },
      { where, transaction }
    );
    return;
  }

  if (jenis === "keluar") {
    const [terubah] = await InvItem.update(
      { saldo: literal(`saldo - ${jumlah}`), stok_keluar: literal(`stok_keluar + ${jumlah}`) },
      { where: { ...where, [Op.and]: [literal(`saldo >= jumlah_rusak + ${jumlah}`)] }, transaction }
    );
    if (!terubah) {
      const tersedia = await stokTersedia(where, transaction);
      throw new StokTidakCukupError(`Stok tidak cukup (tersedia ${tersedia}, diminta ${jumlah})`);
    }
    return;
  }

  throw new Error('Jenis mutasi stok harus "masuk" atau "keluar"');
};

/*
 * Membatalkan efek sebuah transaksi (dipakai saat transaksi dihapus).
 *   transaksi "masuk"  dibatalkan : stok berkurang; ditolak jika stok hasil transaksi itu sudah terpakai
 *   transaksi "keluar" dibatalkan : stok dikembalikan
 */
export const batalkanMutasiStok = async ({ id_item, id_jenis_lokasi, jenis, jumlah }, transaction) => {
  cekJumlah(jumlah);
  const where = { id_item, id_jenis_lokasi };

  if (jenis === "masuk") {
    const [terubah] = await InvItem.update(
      { saldo: literal(`saldo - ${jumlah}`), stok_masuk: literal(`stok_masuk - ${jumlah}`) },
      {
        where: { ...where, [Op.and]: [literal(`saldo >= jumlah_rusak + ${jumlah}`), literal(`stok_masuk >= ${jumlah}`)] },
        transaction
      }
    );
    if (!terubah) {
      throw new StokTidakCukupError("Transaksi masuk ini tidak bisa dihapus karena stoknya sudah terpakai");
    }
    return;
  }

  if (jenis === "keluar") {
    const [terubah] = await InvItem.update(
      { saldo: literal(`saldo + ${jumlah}`), stok_keluar: literal(`stok_keluar - ${jumlah}`) },
      { where: { ...where, [Op.and]: [literal(`stok_keluar >= ${jumlah}`)] }, transaction }
    );
    if (!terubah) {
      throw new StokTidakKonsistenError("Data stok tidak konsisten, transaksi keluar ini tidak bisa dibatalkan");
    }
    return;
  }

  throw new Error('Jenis mutasi stok harus "masuk" atau "keluar"');
};

/* ── Penyesuaian stok (opname) & kondisi rusak ───────────── */

export class PermintaanStokTidakValidError extends Error {
  constructor(message) {
    super(message);
    this.name = "PermintaanStokTidakValidError";
  }
}

const MAKS_ANGKA = 2147483647;

// Mengunci baris inventory sampai transaction selesai, supaya dua perubahan
// pada baris yang sama tidak saling menimpa
const kunciBaris = async (id_inventory_item, transaction) => {
  const row = await InvItem.findByPk(id_inventory_item, { transaction, lock: transaction.LOCK.UPDATE });
  if (!row) throw new PermintaanStokTidakValidError("Data inventory tidak ditemukan");
  return row;
};

// Menyimpan angka baru ke baris inventory dan mencatatnya di log, dalam transaction yang sama
const simpanPerubahan = async (row, { jenis_log, jumlah, saldoBaru, rusakBaru, alasan, pic }, transaction) => {
  const saldoLama = Number(row.saldo);
  const rusakLama = Number(row.jumlah_rusak);

  const perubahan = { saldo: saldoBaru, jumlah_rusak: rusakBaru };
  // Penyesuaian dan pembuangan mengubah total stok di luar transaksi, jadi dicatat sebagai koreksi
  if (jenis_log === "penyesuaian" || jenis_log === "buang_rusak") {
    perubahan.stok_koreksi = Number(row.stok_koreksi) + (saldoBaru - saldoLama);
  }
  await row.update(perubahan, { transaction });

  return InvItemLog.create({
    id_inventory_item: row.id_inventory_item,
    jenis_log,
    jumlah,
    saldo_sebelum: saldoLama,
    saldo_sesudah: saldoBaru,
    rusak_sebelum: rusakLama,
    rusak_sesudah: rusakBaru,
    alasan: alasan ?? null,
    pic
  }, { transaction });
};

/*
 * Penyesuaian stok (opname): stok_fisik adalah hasil hitung fisik barang BAIK.
 * Selisihnya terhadap stok baik di sistem diterapkan ke saldo; jumlah rusak tidak berubah.
 */
export const sesuaikanStok = async ({ id_inventory_item, stok_fisik, alasan, pic }, transaction) => {
  if (!Number.isInteger(stok_fisik) || stok_fisik < 0 || stok_fisik > MAKS_ANGKA) {
    throw new PermintaanStokTidakValidError("Stok fisik harus bilangan bulat 0 atau lebih");
  }

  const row   = await kunciBaris(id_inventory_item, transaction);
  const saldo = Number(row.saldo);
  const rusak = Number(row.jumlah_rusak);
  const baik  = saldo - rusak;
  const selisih = stok_fisik - baik;

  if (selisih === 0) {
    throw new PermintaanStokTidakValidError(`Stok fisik sama dengan stok baik di sistem (${baik}), tidak ada yang perlu disesuaikan`);
  }

  return simpanPerubahan(row, {
    jenis_log: "penyesuaian",
    jumlah: Math.abs(selisih),
    saldoBaru: rusak + stok_fisik,
    rusakBaru: rusak,
    alasan, pic
  }, transaction);
};

/*
 * Siklus barang rusak:
 *   tandai   : stok baik -> rusak           (saldo tetap)
 *   pulihkan : rusak -> stok baik           (saldo tetap)
 *   buang    : rusak dibuang dari stok      (saldo dan rusak berkurang)
 */
export const ubahKondisiRusak = async ({ id_inventory_item, aksi, jumlah, alasan, pic }, transaction) => {
  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > MAKS_ANGKA) {
    throw new PermintaanStokTidakValidError("Jumlah harus bilangan bulat minimal 1");
  }
  if (!["tandai", "pulihkan", "buang"].includes(aksi)) {
    throw new PermintaanStokTidakValidError('Aksi harus "tandai", "pulihkan", atau "buang"');
  }

  const row   = await kunciBaris(id_inventory_item, transaction);
  const saldo = Number(row.saldo);
  const rusak = Number(row.jumlah_rusak);
  const baik  = saldo - rusak;

  if (aksi === "tandai") {
    if (jumlah > baik) {
      throw new StokTidakCukupError(`Stok baik tidak cukup untuk ditandai rusak (tersedia ${baik}, diminta ${jumlah})`);
    }
    return simpanPerubahan(row, {
      jenis_log: "tandai_rusak", jumlah, saldoBaru: saldo, rusakBaru: rusak + jumlah, alasan, pic
    }, transaction);
  }

  if (jumlah > rusak) {
    throw new StokTidakCukupError(`Jumlah barang rusak tidak cukup (tersedia ${rusak}, diminta ${jumlah})`);
  }

  if (aksi === "pulihkan") {
    return simpanPerubahan(row, {
      jenis_log: "pulihkan_rusak", jumlah, saldoBaru: saldo, rusakBaru: rusak - jumlah, alasan, pic
    }, transaction);
  }

  return simpanPerubahan(row, {
    jenis_log: "buang_rusak", jumlah, saldoBaru: saldo - jumlah, rusakBaru: rusak - jumlah, alasan, pic
  }, transaction);
};