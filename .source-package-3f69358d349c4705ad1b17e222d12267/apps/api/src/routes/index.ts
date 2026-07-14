import { Router } from 'express';
import authRoutes from './auth.routes.js';
import ordersRoutes from './orders.routes.js';
import adminRoutes from './admin.routes.js';
import agentsRoutes from './agents.routes.js';

const router = Router();
router.use('/auth', authRoutes);
router.use('/orders', ordersRoutes);
router.use('/admin', adminRoutes);
router.use('/agents', agentsRoutes);
export default router;
