import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import JenisMesin from "./jenisMesinModel.js";

const { DataTypes } = Sequelize;

const Mesin = db.define('prod_master_mesin',{
    id_mesin:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    kode_mesin:{
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true
    },
    nama_mesin:{
        type: DataTypes.STRING(150),
        allowNull: false
    },
    id_jenis_mesin:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    merk:{
        type: DataTypes.STRING(100),
        allowNull: true
    },
    spesifikasi:{
        type: DataTypes.TEXT,
        allowNull: true
    },
    status_aktif:{
        type: DataTypes.ENUM('aktif', 'nonaktif'),
        allowNull: false,
        defaultValue: 'aktif'
    }
},{
    freezeTableName:true
});

// Relasi: setiap mesin punya satu jenis mesin.
// Alias "jenis_mesin" dipakai controller dan dibaca juga oleh frontend.
JenisMesin.hasMany(Mesin, { foreignKey: "id_jenis_mesin", as: "mesin", onDelete: "RESTRICT", onUpdate: "CASCADE" });
Mesin.belongsTo(JenisMesin, { foreignKey: "id_jenis_mesin", as: "jenis_mesin" });

(async () => {
    await db.sync();
})();

export default Mesin;