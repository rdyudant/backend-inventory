import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Apd from "../master/apdModel.js";
import JenisLokasi from "../master/jenisLokasiModel.js";

const { DataTypes } = Sequelize;

/*
 * Satu baris = stok satu APD di satu jenis lokasi.
 *   - Di lokasi pusat (Office): stok masuk dikurangi yang didistribusikan.
 *   - Di lokasi lain: stok hasil distribusi dari Office.
 * Baris dibuat otomatis oleh invApdService saat ada transaksi, dan angkanya
 * hanya diubah lewat service tersebut (bukan lewat form).
 */
const InvApd = db.define('prod_inventory_apd',{
    id_inventory_apd:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    id_apd:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    id_jenis_lokasi:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    stok:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    }
},{
    freezeTableName:true
});

// Catatan: kombinasi (id_apd, id_jenis_lokasi) harus unik. Aturan ini didefinisikan di tabel
// (UNIQUE KEY uq_inv_apd_lokasi), sengaja tidak diulang di model agar db.sync() tidak mencoba
// membuat index yang sama.

// Relasi. Alias "apd" dan "jenis_lokasi" dibaca juga oleh frontend.
Apd.hasMany(InvApd, { foreignKey: "id_apd", as: "inventory", onDelete: "RESTRICT", onUpdate: "CASCADE" });
InvApd.belongsTo(Apd, { foreignKey: "id_apd", as: "apd" });

JenisLokasi.hasMany(InvApd, { foreignKey: "id_jenis_lokasi", as: "inventory_apd", onDelete: "RESTRICT", onUpdate: "CASCADE" });
InvApd.belongsTo(JenisLokasi, { foreignKey: "id_jenis_lokasi", as: "jenis_lokasi" });

(async () => {
    await db.sync();
})();

export default InvApd;