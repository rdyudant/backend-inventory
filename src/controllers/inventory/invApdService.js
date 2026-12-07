import { Op, literal } from "sequelize";
import InvApd from "../../models/inventory/invApdModel.js";
import JenisLokasi from "../../models/master/jenisLokasiModel.js";

/*
 * Satu-satunya tempat stok APD diubah. Dipanggil oleh txApdController DI DALAM
 * database transaction-nya, sehingga data transaksi dan stok berubah bersamaan atau batal bersamaan.
 *
 * Alur stok APD:
 *   masuk  : stok Office bertambah
 *   keluar : distribusi dari Office ke lokasi tujuan
 *            (stok Office berkurang, stok lokasi tujuan bertambah)
 *
 * Semua perubahan memakai satu perintah UPDATE atomik (stok = stok + n), bukan baca-lalu-tulis.
 */

// Lokasi pusat dikenali dari NAMA-nya di Master Data Jenis Lokasi, bukan dari id,
// karena id bergantung pada urutan input data di setiap database.
export const NAMA_LOKASI_PUSAT = "Office";
export const BATAS_MENIPIS_APD = 5;

export class StokApdTidakCukupError extends Error {
  constructor(message) {
    super(message);
    this.name = "StokApdTidakCukupError";
  }
}

export class PermintaanStokApdError extends Error {
  constructor(message) {
    super(message);
    this.name = "PermintaanStokApdError";
  }
}

export const cariLokasiPusat = async (transaction) => {
  const pusat = await JenisLokasi.findOne({ where: { nama_jenis_lokasi: NAMA_LOKASI_PUSAT }, transaction });
  if (!pusat) {
    throw new PermintaanStokApdError(
      `Jenis lokasi pusat "${NAMA_LOKASI_PUSAT}" belum ada di Master Data Jenis Lokasi`
    );
  }
  return pusat;
};

// masuk hanya ke lokasi pusat; keluar (distribusi) harus ke lokasi lain
export const periksaAturanLokasi = ({ jenis, id_jenis_lokasi, pusat }) => {
  if (jenis === "masuk" && id_jenis_lokasi !== pusat.id_jenis_lokasi) {
    throw new PermintaanStokApdError(`Transaksi masuk hanya bisa ke lokasi ${pusat.nama_jenis_lokasi}`);
  }
  if (jenis === "keluar" && id_jenis_lokasi === pusat.id_jenis_lokasi) {
    throw new PermintaanStokApdError(`Transaksi keluar harus ke lokasi tujuan selain ${pusat.nama_jenis_lokasi}`);
  }
};

const cekJumlah = (jumlah) => {
  if (!Number.isInteger(jumlah) || jumlah < 1) {
    throw new Error("Jumlah mutasi stok harus bilangan bulat minimal 1");
  }
};

const tambah = async ({ id_apd, id_jenis_lokasi }, jumlah, transaction) => {
  const where = { id_apd, id_jenis_lokasi };
  await InvApd.findOrCreate({ where, defaults: { ...where }, transaction });
  await InvApd.update({ stok: literal(`stok + ${jumlah}`) }, { where, transaction });
};

// Mengurangi stok hanya jika stoknya cukup; jika tidak, melempar error dengan pesan dari pesanKurang(tersedia)
const kurangi = async ({ id_apd, id_jenis_lokasi }, jumlah, transaction, pesanKurang) => {
  const where = { id_apd, id_jenis_lokasi };
  const [terubah] = await InvApd.update(
    { stok: literal(`stok - ${jumlah}`) },
    { where: { ...where, stok: { [Op.gte]: jumlah } }, transaction }
  );
  if (!terubah) {
    const row = await InvApd.findOne({ attributes: ["stok"], where, transaction, raw: true });
    throw new StokApdTidakCukupError(pesanKurang(row ? Number(row.stok) : 0));
  }
};

/*
 * Mencatat efek sebuah transaksi pada stok.
 * `pusat` adalah hasil cariLokasiPusat() (dicari sekali oleh controller).
 */
export const catatMutasiApd = async ({ id_apd, jenis, id_jenis_lokasi, jumlah, pusat }, transaction) => {
  cekJumlah(jumlah);
  periksaAturanLokasi({ jenis, id_jenis_lokasi, pusat });

  if (jenis === "masuk") {
    await tambah({ id_apd, id_jenis_lokasi: pusat.id_jenis_lokasi }, jumlah, transaction);
    return;
  }

  if (jenis === "keluar") {
    // Urutan tetap: baris Office dulu, lalu baris tujuan (mencegah deadlock antar transaksi)
    await kurangi({ id_apd, id_jenis_lokasi: pusat.id_jenis_lokasi }, jumlah, transaction,
      (tersedia) => `Stok di ${pusat.nama_jenis_lokasi} tidak cukup (tersedia ${tersedia}, diminta ${jumlah})`);
    await tambah({ id_apd, id_jenis_lokasi }, jumlah, transaction);
    return;
  }

  throw new Error('Jenis mutasi stok harus "masuk" atau "keluar"');
};

/*
 * Membatalkan efek sebuah transaksi (dipakai saat transaksi dihapus).
 *   masuk  dibatalkan : stok Office berkurang; ditolak jika stok itu sudah didistribusikan
 *   keluar dibatalkan : stok Office kembali, stok lokasi tujuan berkurang; ditolak jika stok di tujuan sudah berkurang
 */
export const batalkanMutasiApd = async ({ id_apd, jenis, id_jenis_lokasi, jumlah, pusat }, transaction) => {
  cekJumlah(jumlah);

  if (jenis === "masuk") {
    await kurangi({ id_apd, id_jenis_lokasi: pusat.id_jenis_lokasi }, jumlah, transaction,
      (tersedia) => `Transaksi masuk ini tidak bisa dihapus karena stoknya sudah didistribusikan (stok di ${pusat.nama_jenis_lokasi} ${tersedia}, perlu ${jumlah})`);
    return;
  }

  if (jenis === "keluar") {
    await tambah({ id_apd, id_jenis_lokasi: pusat.id_jenis_lokasi }, jumlah, transaction);
    await kurangi({ id_apd, id_jenis_lokasi }, jumlah, transaction,
      (tersedia) => `Distribusi ini tidak bisa dihapus karena stok di lokasi tujuan sudah berkurang (tersedia ${tersedia}, perlu ${jumlah})`);
    return;
  }

  throw new Error('Jenis mutasi stok harus "masuk" atau "keluar"');
};