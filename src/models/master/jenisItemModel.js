import { Sequelize } from "sequelize";
import db from "../../config/Database.js";

const { DataTypes } = Sequelize;

const JenisItem = db.define('prod_master_jenis_item',{
    id_jenis_item:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    nama_jenis_item:{
        type: DataTypes.STRING,
        allowNull: false
    },
    kode_prefix:{
        type: DataTypes.STRING(10),
        allowNull: false,
        unique: true
    },
    keterangan:{
        type: DataTypes.TEXT,
        allowNull: true
    }
},{
    freezeTableName:true
});

export default JenisItem;