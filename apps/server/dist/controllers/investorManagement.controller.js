"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.investorManagementController = exports.InvestorManagementController = void 0;
const investorManagement_service_1 = require("../services/investorManagement.service");
class InvestorManagementController {
    // =========================================================================
    // ADMIN ENDPOINTS (/api/v1/admin/investor-management/...)
    // =========================================================================
    async getAdminOverview(req, res, next) {
        try {
            const listingId = req.query.listingId ? String(req.query.listingId) : undefined;
            const investorUserId = req.query.investorUserId ? String(req.query.investorUserId) : undefined;
            const data = await investorManagement_service_1.investorManagementService.getAdminOverview({ listingId, investorUserId });
            res.json({ success: true, data });
        }
        catch (error) {
            next(error);
        }
    }
    async createRecord(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.createInvestmentRecord(admin, req.body);
            res.status(201).json({
                success: true,
                message: 'Investment record created and linked to startup.',
                data: result.record,
                notificationResult: result.notificationResult,
            });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to create investment record.' });
        }
    }
    async updateRecord(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.updateInvestmentRecord(admin, String(req.params.id), req.body);
            res.json({
                success: true,
                message: 'Investment record updated.',
                data: result.record,
                notificationResult: result.notificationResult,
            });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to update investment record.' });
        }
    }
    async createProgressUpdate(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.upsertStartupProgress(admin, {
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
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to save progress update.' });
        }
    }
    async updateProgressUpdate(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.upsertStartupProgress(admin, {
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
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to update progress update.' });
        }
    }
    async publishProgressUpdate(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.publishStartupProgress(admin, String(req.params.id));
            res.json({
                success: true,
                message: `Published progress update and notified ${result.notificationResult.notifiedCount} investor(s).`,
                data: result.update,
                notificationResult: result.notificationResult,
            });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to publish progress update.' });
        }
    }
    async deleteProgressUpdate(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.deleteStartupProgress(admin, String(req.params.id));
            res.json({ success: true, data: result });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to delete progress update.' });
        }
    }
    async createFinancialReport(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.upsertFinancialReport(admin, {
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
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to save financial report.' });
        }
    }
    async updateFinancialReport(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.upsertFinancialReport(admin, {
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
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to update financial report.' });
        }
    }
    async publishFinancialReport(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.publishFinancialReport(admin, String(req.params.id));
            res.json({
                success: true,
                message: `Published financial report and notified ${result.notificationResult.notifiedCount} investor(s).`,
                data: result.report,
                syncedCommitmentsCount: result.syncedCommitmentsCount,
                notificationResult: result.notificationResult,
            });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to publish financial report.' });
        }
    }
    async deleteFinancialReport(req, res, next) {
        try {
            const admin = {
                id: req.user?.userId || req.user?.id || 'ADMIN',
                email: req.user?.email || 'admin@avorabank.com',
            };
            const result = await investorManagement_service_1.investorManagementService.deleteFinancialReport(admin, String(req.params.id));
            res.json({ success: true, data: result });
        }
        catch (error) {
            res.status(400).json({ success: false, message: error?.message || 'Failed to delete financial report.' });
        }
    }
    async exportAdminCsv(req, res, next) {
        try {
            const listingId = req.query.listingId ? String(req.query.listingId) : undefined;
            const investorUserId = req.query.investorUserId ? String(req.query.investorUserId) : undefined;
            const { filename, csv } = await investorManagement_service_1.investorManagementService.generateAdminPortfolioCsv({
                listingId,
                investorUserId,
            });
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.send(csv);
        }
        catch (error) {
            next(error);
        }
    }
    // =========================================================================
    // INVESTOR PORTAL ENDPOINTS (/api/v1/investments/investor-tracking/...)
    // Strictly scoped to req.user.userId!
    // =========================================================================
    async getMyInvestorTracking(req, res, next) {
        try {
            const userId = req.user?.userId || req.user?.id;
            if (!userId) {
                res.status(401).json({ success: false, message: 'Authentication required.' });
                return;
            }
            const data = await investorManagement_service_1.investorManagementService.getInvestorTrackingDashboard(userId);
            res.json({ success: true, data });
        }
        catch (error) {
            next(error);
        }
    }
    async downloadMyStatementCsv(req, res, next) {
        try {
            const userId = req.user?.userId || req.user?.id;
            if (!userId) {
                res.status(401).json({ success: false, message: 'Authentication required.' });
                return;
            }
            const { filename, csv } = await investorManagement_service_1.investorManagementService.generateInvestorStatementCsv(userId);
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.send(csv);
        }
        catch (error) {
            next(error);
        }
    }
}
exports.InvestorManagementController = InvestorManagementController;
exports.investorManagementController = new InvestorManagementController();
