import { Op, QueryTypes, fn, col } from "sequelize";
import InvItem from "../models/inventory/invItemModel.js";
import InvItemLog from "../models/inventory/invItemLogModel.js";
import Item from "../models/master/itemModel.js";
import TransaksiItem from "../models/transaksi/txItemModel.js";
import TxApd from "../models/transaksi/txApdModel.js";
import Apd from "../models/master/apdModel.js";
import JenisLokasi from "../models/master/jenisLokasiModel.js";
import Mesin from "../models/master/mesinModel.js";
import Ruangan from "../models/master/ruanganModel.js";
import RegistrasiMesin from "../models/mesin/registrasiMesinModel.js";
import RiwayatMesin from "../models/mesin/riwayatMesinModel.js";
import { BATAS_NEXT_DUE_HARI, hariIni, hitungSisaHari, hitungStatusKalibrasi } from "./mesin/kalibrasiService.js";
import { cariLokasiPusat, BATAS_MENIPIS_APD } from "./inventory/invApdService.js";
import { formatWaktu, labelAktivitas } from "./mesin/riwayatMesinService.js";

/*
 * Dashboard tidak punya tabel sendiri: semuanya dirangkum dari tabel yang sudah ada,
 * dengan agregasi di SQL (bukan mengunduh semua daftar lalu menghitung di browser).
 * Setiap bagian dibungkus `aman()` supaya satu bagian yang gagal tidak menjatuhkan bagian lain;
 * bagian yang gagal bernilai null dan alasannya masuk ke daftar `peringatan`.
 */

const STATUS_MESIN = ["tersedia", "dipinjam", "perbaikan", "rusak", "delisting", "kalibrasi"];

export const bacaLimit = (nilai, bawaan, maks) => {
  const n = Number(nilai);
  return Number.isInteger(n) && n > 0 ? Math.min(n, maks) : bawaan;
};

