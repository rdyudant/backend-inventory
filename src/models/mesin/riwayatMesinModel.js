import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Mesin from "../master/mesinModel.js";

const { DataTypes } = Sequelize;

/*
 * Catatan aktivitas mesin. Hanya DITULIS oleh registrasiMesinController (lewat
 * riwayatMesinService) dalam database transaction yang sama dengan perubahannya,
 * dan tidak pernah diubah atau dihapus.
 *
 * Terikat ke mesin (id_mesin), bukan ke registrasi, supaya riwayat tetap ada
 * walaupun registrasinya dihapus.
 *
 *   nik       : NIK dari username pada token yang sudah diverifikasi
 *   nama_user : Nama karyawan dari layanan data karyawan saat riwayat dicatat
 */
const RiwayatMesin = db.define('prod_riwayat_mesin',{
    id_riwayat_mesin:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    id_mesin:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    aktivitas:{
        type: DataTypes.ENUM('registrasi', 'perubahan_status', 'kalibrasi', 'perbaikan', 'delisting', 'pindah_ruangan', 'hapus_registrasi'),
        allowNull: false
    },
    status_mesin:{
        type: DataTypes.ENUM('tersedia', 'dipinjam', 'perbaikan', 'rusak', 'delisting', 'kalibrasi'),
        allowNull: false
    },
    detail:{
        type: DataTypes.STRING(500),
        allowNull: false
    },
    catatan:{
        type: DataTypes.TEXT,
        allowNull: true
    },
    nik:{
        type: DataTypes.STRING(50),
        allowNull: false
    },
    nama_user:{
        type: DataTypes.STRING(255),
        allowNull: true
    }
},{
    freezeTableName:true,
    updatedAt: false   // catatan tidak pernah diubah, jadi hanya ada createdAt
});

Mesin.hasMany(RiwayatMesin, { foreignKey: "id_mesin", as: "riwayat", onDelete: "RESTRICT", onUpdate: "CASCADE" });
RiwayatMesin.belongsTo(Mesin, { foreignKey: "id_mesin", as: "mesin" });

(async () => {
    await db.sync();
})();

export default RiwayatMesin;