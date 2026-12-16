import { Router, Request, Response, NextFunction } from 'express';
import fs from 'fs';
import { upload, getUploadPath, persistUploadedAsset } from '../services/storage.service';
import { authenticateToken, requireAdmin, requireRole } from '../middleware/auth';
import { Role } from '@prisma/client';
import { cmsService } from '../services/cms.service';

const router = Router();

router.post(
  '/branding',
  authenticateToken,
  requireAdmin,
  upload.single('logo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
      const assetType = req.body.type || 'logo_light';
      const url = getUploadPath('branding', req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      
      const keyMap: Record<string, string> = {
        logo_light: 'logo_light_url',
        logo_dark: 'logo_dark_url',
        favicon: 'favicon_url',
      };

      const settingKey = keyMap[assetType] || 'logo_light_url';
      await cmsService.updateSetting(settingKey, url, 'BRANDING');

      res.json({
        success: true,
        message: 'Branding asset uploaded and updated in platform settings',
        url,
        key: settingKey,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/brochure',
  authenticateToken,
  requireAdmin,
  upload.single('brochure'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No PDF brochure uploaded' });
      const url = getUploadPath('brochures', req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      await cmsService.updateSetting('brochure_pdf_url', url, 'BRANDING');
      await cmsService.updateSetting('brochure_enabled', 'true', 'BRANDING');

      res.json({
        success: true,
        message: 'Brochure PDF uploaded successfully and enabled',
        url,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/document',
  authenticateToken,
  upload.single('proof'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No document uploaded' });
      const folder = req.file.fieldname === 'proof' ? 'receipts' : 'documents';
      const url = getUploadPath(folder, req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      res.json({
        success: true,
        message: 'File uploaded successfully',
        url,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/upi-qr',
  authenticateToken,
  requireRole([Role.ADMIN]),
  upload.single('upi_qr'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No UPI QR code image uploaded' });
      const allowedQrMime = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
      if (!allowedQrMime.has((req.file.mimetype || '').toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: 'UPI QR Code must be a PNG, JPG/JPEG, or WEBP image.',
        });
      }
      const url = getUploadPath('upi-qr', req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      res.json({
        success: true,
        message: 'UPI QR Code image uploaded successfully',
        url,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/venture-asset',
  authenticateToken,
  requireRole([Role.ADMIN, Role.STAFF]),
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No asset file uploaded' });
      const url = getUploadPath('venture-assets', req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      res.json({
        success: true,
        message: 'Venture project asset uploaded successfully',
        url,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/partner-logo',
  authenticateToken,
  requireAdmin,
  upload.single('partner_logo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'No partner logo image uploaded' });
      }
      const mime = (req.file.mimetype || '').toLowerCase();
      const allowedImageMime = new Set([
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
        'image/svg+xml',
        'image/avif',
        'image/gif',
        'image/x-icon',
      ]);
      const isSvg = mime === 'image/svg+xml' || /\.svg$/i.test(req.file.originalname || '');
      if (mime && !allowedImageMime.has(mime) && !isSvg) {
        try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(400).json({
          success: false,
          message: 'Partner logo must be a PNG, JPG, WEBP, SVG, AVIF, or GIF image.',
        });
      }
      if (isSvg) {
        const svgContent = fs.readFileSync(req.file.path, 'utf8');
        if (/<script\b|javascript:|on[a-z]+\s*=/i.test(svgContent)) {
          try { fs.unlinkSync(req.file.path); } catch {}
          return res.status(400).json({
            success: false,
            message: 'Uploaded SVG contains unsafe script content and was rejected.',
          });
        }
      }
      const url = getUploadPath('partners', req.file.filename);
      await persistUploadedAsset({
        urlPath: url,
        filePath: req.file.path,
        mimeType: isSvg ? 'image/svg+xml' : req.file.mimetype || 'image/png',
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
      res.json({
        success: true,
        message: 'Partner logo uploaded successfully',
        url,
        originalName: req.file.originalname,
        mimeType: isSvg ? 'image/svg+xml' : req.file.mimetype,
        sizeBytes: req.file.size,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