const tambahHari = (tanggal, n) => {
  const [y, m, d] = tanggal.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

// Menjalankan satu bagian dashboard; jika gagal, bagian itu null dan alasannya dicatat
const buatPembungkus = (peringatan) => async (nama, kerjakan) => {
  try {
    return await kerjakan();
  } catch (err) {
    console.error(`Dashboard (${nama}):`, err);
    peringatan.push(err.name === "PermintaanStokApdError" ? err.message : `Bagian "${nama}" tidak dapat dimuat`);
    return null;
  }
};

/* ── Item: perlu restock ─────────────────────────────────── */

/*
 * Aturan (dihitung per ITEM di semua lokasi, bukan per baris lokasi):
 *   stok baik = jumlah (saldo - jumlah_rusak) di semua lokasi
 *   Habis   : stok baik 0, untuk item yang pernah punya stok atau punya safety stock
 *   Menipis : safety stock > 0 dan stok baik <= safety stock
 * Item tanpa riwayat stok dan tanpa safety stock tidak dihitung (belum dipakai).
 */
const SQL_ITEM = `
  SELECT i.id_item, i.kode_item, i.nama_item, i.uom, i.safety_stock,
         ji.nama_jenis_item,
         COUNT(inv.id_inventory_item) AS jumlah_baris,
         COALESCE(SUM(CAST(inv.saldo AS SIGNED) - CAST(inv.jumlah_rusak AS SIGNED)), 0) AS total_baik
  FROM prod_master_item i
  LEFT JOIN prod_master_jenis_item ji ON ji.id_jenis_item = i.id_jenis_item
  LEFT JOIN prod_inventory_item inv ON inv.id_item = i.id_item
  GROUP BY i.id_item, i.kode_item, i.nama_item, i.uom, i.safety_stock, ji.nama_jenis_item
  HAVING COUNT(inv.id_inventory_item) > 0 OR i.safety_stock > 0`;

const ambilItemPerluRestock = async () => {
  const rows = await InvItem.sequelize.query(SQL_ITEM, { type: QueryTypes.SELECT });
  const hasil = [];

  for (const r of rows) {
    const safety = Number(r.safety_stock ?? 0);
    const total  = Number(r.total_baik ?? 0);

    let status = null;
    if (total <= 0) status = "Habis";
    else if (safety > 0 && total <= safety) status = "Menipis";
    if (!status) continue;

    hasil.push({
      id_item:         r.id_item,
      kode_item:       r.kode_item,
      nama_item:       r.nama_item,
      uom:             r.uom,
      nama_jenis_item: r.nama_jenis_item,
      safety_stock:    safety,
      total_stok:      total,
      status,
      kekurangan:      Math.max(safety - total, 0)
    });
  }

  // Habis lebih dulu (yang punya safety stock didahulukan), lalu yang paling jauh di bawah safety stock
  return hasil.sort((a, b) => {
    if (a.status !== b.status) return a.status === "Habis" ? -1 : 1;
    if (a.status === "Habis") return b.safety_stock - a.safety_stock || a.nama_item.localeCompare(b.nama_item, "id");
    return a.total_stok / a.safety_stock - b.total_stok / b.safety_stock || a.nama_item.localeCompare(b.nama_item, "id");
  });
};

/* ── APD: perlu restock ──────────────────────────────────── */

/*
 * Restock APD diukur dari stok di lokasi pusat (Office), karena distribusi ke lokasi lain
 * bersumber dari sana. Batasnya sama dengan Inventory APD (BATAS_MENIPIS_APD).
 */
const SQL_APD = `
  SELECT a.id_apd, a.kode_apd, a.nama_apd, a.uom, a.kategori,
         COALESCE(SUM(CASE WHEN inv.id_jenis_lokasi = :pusat THEN inv.stok ELSE 0 END), 0) AS stok_office,
         COALESCE(SUM(CASE WHEN inv.id_jenis_lokasi <> :pusat THEN inv.stok ELSE 0 END), 0) AS stok_terdistribusi
  FROM prod_inventory_apd inv
  JOIN prod_master_apd a ON a.id_apd = inv.id_apd
  GROUP BY a.id_apd, a.kode_apd, a.nama_apd, a.uom, a.kategori`;

const ambilApdPerluRestock = async () => {
  const pusat = await cariLokasiPusat();
  const rows = await InvItem.sequelize.query(SQL_APD, {
    replacements: { pusat: pusat.id_jenis_lokasi },
    type: QueryTypes.SELECT
  });

  const hasil = [];
  for (const r of rows) {
    const stokOffice = Number(r.stok_office ?? 0);
    const status = stokOffice <= 0 ? "Habis" : stokOffice <= BATAS_MENIPIS_APD ? "Menipis" : null;
    if (!status) continue;

    hasil.push({
      id_apd:             r.id_apd,
      kode_apd:           r.kode_apd,
      nama_apd:           r.nama_apd,
      uom:                r.uom,
      kategori:           r.kategori,
      stok_office:        stokOffice,
      stok_terdistribusi: Number(r.stok_terdistribusi ?? 0),
      status
    });
  }

  return hasil.sort((a, b) =>
    (a.status === b.status ? 0 : a.status === "Habis" ? -1 : 1) ||
    a.stok_office - b.stok_office ||
    a.nama_apd.localeCompare(b.nama_apd, "id"));
};

/* ── Mesin: kalibrasi dan kondisi ────────────────────────── */

// Mesin delisting tidak perlu dikalibrasi, jadi tidak dihitung
const dasarKalibrasi = { status_mesin: { [Op.ne]: "delisting" } };

const kondisiKalibrasi = () => {
  const hari  = hariIni();
  const batas = tambahHari(hari, BATAS_NEXT_DUE_HARI);
  return {
    hari,
    expired:  { ...dasarKalibrasi, next_due: { [Op.lt]: hari } },
    nextDue:  { ...dasarKalibrasi, next_due: { [Op.gte]: hari, [Op.lte]: batas } },
    belum:    { ...dasarKalibrasi, next_due: null },
    mendesak: { ...dasarKalibrasi, next_due: { [Op.lte]: batas } }   // Expired + Next Due
  };
};

const STATUS_BERMASALAH = ["perbaikan", "rusak"];

const includeMesin = [
  { model: Mesin, as: "mesin", attributes: ["id_mesin", "kode_mesin", "nama_mesin"] },
  { model: Ruangan, as: "ruangan", attributes: ["id_ruangan", "nama_ruangan"] }
];

/* ── Ringkasan (kartu dan status mesin) ──────────────────── */

export const ambilRingkasan = async () => {
  const peringatan = [];
  const aman = buatPembungkus(peringatan);

  const item = await aman("Item", async () => {
    const semua = await ambilItemPerluRestock();
    const habis = semua.filter(x => x.status === "Habis").length;
    return { perlu_restock: semua.length, habis, menipis: semua.length - habis };
  });

  const apd = await aman("APD", async () => {
    const semua = await ambilApdPerluRestock();
    const habis = semua.filter(x => x.status === "Habis").length;
    return { perlu_restock: semua.length, habis, menipis: semua.length - habis };
  });

  const kalibrasi = await aman("Kalibrasi", async () => {
    const k = kondisiKalibrasi();
    const [expired, nextDue, belum] = await Promise.all([
      RegistrasiMesin.count({ where: k.expired }),
      RegistrasiMesin.count({ where: k.nextDue }),
      RegistrasiMesin.count({ where: k.belum })
    ]);
    return { mendesak: expired + nextDue, expired, next_due: nextDue, belum_kalibrasi: belum };
  });

  const mesin = await aman("Mesin", async () => {
    const baris = await RegistrasiMesin.findAll({
      attributes: ["status_mesin", [fn("COUNT", col("id_registrasi_mesin")), "jumlah"]],
      group: ["status_mesin"],
      raw: true
    });
    const per_status = Object.fromEntries(STATUS_MESIN.map(s => [s, 0]));
    for (const b of baris) per_status[b.status_mesin] = Number(b.jumlah);

    return {
      total: Object.values(per_status).reduce((n, v) => n + v, 0),
      bermasalah: STATUS_BERMASALAH.reduce((n, s) => n + per_status[s], 0),
      per_status
    };
  });

  const sekarang = new Date();
  return {
    data: {
      item, apd, kalibrasi, mesin,
      diperbarui: { waktu_iso: sekarang.toISOString(), waktu: formatWaktu(sekarang) }
    },
    peringatan
  };
};

/* ── Perlu perhatian (daftar teratas per kategori) ───────── */

export const ambilPerluPerhatian = async (limit) => {
  const peringatan = [];
  const aman = buatPembungkus(peringatan);

  const item = await aman("Item", async () => {
    const semua = await ambilItemPerluRestock();
    return { total: semua.length, data: semua.slice(0, limit) };
  });

  const apd = await aman("APD", async () => {
    const semua = await ambilApdPerluRestock();
    return { total: semua.length, data: semua.slice(0, limit) };
  });

  const acuan = hariIni();

  const kalibrasi = await aman("Kalibrasi", async () => {
    const k = kondisiKalibrasi();
    const [total, rows] = await Promise.all([
      RegistrasiMesin.count({ where: k.mendesak }),
      RegistrasiMesin.findAll({
        where: k.mendesak,
        include: includeMesin,
        order: [["next_due", "ASC"], [{ model: Mesin, as: "mesin" }, "kode_mesin", "ASC"]],
        limit
      })
    ]);
    return {
      total,
      data: rows.map(r => {
        const d = r.get({ plain: true });
        return {
          id_registrasi_mesin: d.id_registrasi_mesin,
          id_mesin:            d.id_mesin,
          kode_mesin:          d.mesin?.kode_mesin ?? null,
          nama_mesin:          d.mesin?.nama_mesin ?? null,
          nama_ruangan:        d.ruangan?.nama_ruangan ?? null,
          status_mesin:        d.status_mesin,
          next_due:            d.next_due,
          status_kalibrasi:    hitungStatusKalibrasi(d.next_due, acuan),
          sisa_hari:           hitungSisaHari(d.next_due, acuan)
        };
      })
    };
  });

  const mesin = await aman("Mesin", async () => {
    const where = { status_mesin: { [Op.in]: STATUS_BERMASALAH } };
    const [total, rows] = await Promise.all([
      RegistrasiMesin.count({ where }),
      RegistrasiMesin.findAll({
        where,
        include: includeMesin,
        // rusak lebih dulu daripada perbaikan, lalu yang paling lama tidak berubah
        order: [["status_mesin", "DESC"], ["updatedAt", "ASC"]],
        limit
      })
    ]);
    return {
      total,
      data: rows.map(r => {
        const d = r.get({ plain: true });
        return {
          id_registrasi_mesin: d.id_registrasi_mesin,
          id_mesin:            d.id_mesin,
          kode_mesin:          d.mesin?.kode_mesin ?? null,
          nama_mesin:          d.mesin?.nama_mesin ?? null,
          nama_ruangan:        d.ruangan?.nama_ruangan ?? null,
          status_mesin:        d.status_mesin,
          terakhir_diubah:     formatWaktu(d.updatedAt)
        };
      })
    };
  });

  return { data: { item, apd, kalibrasi, mesin }, peringatan };
};

/* ── Aktivitas terbaru (gabungan beberapa sumber) ────────── */

const kelompokkan = (rows, kunci) => {
  const peta = new Map();
  for (const r of rows) {
    const k = kunci(r);
    if (!peta.has(k)) peta.set(k, []);
    peta.get(k).push(r);
  }
  return [...peta.values()];   // urutan kemunculan = yang terbaru lebih dulu
};

// Baris yang disimpan dalam satu transaksi dibuat dalam hitungan milidetik; satu detik yang sama,
// jenis, lokasi, dan pelaku yang sama dianggap satu kejadian
const detik = (nilai) => Math.floor(new Date(nilai).getTime() / 1000);

const ringkasBaris = (grup, ambil) => {
  const teks = grup.slice(0, 3).map(ambil).join(", ");
  return grup.length > 3 ? `${teks}, +${grup.length - 3} lainnya` : teks;
};

const entri = (data) => ({ ...data, _waktu: new Date(data._waktu) });

const aktivitasTransaksiItem = async () => {
  const rows = await TransaksiItem.findAll({
    include: [
      { model: Item, as: "item", attributes: ["kode_item", "nama_item", "uom"] },
      { model: JenisLokasi, as: "jenis_lokasi", attributes: ["nama_jenis_lokasi"] }
    ],
    order: [["createdAt", "DESC"], ["id_transaksi_item", "DESC"]],
    limit: 100
  });

  return kelompokkan(rows, r => `${detik(r.createdAt)}|${r.jenis_transaksi}|${r.id_jenis_lokasi}|${r.sumber_transaksi}`)
    .map(grup => {
      const p = grup[0];
      return entri({
        id: `ti-${p.id_transaksi_item}`,
        kategori: "transaksi_item",
        jenis: p.jenis_transaksi,
        judul: p.jenis_transaksi === "masuk" ? "Barang masuk" : "Barang keluar",
        detail: `${ringkasBaris(grup, x => `${x.item?.nama_item ?? "-"} (${x.jumlah} ${x.item?.uom ?? ""})`.replace(" )", ")"))} di ${p.jenis_lokasi?.nama_jenis_lokasi ?? "-"}`,
        oleh: p.sumber_transaksi,
        jumlah_item: grup.length,
        _waktu: p.createdAt
      });
    });
};

const aktivitasTransaksiApd = async () => {
  const rows = await TxApd.findAll({
    include: [
      { model: Apd, as: "apd", attributes: ["kode_apd", "nama_apd", "uom"] },
      { model: JenisLokasi, as: "jenis_lokasi", attributes: ["nama_jenis_lokasi"] }
    ],
    order: [["createdAt", "DESC"], ["id_transaksi_apd", "DESC"]],
    limit: 100
  });

  return kelompokkan(rows, r => `${detik(r.createdAt)}|${r.jenis_transaksi}|${r.id_jenis_lokasi}|${r.nama_lengkap}`)
    .map(grup => {
      const p = grup[0];
      const masuk = p.jenis_transaksi === "masuk";
      return entri({
        id: `ta-${p.id_transaksi_apd}`,
        kategori: "transaksi_apd",
        jenis: p.jenis_transaksi,
        judul: masuk ? "APD masuk" : "Distribusi APD",
        detail: `${ringkasBaris(grup, x => `${x.apd?.nama_apd ?? "-"} (${x.jumlah} ${x.apd?.uom ?? ""})`.replace(" )", ")"))} ${masuk ? "ke" : "untuk"} ${p.jenis_lokasi?.nama_jenis_lokasi ?? "-"}`,
        oleh: p.nama_lengkap,
        jumlah_item: grup.length,
        _waktu: p.createdAt
      });
    });
};

const JUDUL_LOG = {
  penyesuaian:    "Penyesuaian stok",
  tandai_rusak:   "Barang ditandai rusak",
  pulihkan_rusak: "Barang rusak dipulihkan",
  buang_rusak:    "Barang rusak dibuang"
};

const aktivitasStok = async () => {
  const rows = await InvItemLog.findAll({
    include: [{
      model: InvItem,
      as: "inventory_item",
      include: [
        { model: Item, as: "item", attributes: ["kode_item", "nama_item", "uom"] },
        { model: JenisLokasi, as: "jenis_lokasi", attributes: ["nama_jenis_lokasi"] }
      ]
    }],
    order: [["createdAt", "DESC"], ["id_log", "DESC"]],
    limit: 30
  });

  return rows.map(r => {
    const d = r.get({ plain: true });
    const nama = d.inventory_item?.item?.nama_item ?? "-";
    const lokasi = d.inventory_item?.jenis_lokasi?.nama_jenis_lokasi ?? "-";
    const selisih = d.saldo_sesudah - d.saldo_sebelum;
    const uraian = d.jenis_log === "penyesuaian"
      ? `${nama} di ${lokasi}: ${selisih > 0 ? "+" : ""}${selisih}${d.alasan ? ` (${d.alasan})` : ""}`
      : `${d.jumlah} ${nama} di ${lokasi}${d.alasan ? ` (${d.alasan})` : ""}`;

    return entri({
      id: `sl-${d.id_log}`,
      kategori: "stok",
      jenis: d.jenis_log,
      judul: JUDUL_LOG[d.jenis_log] ?? d.jenis_log,
      detail: uraian,
      oleh: d.pic,
      jumlah_item: 1,
      _waktu: d.createdAt
    });
  });
};

const aktivitasMesin = async () => {
  const rows = await RiwayatMesin.findAll({
    include: [{ model: Mesin, as: "mesin", attributes: ["kode_mesin", "nama_mesin"] }],
    order: [["createdAt", "DESC"], ["id_riwayat_mesin", "DESC"]],
    limit: 30
  });

  return rows.map(r => {
    const d = r.get({ plain: true });
    return entri({
      id: `rm-${d.id_riwayat_mesin}`,
      kategori: "mesin",
      jenis: d.aktivitas,
      judul: labelAktivitas(d.aktivitas),
      detail: `${d.mesin?.kode_mesin ?? "-"} ${d.mesin?.nama_mesin ?? ""}: ${d.detail}`.replace(" :", ":"),
      oleh: d.nama_user || d.nik || "-",
      jumlah_item: 1,
      _waktu: d.createdAt
    });
  });
};

export const ambilAktivitas = async (limit) => {
  const peringatan = [];
  const aman = buatPembungkus(peringatan);

  const sumber = await Promise.all([
    aman("Transaksi item", aktivitasTransaksiItem),
    aman("Transaksi APD", aktivitasTransaksiApd),
    aman("Penyesuaian stok", aktivitasStok),
    aman("Riwayat mesin", aktivitasMesin)
  ]);

  const data = sumber.flat().filter(Boolean)
    .sort((a, b) => b._waktu - a._waktu)
    .slice(0, limit)
    .map(({ _waktu, ...sisa }) => ({ ...sisa, waktu_iso: _waktu.toISOString(), waktu: formatWaktu(_waktu) }));

  return { data, peringatan };
};