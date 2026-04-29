import mongoose from "mongoose";

const OtpSchema = new mongoose.Schema({
    otp: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
    },
    isUsed: {
        type: Boolean,
        default: false
    },
    purpose: {
        type: String,
        enum: ["signup_verification", "login_mfa", "admin_login_mfa"],
        default: "signup_verification"
    },
    expiresAt: {
        type: Date,
        required: true
    },

    createAt: {
        type: Date,
        default: Date.now()
    }
})

const OtpModel = mongoose.model("otp", OtpSchema)
export default OtpModel