import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import JenisItem from "./jenisItemModel.js";

const { DataTypes } = Sequelize;

const Item = db.define('prod_master_item',{
    id_item:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    kode_item:{
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true
    },
    nama_item:{
        type: DataTypes.STRING,
        allowNull: false
    },
    id_jenis_item:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    tipe_pemakaian:{
        type: DataTypes.ENUM('consumable', 'non_consumable'),
        allowNull: false,
        defaultValue: 'consumable'
    },
    uom:{
        type: DataTypes.STRING(20),
        allowNull: true
    },
    safety_stock:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0
    },
    keterangan:{
        type: DataTypes.TEXT,
        allowNull: true
    }
},{
    freezeTableName:true
});

JenisItem.hasMany(Item, { foreignKey: "id_jenis_item", as: "items", onDelete: "RESTRICT", onUpdate: "CASCADE" });
Item.belongsTo(JenisItem, { foreignKey: "id_jenis_item", as: "jenis_item" });

export default Item;