import User from '../models/userModel.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { EmailVerificationHtml } from '../templates/template.js';
import OtpModel from '../models/OTPModel.js';
import dotenv from 'dotenv';
import { z } from 'zod';
import { auditLog } from '../utils/auditLogger.js';
import { createCaptchaChallenge, verifyCaptchaChallenge } from '../utils/captchaStore.js';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || "test";
const ACCESS_TOKEN_EXPIRES_IN = "15m";
const REFRESH_TOKEN_EXPIRES_IN_MS = 7 * 24 * 60 * 60 * 1000;
const MFA_TOKEN_EXPIRES_IN = "10m";
const MFA_OTP_TTL_MS = 10 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const FAILED_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_LOCK_MS = 15 * 60 * 1000;

const signupSchema = z.object({
    name: z.string().min(1, { message: "Name is required" }),
    email: z.string().email({ message: "Invalid email format" }),
    password: z.string().min(8, { message: "Password must be at least 8 characters" }),
    phone: z.string().min(1, { message: "Phone number is required" }),
    captchaId: z.string().min(1, { message: "Captcha challenge is required" }),
    captchaAnswer: z.string().min(1, { message: "Captcha answer is required" }),
});

const loginSchema = z.object({
    email: z.string().email({ message: "Invalid email format" }),
    password: z.string().min(1, { message: "Password is required" }),
    captchaId: z.string().min(1, { message: "Captcha challenge is required" }),
    captchaAnswer: z.string().min(1, { message: "Captcha answer is required" }),
});

const otpSchema = z.object({
    email: z.string().email({ message: "Invalid email format" }),
    otp: z.string().length(6, { message: "OTP must be 6 digits" }),
});

const loginOtpSchema = z.object({
    otp: z.string().length(6, { message: "OTP must be 6 digits" }),
    mfaToken: z.string().min(1, { message: "MFA token is required" }),
});

// Function to hash password using crypto
const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return { hash, salt };
};

// Function to verify password
const verifyPassword = (password, hash, salt) => {
    const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === verifyHash;
};

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const createAccessToken = (user) =>
    jwt.sign(
        { _id: user._id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
    );

const createRefreshToken = () => crypto.randomBytes(48).toString("hex");
const isProduction = process.env.NODE_ENV === "production";

const sendOtpEmail = async (toEmail, otp, subject) => {
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: toEmail,
        subject,
        html: EmailVerificationHtml(otp),
    });
};

const createMfaToken = (user) =>
    jwt.sign(
        { _id: user._id, email: user.email, role: user.role, purpose: "mfa_login" },
        JWT_SECRET,
        { expiresIn: MFA_TOKEN_EXPIRES_IN }
    );

const getClientIp = (request) =>
    request.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    request.socket?.remoteAddress ||
    "unknown";

const recordFailedAttempt = async (user, email) => {
    const now = new Date();
    const lastFailedAt = user.lastFailedLoginAt ? new Date(user.lastFailedLoginAt) : null;
    const withinWindow = lastFailedAt && now - lastFailedAt < FAILED_ATTEMPT_WINDOW_MS;
    const failedCount = withinWindow ? (user.failedLoginAttempts || 0) + 1 : 1;

    user.failedLoginAttempts = failedCount;
    user.lastFailedLoginAt = now;

    if (failedCount >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + ACCOUNT_LOCK_MS);
        user.refreshTokenHash = null;
        user.refreshTokenExpiresAt = null;
        auditLog("suspicious_activity", {
            email,
            userId: user._id.toString(),
            reason: "too_many_failed_logins",
        });
    }

    await user.save();
};

const resetFailedAttempts = async (user) => {
    user.failedLoginAttempts = 0;
    user.lastFailedLoginAt = null;
    user.lockUntil = null;
    await user.save();
};

