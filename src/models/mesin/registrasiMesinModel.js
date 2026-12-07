import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Mesin from "../master/mesinModel.js";
import Ruangan from "../master/ruanganModel.js";

const { DataTypes } = Sequelize;

/*
 * Kondisi terkini sebuah mesin yang sudah diregistrasi: ruangannya, statusnya,
 * dan jadwal kalibrasinya. Satu mesin hanya punya satu registrasi (id_mesin unik).
 * Perubahan pada tabel ini dicatat otomatis ke prod_riwayat_mesin oleh controller.
 *
 * Data kalibrasi tidak punya tabel sendiri: halaman Kalibrasi Mesin adalah
 * tampilan turunan dari tanggal_kalibrasi dan next_due di sini.
 */
const RegistrasiMesin = db.define('prod_registrasi_mesin',{
    id_registrasi_mesin:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    id_mesin:{
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true
    },
    id_ruangan:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    status_mesin:{
        type: DataTypes.ENUM('tersedia', 'dipinjam', 'perbaikan', 'rusak', 'delisting', 'kalibrasi'),
        allowNull: false
    },
    tanggal_kalibrasi:{
        type: DataTypes.DATEONLY,
        allowNull: true
    },
    next_due:{
        type: DataTypes.DATEONLY,
        allowNull: true
    },
    keterangan:{
        type: DataTypes.TEXT,
        allowNull: true
    }
},{
    freezeTableName:true
});

// Relasi. Alias "mesin" dan "ruangan" dibaca juga oleh frontend.
Mesin.hasOne(RegistrasiMesin, { foreignKey: "id_mesin", as: "registrasi", onDelete: "RESTRICT", onUpdate: "CASCADE" });
RegistrasiMesin.belongsTo(Mesin, { foreignKey: "id_mesin", as: "mesin" });

Ruangan.hasMany(RegistrasiMesin, { foreignKey: "id_ruangan", as: "registrasi_mesin", onDelete: "RESTRICT", onUpdate: "CASCADE" });
RegistrasiMesin.belongsTo(Ruangan, { foreignKey: "id_ruangan", as: "ruangan" });

(async () => {
    await db.sync();
})();

export default RegistrasiMesin;