"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const cms_controller_1 = require("../controllers/cms.controller");
const qaContent_controller_1 = require("../controllers/qaContent.controller");
const auth_1 = require("../middleware/auth");
const featureControl_service_1 = require("../services/featureControl.service");
const router = (0, express_1.Router)();
// Minimal public & authenticated CMS/Ticket routes
router.get('/settings', auth_1.optionalAuthenticateToken, cms_controller_1.getSettings);
router.get('/feature-flags', auth_1.optionalAuthenticateToken, async (req, res) => {
    try {
        const isAdminOrStaff = req.user?.role === 'ADMIN' || req.user?.role === 'STAFF';
        const data = await featureControl_service_1.featureControlService.getAllFeatures({ publicSafe: !isAdminOrStaff });
        res.json({ success: true, data });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to load feature flags' });
    }
});
router.get('/variables', auth_1.authenticateToken, cms_controller_1.getPlatformVariables);
router.get('/sections/:page', auth_1.optionalAuthenticateToken, cms_controller_1.getPageSections);
router.get('/blogs', auth_1.optionalAuthenticateToken, cms_controller_1.getBlogPosts);
router.get('/blogs/cron-sync', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.syncAllTrackedBlogs);
router.get('/blogs/:slug', auth_1.optionalAuthenticateToken, cms_controller_1.getBlogPost);
router.get('/qa/topics', auth_1.optionalAuthenticateToken, (req, res, next) => qaContent_controller_1.qaContentController.getTopics(req, res, next));
router.post('/qa/ask', auth_1.optionalAuthenticateToken, (req, res, next) => qaContent_controller_1.qaContentController.askPublicQuestion(req, res, next));
router.get('/media/banner/:slug', cms_controller_1.getBlogBannerMedia);
router.get('/media/meme/:slug', cms_controller_1.getBlogMemeMedia);
router.post('/inquiry', auth_1.optionalAuthenticateToken, cms_controller_1.submitInquiry);
router.post('/newsletter', cms_controller_1.subscribeNewsletter);
router.get('/partners', auth_1.optionalAuthenticateToken, cms_controller_1.getPublicPartners);
router.get('/my-tickets', auth_1.authenticateToken, cms_controller_1.getMyInquiries);
// Admin-only CMS & Auto-Publisher routes
router.get('/admin/sections', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.getAllSections);
router.put('/admin/sections/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateSection);
router.post('/admin/settings', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateSetting);
router.get('/admin/inquiries', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.getInquiries);
router.put('/admin/inquiries/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateInquiryStatus);
router.get('/admin/blogs', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.getAdminBlogPosts);
router.post('/admin/blogs', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.createAdminBlogPost);
router.post('/admin/blogs/seed-defaults', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.seedDefaultBlogPostsAdmin);
router.post('/admin/blogs/sync-tokens', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.syncBlogTokensAdmin);
router.post('/admin/blogs/auto-publish', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.autoPublishBlog);
router.post('/admin/blogs/auto-publish-fresh', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.triggerAutonomousFreshPublish);
router.get('/admin/blogs/scheduled', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.listScheduledBlogJobs);
router.post('/admin/blogs/scheduled', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.createScheduledBlogJob);
router.delete('/admin/blogs/scheduled/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.cancelScheduledBlogJob);
router.post('/admin/blogs/scheduled/:id/run-now', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.runScheduledBlogJobNow);
router.post('/admin/blogs/:id/sync-news', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.syncBlogNewsAdmin);
router.put('/admin/blogs/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateAdminBlogPost);
router.patch('/admin/blogs/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateAdminBlogPost);
router.delete('/admin/blogs/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.deleteAdminBlogPost);
router.get('/admin/ai-config', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.getAiPublisherConfig);
router.post('/admin/ai-config', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.saveAiPublisherConfig);
router.post('/admin/qa/suggest-questions', auth_1.authenticateToken, auth_1.requireAdmin, (req, res, next) => qaContent_controller_1.qaContentController.adminSuggestQuestions(req, res, next));
router.post('/admin/qa/answer', auth_1.authenticateToken, auth_1.requireAdmin, (req, res, next) => qaContent_controller_1.qaContentController.adminAnswerQuestion(req, res, next));
router.post('/admin/qa/generate-blog', auth_1.authenticateToken, auth_1.requireAdmin, (req, res, next) => qaContent_controller_1.qaContentController.adminGenerateBlogFromQa(req, res, next));
router.get('/admin/partners', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.getAdminPartners);
router.put('/admin/partners/visibility', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updatePartnersVisibility);
router.patch('/admin/partners/visibility', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updatePartnersVisibility);
router.put('/admin/partners/reorder', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.reorderAdminPartners);
router.post('/admin/partners/bulk', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.createAdminPartnersBulk);
router.post('/admin/partners', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.createAdminPartner);
router.put('/admin/partners/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateAdminPartner);
router.patch('/admin/partners/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.updateAdminPartner);
router.delete('/admin/partners/:id', auth_1.authenticateToken, auth_1.requireAdmin, cms_controller_1.deleteAdminPartner);
exports.default = router;
