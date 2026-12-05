import { Request, Response, NextFunction } from 'express';
import { investorManagementService } from '../services/investorManagement.service';

export class InvestorManagementController {
  // =========================================================================
  // ADMIN ENDPOINTS (/api/v1/admin/investor-management/...)
  // =========================================================================

  async getAdminOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const listingId = req.query.listingId ? String(req.query.listingId) : undefined;
      const investorUserId = req.query.investorUserId ? String(req.query.investorUserId) : undefined;
      const data = await investorManagementService.getAdminOverview({ listingId, investorUserId });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async createRecord(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.createInvestmentRecord(admin, req.body);
      res.status(201).json({
        success: true,
        message: 'Investment record created and linked to startup.',
        data: result.record,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to create investment record.' });
    }
  }

  async updateRecord(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.updateInvestmentRecord(admin, String(req.params.id), req.body);
      res.json({
        success: true,
        message: 'Investment record updated.',
        data: result.record,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to update investment record.' });
    }
  }

  async createProgressUpdate(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.upsertStartupProgress(admin, {
        ...req.body,
        listingId: String(req.params.listingId || req.body.listingId),
      });
      res.status(201).json({
        success: true,
        message: result.update.isPublished
          ? `Startup progress update published and notified ${result.notificationResult.notifiedCount} investor(s).`
          : 'Startup progress draft saved.',
        data: result.update,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to save progress update.' });
    }
  }

  async updateProgressUpdate(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.upsertStartupProgress(admin, {
        ...req.body,
        id: String(req.params.id),
      });
      res.json({
        success: true,
        message: result.update.isPublished
          ? `Progress update saved (${result.notificationResult.notifiedCount} investor(s) notified).`
          : 'Progress draft updated.',
        data: result.update,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to update progress update.' });
    }
  }

  async publishProgressUpdate(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.publishStartupProgress(admin, String(req.params.id));
      res.json({
        success: true,
        message: `Published progress update and notified ${result.notificationResult.notifiedCount} investor(s).`,
        data: result.update,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to publish progress update.' });
    }
  }

  async deleteProgressUpdate(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.deleteStartupProgress(admin, String(req.params.id));
      res.json({ success: true, data: result });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to delete progress update.' });
    }
  }

  async createFinancialReport(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.upsertFinancialReport(admin, {
        ...req.body,
        listingId: String(req.params.listingId || req.body.listingId),
      });
      res.status(201).json({
        success: true,
        message: result.report.isPublished
          ? `Financial report published (${result.notificationResult.notifiedCount} investor(s) notified).`
          : 'Financial report draft saved.',
        data: result.report,
        syncedCommitmentsCount: result.syncedCommitmentsCount,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to save financial report.' });
    }
  }

  async updateFinancialReport(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.upsertFinancialReport(admin, {
        ...req.body,
        id: String(req.params.id),
      });
      res.json({
        success: true,
        message: 'Financial report updated.',
        data: result.report,
        syncedCommitmentsCount: result.syncedCommitmentsCount,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to update financial report.' });
    }
  }

  async publishFinancialReport(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.publishFinancialReport(admin, String(req.params.id));
      res.json({
        success: true,
        message: `Published financial report and notified ${result.notificationResult.notifiedCount} investor(s).`,
        data: result.report,
        syncedCommitmentsCount: result.syncedCommitmentsCount,
        notificationResult: result.notificationResult,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to publish financial report.' });
    }
  }

  async deleteFinancialReport(req: Request, res: Response, next: NextFunction) {
    try {
      const admin = {
        id: req.user?.userId || req.user?.id || 'ADMIN',
        email: req.user?.email || 'admin@avorabank.com',
      };
      const result = await investorManagementService.deleteFinancialReport(admin, String(req.params.id));
      res.json({ success: true, data: result });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error?.message || 'Failed to delete financial report.' });
    }
  }

  async exportAdminCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const listingId = req.query.listingId ? String(req.query.listingId) : undefined;
      const investorUserId = req.query.investorUserId ? String(req.query.investorUserId) : undefined;
      const { filename, csv } = await investorManagementService.generateAdminPortfolioCsv({
        listingId,
        investorUserId,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // INVESTOR PORTAL ENDPOINTS (/api/v1/investments/investor-tracking/...)
  // Strictly scoped to req.user.userId!
  // =========================================================================

  async getMyInvestorTracking(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId || req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Authentication required.' });
        return;
      }
      const data = await investorManagementService.getInvestorTrackingDashboard(userId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async downloadMyStatementCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId || req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Authentication required.' });
        return;
      }
      const { filename, csv } = await investorManagementService.generateInvestorStatementCsv(userId);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (error) {
      next(error);
    }
  }
}

export const investorManagementController = new InvestorManagementController();
