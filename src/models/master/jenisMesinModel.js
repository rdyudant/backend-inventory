import { Sequelize } from "sequelize";
import db from "../../config/Database.js";

const { DataTypes } = Sequelize;

const JenisMesin = db.define('prod_master_jenis_mesin',{
    id_jenis_mesin:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    nama_jenis_mesin:{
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

export default JenisMesin;