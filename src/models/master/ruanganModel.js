import { Sequelize } from "sequelize";
import db from "../../config/Database.js";

const { DataTypes } = Sequelize;

const Ruangan = db.define('prod_master_ruangan',{
    id_ruangan:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    kode_ruangan:{
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true
    },
    nama_ruangan:{
        type: DataTypes.STRING(150),
        allowNull: false
    },
    keterangan:{
        type: DataTypes.TEXT,
        allowNull: true
    }
},{
    freezeTableName:true
});

(async () => {
    await db.sync();
})();

export default Ruangan;