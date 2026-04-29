import express from 'express';
import {
  createOrderController,
  getAllOrdersController,
  getOrdersByUserIdController,
  getOrderByIdController,
  updateOrderStatusController,
  updateAdminNotesController
} from '../controllers/orderController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = express.Router();

// Order routes
router.post('/create', requireAuth, createOrderController);
router.get('/', requireAuth, requireRole('admin'), getAllOrdersController);
router.get('/user/:userId', requireAuth, getOrdersByUserIdController);
router.get('/:orderId', requireAuth, getOrderByIdController);
router.patch('/:orderId/status', requireAuth, requireRole('admin'), updateOrderStatusController);
router.patch('/:orderId/notes', requireAuth, requireRole('admin'), updateAdminNotesController);

export default router; 