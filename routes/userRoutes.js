import express from 'express';
import {
  signupController,
  loginController,
  otpVerificationController,
  verifyLoginOtpController,
  refreshTokenController,
  logoutController,
  getCaptchaController
} from '../controllers/userController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/signup', signupController);
router.post('/login', loginController);
router.post('/verify-otp', otpVerificationController);
router.post('/verify-login-otp', verifyLoginOtpController);
router.post('/refresh-token', refreshTokenController);
router.post('/logout', requireAuth, logoutController);
router.get('/captcha', getCaptchaController);

export default router;