// Signup Controller
export const signupController = async (request, response) => {
    try {
        const parsedBody = signupSchema.safeParse(request.body);

        if (!parsedBody.success) {
            return response.status(400).json({
                message: "Validation error",
                status: false,
                errors: parsedBody.error.errors,
            });
        }

        const { name, email, password, phone, captchaId, captchaAnswer } = parsedBody.data;
        const isCaptchaValid = verifyCaptchaChallenge(captchaId, captchaAnswer);
        if (!isCaptchaValid) {
            return response.status(400).json({
                message: "Captcha verification failed",
                status: false,
            });
        }

        auditLog("signup_attempt", { email });
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return response.status(400).json({
                message: "Email address already in use!",
                status: false
            });
        }

        // Hash the password using crypto
        const { hash, salt } = hashPassword(password);
        
        // Create user with hashed password and salt
        const user = await User.create({
            name, 
            email, 
            password: hash, 
            salt: salt,
            phone 
        });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        await sendOtpEmail(email, otp, "Email Verification");

        await OtpModel.create({
            otp,
            email,
            purpose: "signup_verification",
            expiresAt: new Date(Date.now() + MFA_OTP_TTL_MS),
        });

        auditLog("signup_success", { userId: user._id.toString(), email: user.email });

        response.status(201).json({
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
            },
            message: "Successfully signed up! OTP sent to email.",
            status: true
        });
    } catch (error) {
        console.error("Signup error:", error);
        response.status(500).json({
            message: "Failed to sign up user",
            status: false,
            data: [],
        });
    }
};

// Login Controller
export const loginController = async (request, response) => {
    try {
        const parsedBody = loginSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return response.status(400).json({
                message: "Validation error",
                status: false,
                errors: parsedBody.error.errors,
            });
        }

        const { email, password, captchaId, captchaAnswer } = parsedBody.data;
        const isCaptchaValid = verifyCaptchaChallenge(captchaId, captchaAnswer);
        if (!isCaptchaValid) {
            return response.status(400).json({
                message: "Captcha verification failed",
                status: false,
            });
        }

        const user = await User.findOne({ email }).select('+password +salt +refreshTokenHash +refreshTokenExpiresAt +failedLoginAttempts +lastFailedLoginAt +lockUntil');

        if (!user) {
            auditLog("login_failed", { email, reason: "user_not_found" });
            return response.status(401).json({
                message: "Email or Password not valid!",
                status: false,
                data: [],
            });
        }

        if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
            return response.status(423).json({
                message: "Account temporarily locked due to suspicious activity. Try again later.",
                status: false,
            });
        }

        const isValidPassword = verifyPassword(password, user.password, user.salt);

        if (!isValidPassword) {
            auditLog("login_failed", { email, reason: "invalid_password" });
            await recordFailedAttempt(user, email);
            return response.status(401).json({
                message: "Email or Password not valid!",
                status: false,
                data: [],
            });
        }

        if (!user.isVerified) {
            return response.status(403).json({
                message: "Please verify your email before login.",
                status: false,
            });
        }

        await resetFailedAttempts(user);
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        await OtpModel.create({
            otp,
            email,
            purpose: "login_mfa",
            expiresAt: new Date(Date.now() + MFA_OTP_TTL_MS),
        });

        user.password = undefined;
        user.salt = undefined;
        user.refreshTokenHash = undefined;
        user.refreshTokenExpiresAt = undefined;
        const mfaToken = createMfaToken(user);
        auditLog("mfa_otp_sent", { userId: user._id.toString(), email: user.email });

        let emailDelivery = "sent";
        let devOtp = undefined;
        try {
            await sendOtpEmail(email, otp, "SecureRide Login OTP");
        } catch (emailError) {
            console.error("MFA email delivery failed:", emailError);
            emailDelivery = "failed";
            if (!isProduction) {
                devOtp = otp;
            } else {
                return response.status(500).json({
                    status: false,
                    message: "Failed to deliver MFA OTP email",
                });
            }
        }

        response.status(200).json({
            message: "MFA OTP sent to your email.",
            status: true,
            mfaRequired: true,
            mfaToken,
            emailDelivery,
            ...(devOtp ? { devOtp } : {}),
        });

    } catch (error) {
        console.error("Login error:", error);
        response.status(500).json({
            message: "Failed to login",
            status: false,
            data: [],
        });
    }
};

