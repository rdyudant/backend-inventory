import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import Item from "../master/itemModel.js";
import JenisLokasi from "../master/jenisLokasiModel.js";

const { DataTypes } = Sequelize;

/*
 * Satu baris = satu item dalam satu transaksi.
 * Transaksi dengan beberapa item disimpan sebagai beberapa baris yang
 * berbagi tanggal, supplier/PIC, dan jenis lokasi yang sama.
 */
const TransaksiItem = db.define('prod_transaksi_item',{
    id_transaksi_item:{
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
    sumber_transaksi:{
        type: DataTypes.STRING(150),
        allowNull: false
    },
    id_jenis_lokasi:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    id_item:{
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

// Relasi. Alias "item" dan "jenis_lokasi" dipakai controller.
Item.hasMany(TransaksiItem, { foreignKey: "id_item", as: "transaksi", onDelete: "RESTRICT", onUpdate: "CASCADE" });
TransaksiItem.belongsTo(Item, { foreignKey: "id_item", as: "item" });

JenisLokasi.hasMany(TransaksiItem, { foreignKey: "id_jenis_lokasi", as: "transaksi_item", onDelete: "RESTRICT", onUpdate: "CASCADE" });
TransaksiItem.belongsTo(JenisLokasi, { foreignKey: "id_jenis_lokasi", as: "jenis_lokasi" });

(async () => {
    await db.sync();
})();

export default TransaksiItem;