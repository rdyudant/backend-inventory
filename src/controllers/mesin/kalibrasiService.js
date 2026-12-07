/*
 * Aturan status kalibrasi, satu sumber untuk halaman Registrasi dan Kalibrasi.
 * Aturannya sama dengan yang sebelumnya dihitung di browser:
 *   tanpa next due        : Belum Kalibrasi
 *   next due sudah lewat  : Expired
 *   sisa 0..30 hari       : Next Due
 *   selebihnya            : Aman
 */

// "Hari ini" dihitung menurut waktu Indonesia (WIB), bukan zona waktu server,
// supaya statusnya tidak bergeser pada pagi hari jika server berjalan di UTC.
export const ZONA_WAKTU = "Asia/Jakarta";
export const BATAS_NEXT_DUE_HARI = 30;

// Tanggal hari ini (YYYY-MM-DD) menurut WIB
export const hariIni = () => new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA_WAKTU }).format(new Date());

const keHari = (tanggal) => {
  const [y, m, d] = String(tanggal).slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

export const hitungSisaHari = (nextDue, acuan = hariIni()) =>
  nextDue ? Math.round(keHari(nextDue) - keHari(acuan)) : null;

export const hitungStatusKalibrasi = (nextDue, acuan = hariIni()) => {
  if (!nextDue) return "Belum Kalibrasi";
  const sisa = hitungSisaHari(nextDue, acuan);
  if (sisa < 0) return "Expired";
  if (sisa <= BATAS_NEXT_DUE_HARI) return "Next Due";
  return "Aman";
};