// OTP Verification Controller
export const otpVerificationController = async (request, response) => {
    try {
        const parsedBody = otpSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return response.status(400).json({
                message: "Validation error",
                status: false,
                errors: parsedBody.error.errors,
            });
        }

        const { email, otp } = parsedBody.data;
        const otpRes = await OtpModel.findOne({
            email,
            otp,
            isUsed: false,
            purpose: "signup_verification",
            expiresAt: { $gt: new Date() },
        });
        if (!otpRes) {
            return response.status(400).json({
                message: "Invalid OTP!",
                status: false
            });
        }

        await OtpModel.findOneAndUpdate({ _id: otpRes._id }, { isUsed: true });
        await User.findOneAndUpdate({ email }, { isVerified: true });
        response.status(200).json({
            message: "OTP verified!",
            status: true,
            data: []
        });
    } catch (error) {
        console.error("OTP verification error:", error);
        response.status(500).json({
            message: "Failed to verify OTP",
            status: false,
            data: [],
        });
    }
};

export const verifyLoginOtpController = async (request, response) => {
    try {
        const parsedBody = loginOtpSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return response.status(400).json({
                message: "Validation error",
                status: false,
                errors: parsedBody.error.errors,
            });
        }

        const { otp, mfaToken } = parsedBody.data;
        let decoded;
        try {
            decoded = jwt.verify(mfaToken, JWT_SECRET);
        } catch {
            return response.status(401).json({
                status: false,
                message: "Invalid or expired MFA token",
            });
        }

        if (decoded.purpose !== "mfa_login") {
            return response.status(401).json({
                status: false,
                message: "Invalid MFA token purpose",
            });
        }

        const user = await User.findById(decoded._id).select('+refreshTokenHash +refreshTokenExpiresAt');
        if (!user) {
            return response.status(404).json({
                status: false,
                message: "User not found",
            });
        }

        const otpRes = await OtpModel.findOne({
            email: user.email,
            otp,
            isUsed: false,
            purpose: "login_mfa",
            expiresAt: { $gt: new Date() },
        });

        if (!otpRes) {
            return response.status(400).json({
                status: false,
                message: "Invalid or expired OTP",
            });
        }

        await OtpModel.findByIdAndUpdate(otpRes._id, { isUsed: true });
        const accessToken = createAccessToken(user);
        const refreshToken = createRefreshToken();
        user.refreshTokenHash = hashToken(refreshToken);
        user.refreshTokenExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_IN_MS);
        user.lastLoginAt = new Date();
        user.lastLoginIp = getClientIp(request);
        await user.save();

        auditLog("mfa_verified", { userId: user._id.toString(), email: user.email });

        return response.status(200).json({
            status: true,
            message: "User login successful!",
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
            },
            token: accessToken,
            refreshToken,
        });
    } catch (error) {
        console.error("Verify login OTP error:", error);
        return response.status(500).json({
            status: false,
            message: "Failed to verify login OTP",
        });
    }
};

export const getCaptchaController = (request, response) => {
    const challenge = createCaptchaChallenge();
    return response.status(200).json({
        status: true,
        data: challenge,
    });
};

export const refreshTokenController = async (request, response) => {
    try {
        const { refreshToken } = request.body;
        if (!refreshToken) {
            return response.status(400).json({
                status: false,
                message: "Refresh token is required",
            });
        }

        const refreshTokenHash = hashToken(refreshToken);
        const user = await User.findOne({
            refreshTokenHash,
            refreshTokenExpiresAt: { $gt: new Date() },
        }).select('+refreshTokenHash +refreshTokenExpiresAt');

        if (!user) {
            return response.status(401).json({
                status: false,
                message: "Invalid refresh token",
            });
        }

        const newAccessToken = createAccessToken(user);
        const newRefreshToken = createRefreshToken();
        user.refreshTokenHash = hashToken(newRefreshToken);
        user.refreshTokenExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_IN_MS);
        await user.save();
        auditLog("token_refreshed", { userId: user._id.toString(), email: user.email });

        return response.status(200).json({
            status: true,
            token: newAccessToken,
            refreshToken: newRefreshToken,
        });
    } catch (error) {
        console.error("Refresh token error:", error);
        return response.status(500).json({
            status: false,
            message: "Failed to refresh token",
        });
    }
};

export const logoutController = async (request, response) => {
    try {
        const { _id } = request.user;
        await User.findByIdAndUpdate(_id, {
            refreshTokenHash: null,
            refreshTokenExpiresAt: null,
        });
        auditLog("logout", { userId: _id });
        return response.status(200).json({
            status: true,
            message: "Logged out successfully",
        });
    } catch (error) {
        console.error("Logout error:", error);
        return response.status(500).json({
            status: false,
            message: "Failed to logout",
        });
    }
};
