import RiwayatMesin from "../../models/mesin/riwayatMesinModel.js";
import { ZONA_WAKTU } from "./kalibrasiService.js";

/*
 * Satu-satunya tempat riwayat mesin ditulis. Dipanggil registrasiMesinController
 * DI DALAM database transaction-nya, sehingga perubahan dan catatannya
 * tersimpan bersamaan atau batal bersamaan.
 */

/* ── Identitas pengguna ──────────────────────────────────── */

export class IdentitasTidakDitemukanError extends Error {
  constructor(message) {
    super(message);
    this.name = "IdentitasTidakDitemukanError";
  }
}

export class NamaKaryawanTidakTersediaError extends Error {
  constructor(message) {
    super(message);
    this.name = "NamaKaryawanTidakTersediaError";
  }
}

// NIK berasal dari username di token yang sudah diverifikasi middleware, bukan dari body request.
export const ambilIdentitas = async (req) => {
  const nik = String(req.nik ?? "").trim();
  if (!nik) {
    throw new IdentitasTidakDitemukanError("Pengguna tidak terautentikasi");
  }

  let response;
  try {
    response = await fetch(
      process.env.KARYAWAN_DETAIL_API_URL || "https://herbaemas.com/karyawan-detail",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: req.headers.authorization
        },
        body: JSON.stringify({ nik }),
        signal: AbortSignal.timeout(5000)
      }
    );
  } catch {
    throw new NamaKaryawanTidakTersediaError("Tidak dapat menghubungi layanan data karyawan");
  }

  if (!response.ok) {
    throw new NamaKaryawanTidakTersediaError(
      `Layanan data karyawan mengembalikan HTTP ${response.status}`
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new NamaKaryawanTidakTersediaError("Respons layanan data karyawan tidak valid");
  }

  const profil = Array.isArray(payload)
    ? payload[0]
    : payload?.data?.[0] || payload?.data || payload;
  const nama_user = typeof profil?.nama === "string" ? profil.nama.trim() : "";
  if (!nama_user) {
    throw new NamaKaryawanTidakTersediaError("Nama karyawan tidak ditemukan");
  }

  return { nik, nama_user };
};

/* ── Format tampilan ─────────────────────────────────────── */

const LABEL_AKTIVITAS = {
  registrasi:       "Registrasi",
  perubahan_status: "Perubahan Status",
  kalibrasi:        "Kalibrasi",
  perbaikan:        "Perbaikan",
  delisting:        "Delisting",
  pindah_ruangan:   "Pindah Ruangan",
  hapus_registrasi: "Hapus Registrasi"
};

export const labelAktivitas = (kode) => LABEL_AKTIVITAS[kode] ?? kode;

export const labelStatus = (status) => {
  const s = String(status ?? "");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "-";
};

// Tanggal tanpa jam (YYYY-MM-DD) menjadi "12 Jun 2026"; tanpa pergeseran zona waktu
const formatTanggalPendek = (tanggal) => {
  if (!tanggal) return "-";
  const [y, m, d] = String(tanggal).slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, d)));
};

// Waktu kejadian menurut WIB: "12 Jun 2026 • 08:30"
export const formatWaktu = (nilai) => {
  const d = new Date(nilai);
  if (isNaN(d)) return "-";
  const tanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: ZONA_WAKTU }).format(d);
  const jam = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONA_WAKTU }).format(d);
  return `${tanggal} • ${jam}`;
};

/* ── Aturan: perubahan apa yang dicatat sebagai apa ──────── */

const detailKalibrasi = (tanggal, nextDue) =>
  !tanggal && !nextDue
    ? "Data kalibrasi dikosongkan"
    : `Kalibrasi tanggal ${formatTanggalPendek(tanggal)}, next due ${formatTanggalPendek(nextDue)}`;

// Registrasi baru: satu catatan registrasi, ditambah catatan kalibrasi jika jadwalnya diisi
export const catatanRegistrasiBaru = ({ nama_ruangan, status_mesin, tanggal_kalibrasi, next_due }) => {
  const daftar = [{
    aktivitas: "registrasi",
    detail: `Mesin diregistrasi ke ${nama_ruangan} dengan status ${labelStatus(status_mesin)}`
  }];
  if (tanggal_kalibrasi || next_due) {
    daftar.push({ aktivitas: "kalibrasi", detail: detailKalibrasi(tanggal_kalibrasi, next_due) });
  }
  return daftar;
};

/*
 * Perubahan data registrasi. Satu kali edit bisa menghasilkan beberapa catatan.
 * Perubahan keterangan saja tidak dicatat.
 *   status berubah           : "perubahan_status" (atau "perbaikan" / "delisting" jika itu status barunya)
 *   ruangan berubah          : "pindah_ruangan"
 *   tanggal kalibrasi / next due berubah : "kalibrasi"
 * Kalimat status memakai pola "dari X menjadi Y" karena frontend Riwayat membacanya untuk linimasa.
 */
export const catatanPerubahan = ({ sebelum, sesudah }) => {
  const daftar = [];

  if (sebelum.status_mesin !== sesudah.status_mesin) {
    const aktivitas =
      sesudah.status_mesin === "perbaikan" ? "perbaikan" :
      sesudah.status_mesin === "delisting" ? "delisting" : "perubahan_status";
    daftar.push({
      aktivitas,
      detail: `Status berubah dari ${labelStatus(sebelum.status_mesin)} menjadi ${labelStatus(sesudah.status_mesin)}`
    });
  }

  if (sebelum.id_ruangan !== sesudah.id_ruangan) {
    daftar.push({
      aktivitas: "pindah_ruangan",
      detail: `Mesin dipindahkan dari ${sebelum.nama_ruangan} ke ${sesudah.nama_ruangan}`
    });
  }

  if (sebelum.tanggal_kalibrasi !== sesudah.tanggal_kalibrasi || sebelum.next_due !== sesudah.next_due) {
    daftar.push({ aktivitas: "kalibrasi", detail: detailKalibrasi(sesudah.tanggal_kalibrasi, sesudah.next_due) });
  }

  return daftar;
};

export const catatanPenghapusan = ({ nama_ruangan }) => [{
  aktivitas: "hapus_registrasi",
  detail: `Registrasi mesin dihapus dari ruangan ${nama_ruangan ?? "-"}`
}];

/* ── Penulis catatan ─────────────────────────────────────── */

// status_mesin = status setelah perubahan; catatan = keterangan registrasi saat itu
export const catatRiwayat = async (daftar, { id_mesin, status_mesin, catatan, identitas }, transaction) => {
  for (const item of daftar) {
    await RiwayatMesin.create({
      id_mesin,
      aktivitas: item.aktivitas,
      status_mesin,
      detail: String(item.detail).slice(0, 500),
      catatan: catatan ?? null,
      nik: identitas.nik,
      nama_user: identitas.nama_user
    }, { transaction });
  }
};