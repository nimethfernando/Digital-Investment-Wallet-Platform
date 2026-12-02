"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.config = {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:5000/api/v1',
    adminApiPath: process.env.ADMIN_API_PATH || '/ops-console',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    jwtSecret: process.env.JWT_SECRET || 'ditya-group-jwt-secret-key-at-least-32-chars-random-production',
    adminJwtSecret: process.env.ADMIN_JWT_SECRET || 'ditya-group-jwt-secret-key-at-least-32-chars-random-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    email: {
        user: (process.env.EMAIL_USER || 'gnbmailsender@gmail.com').trim(),
        pass: (process.env.EMAIL_PASS || '').trim(),
        host: (process.env.EMAIL_HOST || 'smtp.gmail.com').trim(),
        port: Number(process.env.EMAIL_PORT) || 587,
        from: process.env.EMAIL_FROM || 'Avora Bank <gnbmailsender@gmail.com>',
        adminNotify: (process.env.ADMIN_NOTIFICATION_EMAIL || 'avorabank@gmail.com').trim(),
        resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
        resendFrom: (process.env.RESEND_FROM || '').trim(),
        brevoApiKey: (process.env.BREVO_API_KEY || '').trim(),
        sendgridApiKey: (process.env.SENDGRID_API_KEY || '').trim(),
        webhookUrl: (process.env.EMAIL_WEBHOOK_URL || '').trim(),
        webhookSecret: (process.env.EMAIL_WEBHOOK_SECRET || '').trim(),
        mailRelayUrl: (process.env.EMAIL_RELAY_URL ||
            `${(process.env.CLIENT_URL || 'https://www.avorabank.com').replace(/\/+$/, '')}/mail-dispatch`).trim(),
        mailRelaySecret: (process.env.EMAIL_RELAY_SECRET || process.env.EMAIL_PASS || '').trim(),
    },
    uploadDir: process.env.UPLOAD_DIR || './uploads',
};
