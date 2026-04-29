import express from 'express';
import {
  createServiceController,
  getAllServicesController,
  getServiceByIdController,
  updateServiceController,
  deleteServiceController
} from '../controllers/serviceController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = express.Router();

// Service routes
router.post('/', requireAuth, requireRole('admin'), createServiceController);
router.get('/', getAllServicesController);
router.get('/:serviceId', getServiceByIdController);
router.put('/:serviceId', requireAuth, requireRole('admin'), updateServiceController);
router.delete('/:serviceId', requireAuth, requireRole('admin'), deleteServiceController);

export default router; 