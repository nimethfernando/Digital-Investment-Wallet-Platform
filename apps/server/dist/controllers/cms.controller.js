"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAdminPartner = exports.reorderAdminPartners = exports.updateAdminPartner = exports.createAdminPartnersBulk = exports.createAdminPartner = exports.updatePartnersVisibility = exports.getAdminPartners = exports.getPublicPartners = exports.runScheduledBlogJobNow = exports.cancelScheduledBlogJob = exports.createScheduledBlogJob = exports.listScheduledBlogJobs = exports.saveAiPublisherConfig = exports.getAiPublisherConfig = exports.syncBlogTokensAdmin = exports.seedDefaultBlogPostsAdmin = exports.deleteAdminBlogPost = exports.updateAdminBlogPost = exports.createAdminBlogPost = exports.getAdminBlogPosts = exports.triggerAutonomousFreshPublish = exports.syncAllTrackedBlogs = exports.syncBlogNewsAdmin = exports.autoPublishBlog = exports.getBlogMemeMedia = exports.getBlogBannerMedia = exports.getBlogPost = exports.getBlogPosts = exports.updateInquiryStatus = exports.getMyInquiries = exports.getInquiries = exports.submitInquiry = exports.updateSection = exports.getAllSections = exports.getPageSections = exports.updateSetting = exports.getPlatformVariables = exports.getSettings = exports.subscribeNewsletter = void 0;
const zod_1 = require("zod");
const cms_service_1 = require("../services/cms.service");
const partners_service_1 = require("../services/partners.service");
const autoContent_service_1 = require("../services/autoContent.service");
const prisma_1 = require("../lib/prisma");
const client_1 = require("@prisma/client");
const inquirySchema = zod_1.z.object({
    type: zod_1.z.nativeEnum(client_1.InquiryType),
    name: zod_1.z.string().min(2, 'Name is required'),
    email: zod_1.z.string().email('Valid email is required'),
    phone: zod_1.z
        .string()
        .trim()
        .optional()
        .refine((val) => {
        if (!val)
            return true;
        if (!/^\+?[0-9\s\-()]+$/.test(val))
            return false;
        const digits = val.replace(/\D/g, '');
        return digits.length >= 7 && digits.length <= 15;
    }, { message: 'Phone number must contain 7 to 15 digits (no letters allowed).' }),
    subject: zod_1.z.string().min(3, 'Subject is required'),
    message: zod_1.z.string().min(10, 'Message must be at least 10 characters'),
});
const newsletterSchema = zod_1.z.object({
    email: zod_1.z.string().email('Please enter a valid email address'),
});
const subscribeNewsletter = async (req, res, next) => {
    try {
        const { email } = newsletterSchema.parse(req.body);
        const result = await cms_service_1.cmsService.subscribeNewsletter(email);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
};
exports.subscribeNewsletter = subscribeNewsletter;
const getSettings = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        if (!req.user) {
            const guestSettings = await cms_service_1.cmsService.getGuestPublicSettings();
            return res.json({ success: true, settings: guestSettings, variables: {} });
        }
        const [settings, variables] = await Promise.all([
            cms_service_1.cmsService.getPublicSettings(),
            cms_service_1.cmsService.getPlatformTemplateVars(),
        ]);
        res.json({ success: true, settings, variables });
    }
    catch (err) {
        next(err);
    }
};
exports.getSettings = getSettings;
const getPlatformVariables = async (req, res, next) => {
    try {
        const [variables, settings] = await Promise.all([
            cms_service_1.cmsService.getPlatformTemplateVars(),
            cms_service_1.cmsService.getPublicSettings(),
        ]);
        res.json({
            success: true,
            variables,
            catalog: cms_service_1.cmsService.getBlogTemplateTokensCatalog(),
            settings,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.getPlatformVariables = getPlatformVariables;
const updateSetting = async (req, res, next) => {
    try {
        const { key, value, group } = req.body;
        if (!key || value === undefined) {
            return res.status(400).json({ success: false, message: 'Key and value are required' });
        }
        const updated = await cms_service_1.cmsService.updateSetting(key, String(value), group);
        res.json({ success: true, updated });
    }
    catch (err) {
        next(err);
    }
};
exports.updateSetting = updateSetting;
const getPageSections = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const page = String(req.params.page || '').toUpperCase();
        const guestAllowedPages = new Set(['ABOUT', 'CONTACT']);
        if (!req.user && !guestAllowedPages.has(page)) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required to access internal page sections.',
            });
        }
        const sections = await cms_service_1.cmsService.getPageSections(page);
        res.json({ success: true, sections });
    }
    catch (err) {
        next(err);
    }
};
exports.getPageSections = getPageSections;
const getAllSections = async (req, res, next) => {
    try {
        const sections = await cms_service_1.cmsService.getAllSections();
        res.json({ success: true, sections });
    }
    catch (err) {
        next(err);
    }
};
exports.getAllSections = getAllSections;
const updateSection = async (req, res, next) => {
    try {
        const id = req.params.id;
        const { title, subtitle, content, metadata, isActive } = req.body;
        const updated = await cms_service_1.cmsService.updateSection(id, { title, subtitle, content, metadata, isActive });
        res.json({ success: true, updated });
    }
    catch (err) {
        next(err);
    }
};
exports.updateSection = updateSection;
const submitInquiry = async (req, res, next) => {
    try {
        const data = inquirySchema.parse(req.body);
        const userId = req.user?.userId;
        const inquiry = await cms_service_1.cmsService.submitInquiry({ ...data, userId });
        res.status(201).json({ success: true, message: 'Inquiry submitted successfully', inquiryId: inquiry.id });
    }
    catch (err) {
        next(err);
    }
};
exports.submitInquiry = submitInquiry;
const getInquiries = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 20;
        const result = await cms_service_1.cmsService.getInquiries(page, limit);
        res.json({ success: true, ...result });
    }
    catch (err) {
        next(err);
    }
};
exports.getInquiries = getInquiries;
const getMyInquiries = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        const tickets = await cms_service_1.cmsService.getUserInquiries(userId);
        res.json({ success: true, tickets });
    }
    catch (err) {
        next(err);
    }
};
exports.getMyInquiries = getMyInquiries;
const updateInquiryStatus = async (req, res, next) => {
    try {
        const id = req.params.id;
        const { status, adminNotes } = req.body;
        const updated = await cms_service_1.cmsService.updateInquiryStatus(id, status, adminNotes);
        res.json({ success: true, updated });
    }
    catch (err) {
        next(err);
    }
};
exports.updateInquiryStatus = updateInquiryStatus;
const getBlogPosts = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        // Trigger background freshness & autonomous publishing check without blocking page render
        autoContent_service_1.autoContentService.runScheduledFreshnessIfDue().catch(() => { });
        const blogs = await cms_service_1.cmsService.getBlogPosts();
        res.json({ success: true, blogs });
    }
    catch (err) {
        next(err);
    }
};
exports.getBlogPosts = getBlogPosts;
const getBlogPost = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        const slug = req.params.slug;
        const isAdminOrStaff = req.user?.role === 'ADMIN' || req.user?.role === 'STAFF';
        const includeDrafts = isAdminOrStaff && req.query.preview === 'true';
        const raw = isAdminOrStaff && req.query.raw === 'true';
        let blog = await cms_service_1.cmsService.getBlogPostBySlug(slug, includeDrafts, raw);
        if (!blog)
            return res.status(404).json({ success: false, message: 'Blog post not found' });
        // Stale auto-refresh if auto-tracked and last sync was > 15 mins ago (keeps continuous news & quotes fresh)
        const fifteenMinsAgo = Date.now() - 15 * 60 * 1000;
        if (blog.autoTrackNews &&
            blog.ticker &&
            (!blog.lastNewsSync || new Date(blog.lastNewsSync).getTime() < fifteenMinsAgo)) {
            try {
                const synced = await autoContent_service_1.autoContentService.syncPostNews(blog.id);
                if (synced?.post)
                    blog = synced.post;
            }
            catch {
                // serve existing cached content if external news fetch times out
            }
        }
        res.json({ success: true, blog });
    }
    catch (err) {
        next(err);
    }
};
exports.getBlogPost = getBlogPost;
const getBlogBannerMedia = async (req, res, _next) => {
    const rawSlug = String(req.params.slug || 'market-brief').replace(/\.svg$/i, '');
    try {
        const post = await prisma_1.prisma.blogPost
            .findUnique({
            where: { slug: rawSlug },
            select: { slug: true, title: true, bannerData: true },
        })
            .catch(() => null);
        const svg = autoContent_service_1.autoContentService.renderBannerSvg(rawSlug, post?.bannerData, post?.title);
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
        return res.status(200).send(svg);
    }
    catch (err) {
        console.warn('[CMS] Banner SVG fallback invoked for slug:', rawSlug, err);
        const fallbackSvg = autoContent_service_1.autoContentService.renderBannerSvg(rawSlug, null, 'Avora Institutional Market Briefing');
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(fallbackSvg);
    }
};
exports.getBlogBannerMedia = getBlogBannerMedia;
const getBlogMemeMedia = async (req, res, _next) => {
    const rawSlug = String(req.params.slug || 'market-brief').replace(/\.svg$/i, '');
    try {
        const post = await prisma_1.prisma.blogPost
            .findUnique({
            where: { slug: rawSlug },
            select: { ticker: true, memeData: true },
        })
            .catch(() => null);
        const svg = autoContent_service_1.autoContentService.renderMemeSvg(post?.memeData, post?.ticker || 'MARKET');
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
        return res.status(200).send(svg);
    }
    catch (err) {
        console.warn('[CMS] Meme SVG fallback invoked for slug:', rawSlug, err);
        const fallbackSvg = autoContent_service_1.autoContentService.renderMemeSvg(null, 'MARKET');
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(fallbackSvg);
    }
};
exports.getBlogMemeMedia = getBlogMemeMedia;
const autoPublishBlog = async (req, res, next) => {
    try {
        const { topic, customPrompt, includeMeme, autoTrackNews, categoryOverride } = req.body;
        const { topic: derivedTopic, brief: derivedPrompt } = (0, autoContent_service_1.extractEditorialTopicAndBrief)(typeof topic === 'string' ? topic : '', typeof customPrompt === 'string' ? customPrompt : '');
        if (!derivedTopic || derivedTopic.length < 2) {
            return res.status(400).json({ success: false, message: 'Please enter a valid blog topic, ticker, or AI prompt.' });
        }
        const result = await autoContent_service_1.autoContentService.publishAutomatedPost({
            topic: derivedTopic,
            customPrompt: derivedPrompt || undefined,
            includeMeme: includeMeme !== false,
            autoTrackNews: autoTrackNews !== false,
            categoryOverride: typeof categoryOverride === 'string' && categoryOverride.trim() ? categoryOverride.trim() : undefined,
        });
        res.status(201).json({
            success: true,
            message: `Published automated briefing for ${result.stats.companyName} (${result.stats.tickerResolved}) with ${result.stats.newsGathered} live news updates.`,
            ...result,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.autoPublishBlog = autoPublishBlog;
const syncBlogNewsAdmin = async (req, res, next) => {
    try {
        const id = req.params.id;
        const result = await autoContent_service_1.autoContentService.syncPostNews(id, true);
        if (!result) {
            return res.status(404).json({ success: false, message: 'Tracked blog post not found.' });
        }
        res.json({
            success: true,
            message: `Updated quantitative report & synced ${result.addedCount} new headline(s) for ${result.post.ticker || result.post.slug}.`,
            ...result,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.syncBlogNewsAdmin = syncBlogNewsAdmin;
const syncAllTrackedBlogs = async (req, res, next) => {
    try {
        const forceRegen = req.query.force === 'true';
        const summary = await autoContent_service_1.autoContentService.syncAllTrackedPosts(forceRegen);
        res.json({ success: true, ...summary });
    }
    catch (err) {
        next(err);
    }
};
exports.syncAllTrackedBlogs = syncAllTrackedBlogs;
const triggerAutonomousFreshPublish = async (req, res, next) => {
    try {
        const { customPrompt } = req.body || {};
        const result = await autoContent_service_1.autoContentService.runAutonomousFreshPublisher(true, typeof customPrompt === 'string' && customPrompt.trim() ? customPrompt.trim() : undefined);
        res.status(201).json({
            success: true,
            message: result.published
                ? `Published fresh AI announcement for ${result.stats?.companyName || result.topic} (${result.stats?.tickerResolved || result.topic}).`
                : 'Autonomous publisher skipped.',
            ...result,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.triggerAutonomousFreshPublish = triggerAutonomousFreshPublish;
const getAdminBlogPosts = async (req, res, next) => {
    try {
        const blogs = await cms_service_1.cmsService.getBlogPosts(true);
        res.json({ success: true, blogs });
    }
    catch (err) {
        next(err);
    }
};
exports.getAdminBlogPosts = getAdminBlogPosts;
const createAdminBlogPost = async (req, res, next) => {
    try {
        const blog = await cms_service_1.cmsService.createBlogPost(req.body || {});
        res.status(201).json({
            success: true,
            message: `Article "${blog.title}" created successfully.`,
            blog,
        });
    }
    catch (err) {
        if (err?.message && (err.message.includes('required') || err.message.includes('already used'))) {
            return res.status(400).json({ success: false, message: err.message });
        }
        next(err);
    }
};
exports.createAdminBlogPost = createAdminBlogPost;
const updateAdminBlogPost = async (req, res, next) => {
    try {
        const id = req.params.id;
        const updated = await cms_service_1.cmsService.updateBlogPost(id, req.body || {});
        res.json({
            success: true,
            message: `Article "${updated.title}" updated successfully.`,
            blog: updated,
        });
    }
    catch (err) {
        if (err?.message && (err.message.includes('not found') || err.message.includes('empty') || err.message.includes('already used'))) {
            return res.status(err.message.includes('not found') ? 404 : 400).json({ success: false, message: err.message });
        }
        next(err);
    }
};
exports.updateAdminBlogPost = updateAdminBlogPost;
const deleteAdminBlogPost = async (req, res, next) => {
    try {
        const id = req.params.id;
        await cms_service_1.cmsService.deleteBlogPost(id);
        res.json({ success: true, message: 'Article deleted.' });
    }
    catch (err) {
        next(err);
    }
};
exports.deleteAdminBlogPost = deleteAdminBlogPost;
const seedDefaultBlogPostsAdmin = async (req, res, next) => {
    try {
        const restoredCount = await cms_service_1.cmsService.ensureDefaultBlogPosts(true);
        const updatedTokensCount = await cms_service_1.cmsService.migrateSeededArticlesToDynamicTokens(true);
        const blogs = await cms_service_1.cmsService.getBlogPosts(true);
        res.json({
            success: true,
            restoredCount,
            updatedTokensCount,
            message: restoredCount > 0 || updatedTokensCount > 0
                ? `Restored ${restoredCount} default paper(s) & synced ${updatedTokensCount} paper(s) with live rate tokens.`
                : 'All default institutional research papers are present and synced.',
            blogs,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.seedDefaultBlogPostsAdmin = seedDefaultBlogPostsAdmin;
const syncBlogTokensAdmin = async (req, res, next) => {
    try {
        const updatedTokensCount = await cms_service_1.cmsService.migrateSeededArticlesToDynamicTokens(true);
        const blogs = await cms_service_1.cmsService.getBlogPosts(true);
        res.json({
            success: true,
            updatedTokensCount,
            message: updatedTokensCount > 0
                ? `Converted ${updatedTokensCount} article(s) to live dynamic rate tokens.`
                : 'All default articles are already using live dynamic rate tokens.',
            blogs,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.syncBlogTokensAdmin = syncBlogTokensAdmin;
const getAiPublisherConfig = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        const status = await autoContent_service_1.autoContentService.getPublicAiStatus();
        res.json({ success: true, status });
    }
    catch (err) {
        next(err);
    }
};
exports.getAiPublisherConfig = getAiPublisherConfig;
const saveAiPublisherConfig = async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        const { openaiApiKey, geminiApiKey, finnhubApiKey, alphaVantageApiKey, clearOpenaiKey, clearGeminiKey, clearFinnhubKey, clearAlphaVantageKey, autoPublishEnabled, autoPublishIntervalHours, autoPublishIntervalMinutes, autoPublishScheduleMode, autoPublishDailyTimes, autoPublishTimezoneOffsetMinutes, autoPublishContentType, autoPublishTopics, } = req.body;
        const status = await autoContent_service_1.autoContentService.saveAiConfig({
            openaiApiKey,
            geminiApiKey,
            finnhubApiKey,
            alphaVantageApiKey,
            clearOpenaiKey: Boolean(clearOpenaiKey),
            clearGeminiKey: Boolean(clearGeminiKey),
            clearFinnhubKey: Boolean(clearFinnhubKey),
            clearAlphaVantageKey: Boolean(clearAlphaVantageKey),
            autoPublishEnabled,
            autoPublishIntervalHours,
            autoPublishIntervalMinutes,
            autoPublishScheduleMode,
            autoPublishDailyTimes,
            autoPublishTimezoneOffsetMinutes,
            autoPublishContentType,
            autoPublishTopics,
        });
        res.json({ success: true, status, message: `Saved configuration & schedule. Active Engine: ${status.engineMode}` });
    }
    catch (err) {
        next(err);
    }
};
exports.saveAiPublisherConfig = saveAiPublisherConfig;
const listScheduledBlogJobs = async (_req, res, next) => {
    try {
        const jobs = await autoContent_service_1.autoContentService.listScheduledJobs();
        res.json({ success: true, jobs });
    }
    catch (err) {
        next(err);
    }
};
exports.listScheduledBlogJobs = listScheduledBlogJobs;
const createScheduledBlogJob = async (req, res, next) => {
    try {
        const { topic, contentType, customPrompt, category, scheduledFor } = req.body || {};
        const job = await autoContent_service_1.autoContentService.createScheduledJob({
            topic,
            contentType,
            customPrompt,
            category,
            scheduledFor,
            createdBy: req.user?.email || req.user?.userId,
        });
        res.status(201).json({ success: true, job, message: `Scheduled "${job.topic}" for ${new Date(job.scheduledFor).toLocaleString()}.` });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to schedule blog post.' });
    }
};
exports.createScheduledBlogJob = createScheduledBlogJob;
const cancelScheduledBlogJob = async (req, res, next) => {
    try {
        const result = await autoContent_service_1.autoContentService.cancelScheduledJob(String(req.params.id));
        res.json({ success: true, ...result });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to cancel scheduled post.' });
    }
};
exports.cancelScheduledBlogJob = cancelScheduledBlogJob;
const runScheduledBlogJobNow = async (req, res, next) => {
    try {
        const result = await autoContent_service_1.autoContentService.runScheduledJobById(String(req.params.id));
        res.json({ success: true, ...result, message: `Published scheduled post "${result.post?.title || ''}" immediately!` });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to run scheduled job.' });
    }
};
exports.runScheduledBlogJobNow = runScheduledBlogJobNow;
const getPublicPartners = async (_req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const data = await partners_service_1.partnersService.listPublicPartners();
        res.json({ success: true, ...data });
    }
    catch (err) {
        next(err);
    }
};
exports.getPublicPartners = getPublicPartners;
const getAdminPartners = async (_req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const data = await partners_service_1.partnersService.listAdminPartners();
        res.json({ success: true, ...data });
    }
    catch (err) {
        next(err);
    }
};
exports.getAdminPartners = getAdminPartners;
const updatePartnersVisibility = async (req, res, next) => {
    try {
        const raw = req.body?.enabled;
        const enabled = raw === true || raw === 'true' || raw === 1 || raw === '1';
        const saved = await partners_service_1.partnersService.setSectionVisible(enabled);
        res.json({
            success: true,
            enabled: saved,
            message: saved
                ? 'Partners section is now visible on the public website.'
                : 'Partners section is now hidden from the public website.',
        });
    }
    catch (err) {
        next(err);
    }
};
exports.updatePartnersVisibility = updatePartnersVisibility;
const createAdminPartner = async (req, res, next) => {
    try {
        const partner = await partners_service_1.partnersService.createPartner(req.body || {});
        res.status(201).json({
            success: true,
            partner,
            message: `Added partner "${partner.name}" successfully.`,
        });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to add partner.' });
    }
};
exports.createAdminPartner = createAdminPartner;
const createAdminPartnersBulk = async (req, res, next) => {
    try {
        const items = Array.isArray(req.body?.partners) ? req.body.partners : [];
        const created = await partners_service_1.partnersService.createPartnersBulk(items);
        res.status(201).json({
            success: true,
            partners: created,
            count: created.length,
            message: `Added ${created.length} partner${created.length === 1 ? '' : 's'} successfully.`,
        });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to add partners in bulk.' });
    }
};
exports.createAdminPartnersBulk = createAdminPartnersBulk;
const updateAdminPartner = async (req, res, next) => {
    try {
        const id = String(req.params.id || '');
        const partner = await partners_service_1.partnersService.updatePartner(id, req.body || {});
        res.json({
            success: true,
            partner,
            message: `Updated partner "${partner.name}".`,
        });
    }
    catch (err) {
        const status = /not found/i.test(err?.message || '') ? 404 : 400;
        res.status(status).json({ success: false, message: err?.message || 'Failed to update partner.' });
    }
};
exports.updateAdminPartner = updateAdminPartner;
const reorderAdminPartners = async (req, res, next) => {
    try {
        const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
        const partners = await partners_service_1.partnersService.reorderPartners(orderedIds);
        res.json({ success: true, partners });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err?.message || 'Failed to reorder partners.' });
    }
};
exports.reorderAdminPartners = reorderAdminPartners;
const deleteAdminPartner = async (req, res, next) => {
    try {
        const id = String(req.params.id || '');
        await partners_service_1.partnersService.deletePartner(id);
        res.json({ success: true, message: 'Partner deleted.' });
    }
    catch (err) {
        next(err);
    }
};
exports.deleteAdminPartner = deleteAdminPartner;
