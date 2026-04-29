import express from 'express';
import { addCarController, getAllCarsController, getCarByIdController, getCarsByUserIdController, removeCarController } from '../controllers/carController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/add', requireAuth, addCarController);
router.get('/', requireAuth, requireRole('admin'), getAllCarsController);
router.get('/user/:userId', requireAuth, getCarsByUserIdController);
router.get('/:id', requireAuth, getCarByIdController);
router.delete('/:id', requireAuth, removeCarController);

export default router;
