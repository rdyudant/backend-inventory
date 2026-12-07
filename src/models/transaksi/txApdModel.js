import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Apd from "../master/apdModel.js";
import JenisLokasi from "../master/jenisLokasiModel.js";

const { DataTypes } = Sequelize;

/*
 * Satu baris = satu APD dalam satu transaksi.
 *   masuk  : APD masuk ke lokasi pusat (Office)
 *   keluar : APD didistribusikan dari Office ke id_jenis_lokasi (lokasi tujuan)
 * Transaksi dengan beberapa APD disimpan sebagai beberapa baris yang berbagi
 * tanggal, nama PIC, jenis, dan lokasi yang sama.
 */
const TxApd = db.define('prod_transaksi_apd',{
    id_transaksi_apd:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    tanggal_transaksi:{
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    jenis_transaksi:{
        type: DataTypes.ENUM('masuk', 'keluar'),
        allowNull: false
    },
    nama_lengkap:{
        type: DataTypes.STRING(150),
        allowNull: false
    },
    id_jenis_lokasi:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    id_apd:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    jumlah:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    keterangan:{
        type: DataTypes.TEXT,
        allowNull: true
    }
},{
    freezeTableName:true
});

// Relasi. Alias "apd" dan "jenis_lokasi" dibaca juga oleh frontend.
Apd.hasMany(TxApd, { foreignKey: "id_apd", as: "transaksi", onDelete: "RESTRICT", onUpdate: "CASCADE" });
TxApd.belongsTo(Apd, { foreignKey: "id_apd", as: "apd" });

JenisLokasi.hasMany(TxApd, { foreignKey: "id_jenis_lokasi", as: "transaksi_apd", onDelete: "RESTRICT", onUpdate: "CASCADE" });
TxApd.belongsTo(JenisLokasi, { foreignKey: "id_jenis_lokasi", as: "jenis_lokasi" });

(async () => {
    await db.sync();
})();

export default TxApd;