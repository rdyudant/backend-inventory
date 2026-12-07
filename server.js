import 'dotenv/config';
import app from './src/app.js';
import db from './src/config/Database.js';

const PORT = process.env.PORT || 6969;

const startServer = async () => {
  try {
    await db.authenticate();
    await db.sync();
    app.listen(PORT, () => {
      console.log(`Backend Inventory running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Gagal menghubungkan database:', err);
    process.exitCode = 1;
  }
};

startServer();
