import 'express-async-errors';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config.js';
import { errorHandler, notFound } from './lib/errors.js';
import apiRoutes from './routes/index.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: config.webOrigin, credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('tiny'));
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'routeflow-api', at: new Date().toISOString() }));
app.use('/api/v1', apiRoutes);
app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => console.log(`RouteFlow API listening on :${config.port}`));
