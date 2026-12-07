import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Item from "../master/itemModel.js";
import JenisLokasi from "../master/jenisLokasiModel.js";

const { DataTypes } = Sequelize;

/*
 * Satu baris = stok satu item di satu jenis lokasi.
 * Baris dibuat otomatis saat ada transaksi masuk pertama untuk kombinasi tersebut,
 * dan angkanya hanya diubah lewat invItemService (bukan lewat form).
 *
 *   saldo        : stok saat ini (termasuk yang rusak)
 *   stok_masuk   : total kumulatif yang pernah masuk
 *   stok_keluar  : total kumulatif yang pernah keluar
 *   jumlah_rusak : bagian dari saldo yang rusak
 *   jumlah_baik  : tidak disimpan, dihitung = saldo - jumlah_rusak
 */
const InvItem = db.define('prod_inventory_item',{
    id_inventory_item:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    id_item:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    id_jenis_lokasi:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    saldo:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    },
    stok_masuk:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    },
    stok_keluar:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    },
    // Total koreksi manual (penyesuaian stok dan pembuangan barang rusak). Bisa negatif.
    // Selalu berlaku: saldo = stok_masuk - stok_keluar + stok_koreksi
    stok_koreksi:{
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    },
    jumlah_rusak:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    }
},{
    freezeTableName:true
});

// Catatan: kombinasi (id_item, id_jenis_lokasi) harus unik. Aturan ini didefinisikan di tabel
// (UNIQUE KEY uq_inv_item_lokasi), sengaja tidak diulang di model agar db.sync() tidak mencoba
// membuat index yang sama.

// Relasi. Alias "item" dan "jenis_lokasi" dipakai controller dan dibaca juga oleh frontend.
Item.hasMany(InvItem, { foreignKey: "id_item", as: "inventory", onDelete: "RESTRICT", onUpdate: "CASCADE" });
InvItem.belongsTo(Item, { foreignKey: "id_item", as: "item" });

JenisLokasi.hasMany(InvItem, { foreignKey: "id_jenis_lokasi", as: "inventory_item", onDelete: "RESTRICT", onUpdate: "CASCADE" });
InvItem.belongsTo(JenisLokasi, { foreignKey: "id_jenis_lokasi", as: "jenis_lokasi" });

(async () => {
    await db.sync();
})();

export default InvItem;