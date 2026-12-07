import { Sequelize } from "sequelize";
import db from "../../config/Database.js";
import InvItem from "./invItemModel.js";

const { DataTypes } = Sequelize;

/*
 * Catatan kejadian manual pada stok (tidak pernah diubah atau dihapus):
 *   penyesuaian    : hasil opname, stok baik naik atau turun mengikuti hitungan fisik
 *   tandai_rusak   : sebagian stok baik dipindah menjadi rusak (saldo tetap)
 *   pulihkan_rusak : sebagian barang rusak dikembalikan menjadi baik (saldo tetap)
 *   buang_rusak    : barang rusak dibuang dari stok (saldo dan rusak sama-sama berkurang)
 *
 * Kolom *_sebelum / *_sesudah menyimpan kondisi stok sebelum dan sesudah kejadian,
 * sehingga setiap perubahan bisa ditelusuri tanpa menghitung ulang.
 * Koreksi kesalahan dilakukan dengan kejadian baru, bukan dengan mengubah catatan lama.
 */
const InvItemLog = db.define('prod_inventory_item_log',{
    id_log:{
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    id_inventory_item:{
        type: DataTypes.INTEGER,
        allowNull: false
    },
    jenis_log:{
        type: DataTypes.ENUM('penyesuaian', 'tandai_rusak', 'pulihkan_rusak', 'buang_rusak'),
        allowNull: false
    },
    jumlah:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    saldo_sebelum:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    saldo_sesudah:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    rusak_sebelum:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    rusak_sesudah:{
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false
    },
    alasan:{
        type: DataTypes.STRING(255),
        allowNull: true
    },
    pic:{
        type: DataTypes.STRING(100),
        allowNull: false
    }
},{
    freezeTableName:true,
    updatedAt: false   // catatan tidak pernah diubah, jadi hanya ada createdAt
});

InvItem.hasMany(InvItemLog, { foreignKey: "id_inventory_item", as: "log", onDelete: "RESTRICT", onUpdate: "CASCADE" });
InvItemLog.belongsTo(InvItem, { foreignKey: "id_inventory_item", as: "inventory_item" });

(async () => {
    await db.sync();
})();

export default InvItemLog;