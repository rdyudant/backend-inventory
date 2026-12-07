import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import JenisItem from "./jenisItemModel.js";

const { DataTypes } = Sequelize;

const Apd = db.define('prod_master_apd',{
    id_apd:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    kode_apd:{
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true
    },
    nama_apd:{
        type: DataTypes.STRING(150),
        allowNull: false
    },
    id_jenis_item:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    kategori:{
        type: DataTypes.ENUM('Operasional', 'Safety K3', 'ISO'),
        allowNull: false
    },
    uom:{
        type: DataTypes.STRING(20),
        allowNull: false
    }
},{
    freezeTableName:true
});

// Relasi: setiap APD punya satu jenis item.
// Alias "jenis_item" dipakai controller dan dibaca juga oleh frontend.
JenisItem.hasMany(Apd, { foreignKey: "id_jenis_item", as: "apd", onDelete: "RESTRICT", onUpdate: "CASCADE" });
Apd.belongsTo(JenisItem, { foreignKey: "id_jenis_item", as: "jenis_item" });

(async () => {
    await db.sync();
})();

export default Apd;