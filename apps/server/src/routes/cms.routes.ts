import { Router } from 'express';
import {
  getSettings,
  getPlatformVariables,
  updateSetting,
  getPageSections,
  getAllSections,
  updateSection,
  submitInquiry,
  subscribeNewsletter,
  getMyInquiries,
  getInquiries,
  updateInquiryStatus,
  getBlogPosts,
  getBlogPost,
  getBlogBannerMedia,
  getBlogMemeMedia,
  autoPublishBlog,
  triggerAutonomousFreshPublish,
  syncBlogNewsAdmin,
  syncAllTrackedBlogs,
  getAdminBlogPosts,
  createAdminBlogPost,
  updateAdminBlogPost,
  deleteAdminBlogPost,
  seedDefaultBlogPostsAdmin,
  syncBlogTokensAdmin,
  getAiPublisherConfig,
  saveAiPublisherConfig,
  listScheduledBlogJobs,
  createScheduledBlogJob,
  cancelScheduledBlogJob,
  runScheduledBlogJobNow,
  getPublicPartners,
  getAdminPartners,
  updatePartnersVisibility,
  createAdminPartner,
  createAdminPartnersBulk,
  updateAdminPartner,
  reorderAdminPartners,
  deleteAdminPartner,
} from '../controllers/cms.controller';
import { qaContentController } from '../controllers/qaContent.controller';
import { authenticateToken, optionalAuthenticateToken, requireAdmin } from '../middleware/auth';
import { featureControlService } from '../services/featureControl.service';

const router = Router();

// Minimal public & authenticated CMS/Ticket routes
router.get('/settings', optionalAuthenticateToken, getSettings);
router.get('/feature-flags', optionalAuthenticateToken, async (req, res) => {
  try {
    const isAdminOrStaff = req.user?.role === 'ADMIN' || req.user?.role === 'STAFF';
    const data = await featureControlService.getAllFeatures({ publicSafe: !isAdminOrStaff });
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load feature flags' });
  }
});
router.get('/variables', authenticateToken, getPlatformVariables);
router.get('/sections/:page', optionalAuthenticateToken, getPageSections);
router.get('/blogs', optionalAuthenticateToken, getBlogPosts);
router.get('/blogs/cron-sync', authenticateToken, requireAdmin, syncAllTrackedBlogs);
router.get('/blogs/:slug', optionalAuthenticateToken, getBlogPost);
router.get('/qa/topics', optionalAuthenticateToken, (req, res, next) => qaContentController.getTopics(req, res, next));
router.post('/qa/ask', optionalAuthenticateToken, (req, res, next) => qaContentController.askPublicQuestion(req, res, next));
router.get('/media/banner/:slug', getBlogBannerMedia);
router.get('/media/meme/:slug', getBlogMemeMedia);
router.post('/inquiry', optionalAuthenticateToken, submitInquiry);
router.post('/newsletter', subscribeNewsletter);
router.get('/partners', optionalAuthenticateToken, getPublicPartners);
router.get('/my-tickets', authenticateToken, getMyInquiries);

// Admin-only CMS & Auto-Publisher routes
router.get('/admin/sections', authenticateToken, requireAdmin, getAllSections);
router.put('/admin/sections/:id', authenticateToken, requireAdmin, updateSection);
router.post('/admin/settings', authenticateToken, requireAdmin, updateSetting);
router.get('/admin/inquiries', authenticateToken, requireAdmin, getInquiries);
router.put('/admin/inquiries/:id', authenticateToken, requireAdmin, updateInquiryStatus);
router.get('/admin/blogs', authenticateToken, requireAdmin, getAdminBlogPosts);
router.post('/admin/blogs', authenticateToken, requireAdmin, createAdminBlogPost);
router.post('/admin/blogs/seed-defaults', authenticateToken, requireAdmin, seedDefaultBlogPostsAdmin);
router.post('/admin/blogs/sync-tokens', authenticateToken, requireAdmin, syncBlogTokensAdmin);
router.post('/admin/blogs/auto-publish', authenticateToken, requireAdmin, autoPublishBlog);
router.post('/admin/blogs/auto-publish-fresh', authenticateToken, requireAdmin, triggerAutonomousFreshPublish);
router.get('/admin/blogs/scheduled', authenticateToken, requireAdmin, listScheduledBlogJobs);
router.post('/admin/blogs/scheduled', authenticateToken, requireAdmin, createScheduledBlogJob);
router.delete('/admin/blogs/scheduled/:id', authenticateToken, requireAdmin, cancelScheduledBlogJob);
router.post('/admin/blogs/scheduled/:id/run-now', authenticateToken, requireAdmin, runScheduledBlogJobNow);
router.post('/admin/blogs/:id/sync-news', authenticateToken, requireAdmin, syncBlogNewsAdmin);
router.put('/admin/blogs/:id', authenticateToken, requireAdmin, updateAdminBlogPost);
router.patch('/admin/blogs/:id', authenticateToken, requireAdmin, updateAdminBlogPost);
router.delete('/admin/blogs/:id', authenticateToken, requireAdmin, deleteAdminBlogPost);
router.get('/admin/ai-config', authenticateToken, requireAdmin, getAiPublisherConfig);
router.post('/admin/ai-config', authenticateToken, requireAdmin, saveAiPublisherConfig);
router.post('/admin/qa/suggest-questions', authenticateToken, requireAdmin, (req, res, next) =>
  qaContentController.adminSuggestQuestions(req, res, next)
);
router.post('/admin/qa/answer', authenticateToken, requireAdmin, (req, res, next) =>
  qaContentController.adminAnswerQuestion(req, res, next)
);
router.post('/admin/qa/generate-blog', authenticateToken, requireAdmin, (req, res, next) =>
  qaContentController.adminGenerateBlogFromQa(req, res, next)
);
router.get('/admin/partners', authenticateToken, requireAdmin, getAdminPartners);
router.put('/admin/partners/visibility', authenticateToken, requireAdmin, updatePartnersVisibility);
router.patch('/admin/partners/visibility', authenticateToken, requireAdmin, updatePartnersVisibility);
router.put('/admin/partners/reorder', authenticateToken, requireAdmin, reorderAdminPartners);
router.post('/admin/partners/bulk', authenticateToken, requireAdmin, createAdminPartnersBulk);
router.post('/admin/partners', authenticateToken, requireAdmin, createAdminPartner);
router.put('/admin/partners/:id', authenticateToken, requireAdmin, updateAdminPartner);
router.patch('/admin/partners/:id', authenticateToken, requireAdmin, updateAdminPartner);
router.delete('/admin/partners/:id', authenticateToken, requireAdmin, deleteAdminPartner);

export default router;
