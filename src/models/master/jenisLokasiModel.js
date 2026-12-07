import { Sequelize } from "sequelize";
import db from "../../config/Database.js";

const { DataTypes } = Sequelize;

const JenisLokasi = db.define('prod_master_jenis_lokasi',{
    id_jenis_lokasi:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    nama_jenis_lokasi:{
        type: DataTypes.STRING(100),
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

(async () => {
    await db.sync();
})();

export default JenisLokasi;