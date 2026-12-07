import express from 'express';
import 'dotenv/config';
import cors from 'cors';
import morgan from 'morgan';
import inventoryRoute from './routes/routes.js';

const app = express();

app.use(morgan('dev'));
app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

app.use('/inventory/api', inventoryRoute);

export default app;
