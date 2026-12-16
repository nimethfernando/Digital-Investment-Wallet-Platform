import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { cmsService } from '../services/cms.service';
import { partnersService } from '../services/partners.service';
import { autoContentService, extractEditorialTopicAndBrief } from '../services/autoContent.service';
import { prisma } from '../lib/prisma';
import { InquiryType } from '@prisma/client';

const inquirySchema = z.object({
  type: z.nativeEnum(InquiryType),
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email is required'),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        if (!/^\+?[0-9\s\-()]+$/.test(val)) return false;
        const digits = val.replace(/\D/g, '');
        return digits.length >= 7 && digits.length <= 15;
      },
      { message: 'Phone number must contain 7 to 15 digits (no letters allowed).' }
    ),
  subject: z.string().min(3, 'Subject is required'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
});

const newsletterSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export const subscribeNewsletter = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = newsletterSchema.parse(req.body);
    const result = await cmsService.subscribeNewsletter(email);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    if (!req.user) {
      const guestSettings = await cmsService.getGuestPublicSettings();
      return res.json({ success: true, settings: guestSettings, variables: {} });
    }
    const [settings, variables] = await Promise.all([
      cmsService.getPublicSettings(),
      cmsService.getPlatformTemplateVars(),
    ]);
    res.json({ success: true, settings, variables });
  } catch (err) {
    next(err);
  }
};

export const getPlatformVariables = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [variables, settings] = await Promise.all([
      cmsService.getPlatformTemplateVars(),
      cmsService.getPublicSettings(),
    ]);
    res.json({
      success: true,
      variables,
      catalog: cmsService.getBlogTemplateTokensCatalog(),
      settings,
    });
  } catch (err) {
    next(err);
  }
};

export const updateSetting = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { key, value, group } = req.body;
    if (!key || value === undefined) {
      return res.status(400).json({ success: false, message: 'Key and value are required' });
    }
    const updated = await cmsService.updateSetting(key, String(value), group);
    res.json({ success: true, updated });
  } catch (err) {
    next(err);
  }
};

export const getPageSections = async (req: Request, res: Response, next: NextFunction) => {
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
    const sections = await cmsService.getPageSections(page);
    res.json({ success: true, sections });
  } catch (err) {
    next(err);
  }
};

export const getAllSections = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sections = await cmsService.getAllSections();
    res.json({ success: true, sections });
  } catch (err) {
    next(err);
  }
};

export const updateSection = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { title, subtitle, content, metadata, isActive } = req.body;
    const updated = await cmsService.updateSection(id, { title, subtitle, content, metadata, isActive });
    res.json({ success: true, updated });
  } catch (err) {
    next(err);
  }
};

export const submitInquiry = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = inquirySchema.parse(req.body);
    const userId = req.user?.userId;
    const inquiry = await cmsService.submitInquiry({ ...data, userId });
    res.status(201).json({ success: true, message: 'Inquiry submitted successfully', inquiryId: inquiry.id });
  } catch (err) {
    next(err);
  }
};

export const getInquiries = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await cmsService.getInquiries(page, limit);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

export const getMyInquiries = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const tickets = await cmsService.getUserInquiries(userId);
    res.json({ success: true, tickets });
  } catch (err) {
    next(err);
  }
};

export const updateInquiryStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { status, adminNotes } = req.body;
    const updated = await cmsService.updateInquiryStatus(id, status, adminNotes);
    res.json({ success: true, updated });
  } catch (err) {
    next(err);
  }
};

export const getBlogPosts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    // Trigger background freshness & autonomous publishing check without blocking page render
    autoContentService.runScheduledFreshnessIfDue().catch(() => {});
    const blogs = await cmsService.getBlogPosts();
    res.json({ success: true, blogs });
  } catch (err) {
    next(err);
  }
};

export const getBlogPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const slug = req.params.slug as string;
    const isAdminOrStaff = req.user?.role === 'ADMIN' || req.user?.role === 'STAFF';
    const includeDrafts = isAdminOrStaff && req.query.preview === 'true';
    const raw = isAdminOrStaff && req.query.raw === 'true';
    let blog = await cmsService.getBlogPostBySlug(slug, includeDrafts, raw);
    if (!blog) return res.status(404).json({ success: false, message: 'Blog post not found' });

    // Stale auto-refresh if auto-tracked and last sync was > 15 mins ago (keeps continuous news & quotes fresh)
    const fifteenMinsAgo = Date.now() - 15 * 60 * 1000;
    if (
      blog.autoTrackNews &&
      blog.ticker &&
      (!blog.lastNewsSync || new Date(blog.lastNewsSync).getTime() < fifteenMinsAgo)
    ) {
      try {
        const synced = await autoContentService.syncPostNews(blog.id);
        if (synced?.post) blog = synced.post as any;
      } catch {
        // serve existing cached content if external news fetch times out
      }
    }

    res.json({ success: true, blog });
  } catch (err) {
    next(err);
  }
};

export const getBlogBannerMedia = async (req: Request, res: Response, _next: NextFunction) => {
  const rawSlug = String(req.params.slug || 'market-brief').replace(/\.svg$/i, '');
  try {
    const post = await prisma.blogPost
      .findUnique({
        where: { slug: rawSlug },
        select: { slug: true, title: true, bannerData: true },
      })
      .catch(() => null);
    const svg = autoContentService.renderBannerSvg(rawSlug, post?.bannerData, post?.title);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    return res.status(200).send(svg);
  } catch (err) {
    console.warn('[CMS] Banner SVG fallback invoked for slug:', rawSlug, err);
    const fallbackSvg = autoContentService.renderBannerSvg(rawSlug, null, 'Avora Institutional Market Briefing');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).send(fallbackSvg);
  }
};

export const getBlogMemeMedia = async (req: Request, res: Response, _next: NextFunction) => {
  const rawSlug = String(req.params.slug || 'market-brief').replace(/\.svg$/i, '');
  try {
    const post = await prisma.blogPost
      .findUnique({
        where: { slug: rawSlug },
        select: { ticker: true, memeData: true },
      })
      .catch(() => null);
    const svg = autoContentService.renderMemeSvg(post?.memeData, post?.ticker || 'MARKET');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    return res.status(200).send(svg);
  } catch (err) {
    console.warn('[CMS] Meme SVG fallback invoked for slug:', rawSlug, err);
    const fallbackSvg = autoContentService.renderMemeSvg(null, 'MARKET');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).send(fallbackSvg);
  }
};

export const autoPublishBlog = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { topic, customPrompt, includeMeme, autoTrackNews, categoryOverride } = req.body;
    const { topic: derivedTopic, brief: derivedPrompt } = extractEditorialTopicAndBrief(
      typeof topic === 'string' ? topic : '',
      typeof customPrompt === 'string' ? customPrompt : ''
    );

    if (!derivedTopic || derivedTopic.length < 2) {
      return res.status(400).json({ success: false, message: 'Please enter a valid blog topic, ticker, or AI prompt.' });
    }

    const result = await autoContentService.publishAutomatedPost({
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
  } catch (err) {
    next(err);
  }
};

export const syncBlogNewsAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const result = await autoContentService.syncPostNews(id, true);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Tracked blog post not found.' });
    }
    res.json({
      success: true,
      message: `Updated quantitative report & synced ${result.addedCount} new headline(s) for ${result.post.ticker || result.post.slug}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

export const syncAllTrackedBlogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const forceRegen = req.query.force === 'true';
    const summary = await autoContentService.syncAllTrackedPosts(forceRegen);
    res.json({ success: true, ...summary });
  } catch (err) {
    next(err);
  }
};

export const triggerAutonomousFreshPublish = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { customPrompt } = req.body || {};
    const result = await autoContentService.runAutonomousFreshPublisher(
      true,
      typeof customPrompt === 'string' && customPrompt.trim() ? customPrompt.trim() : undefined
    );
    res.status(201).json({
      success: true,
      message: result.published
        ? `Published fresh AI announcement for ${(result as any).stats?.companyName || result.topic} (${(result as any).stats?.tickerResolved || result.topic}).`
        : 'Autonomous publisher skipped.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

export const getAdminBlogPosts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blogs = await cmsService.getBlogPosts(true);
    res.json({ success: true, blogs });
  } catch (err) {
    next(err);
  }
};

export const createAdminBlogPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blog = await cmsService.createBlogPost(req.body || {});
    res.status(201).json({
      success: true,
      message: `Article "${blog.title}" created successfully.`,
      blog,
    });
  } catch (err: any) {
    if (err?.message && (err.message.includes('required') || err.message.includes('already used'))) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
};

export const updateAdminBlogPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const updated = await cmsService.updateBlogPost(id, req.body || {});
    res.json({
      success: true,
      message: `Article "${updated.title}" updated successfully.`,
      blog: updated,
    });
  } catch (err: any) {
    if (err?.message && (err.message.includes('not found') || err.message.includes('empty') || err.message.includes('already used'))) {
      return res.status(err.message.includes('not found') ? 404 : 400).json({ success: false, message: err.message });
    }
    next(err);
  }
};

export const deleteAdminBlogPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    await cmsService.deleteBlogPost(id);
    res.json({ success: true, message: 'Article deleted.' });
  } catch (err) {
    next(err);
  }
};

export const seedDefaultBlogPostsAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const restoredCount = await cmsService.ensureDefaultBlogPosts(true);
    const updatedTokensCount = await cmsService.migrateSeededArticlesToDynamicTokens(true);
    const blogs = await cmsService.getBlogPosts(true);
    res.json({
      success: true,
      restoredCount,
      updatedTokensCount,
      message:
        restoredCount > 0 || updatedTokensCount > 0
          ? `Restored ${restoredCount} default paper(s) & synced ${updatedTokensCount} paper(s) with live rate tokens.`
          : 'All default institutional research papers are present and synced.',
      blogs,
    });
  } catch (err) {
    next(err);
  }
};

export const syncBlogTokensAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updatedTokensCount = await cmsService.migrateSeededArticlesToDynamicTokens(true);
    const blogs = await cmsService.getBlogPosts(true);
    res.json({
      success: true,
      updatedTokensCount,
      message:
        updatedTokensCount > 0
          ? `Converted ${updatedTokensCount} article(s) to live dynamic rate tokens.`
          : 'All default articles are already using live dynamic rate tokens.',
      blogs,
    });
  } catch (err) {
    next(err);
  }
};

export const getAiPublisherConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const status = await autoContentService.getPublicAiStatus();
    res.json({ success: true, status });
  } catch (err) {
    next(err);
  }
};

export const saveAiPublisherConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const {
      openaiApiKey,
      geminiApiKey,
      finnhubApiKey,
      alphaVantageApiKey,
      clearOpenaiKey,
      clearGeminiKey,
      clearFinnhubKey,
      clearAlphaVantageKey,
      autoPublishEnabled,
      autoPublishIntervalHours,
      autoPublishIntervalMinutes,
      autoPublishScheduleMode,
      autoPublishDailyTimes,
      autoPublishTimezoneOffsetMinutes,
      autoPublishContentType,
      autoPublishTopics,
    } = req.body;
    const status = await autoContentService.saveAiConfig({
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
  } catch (err) {
    next(err);
  }
};

export const listScheduledBlogJobs = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const jobs = await autoContentService.listScheduledJobs();
    res.json({ success: true, jobs });
  } catch (err) {
    next(err);
  }
};

export const createScheduledBlogJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { topic, contentType, customPrompt, category, scheduledFor } = req.body || {};
    const job = await autoContentService.createScheduledJob({
      topic,
      contentType,
      customPrompt,
      category,
      scheduledFor,
      createdBy: req.user?.email || req.user?.userId,
    });
    res.status(201).json({ success: true, job, message: `Scheduled "${job.topic}" for ${new Date(job.scheduledFor).toLocaleString()}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to schedule blog post.' });
  }
};

export const cancelScheduledBlogJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await autoContentService.cancelScheduledJob(String(req.params.id));
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to cancel scheduled post.' });
  }
};

export const runScheduledBlogJobNow = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await autoContentService.runScheduledJobById(String(req.params.id));
    res.json({ success: true, ...result, message: `Published scheduled post "${result.post?.title || ''}" immediately!` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to run scheduled job.' });
  }
};

export const getPublicPartners = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const data = await partnersService.listPublicPartners();
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const getAdminPartners = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const data = await partnersService.listAdminPartners();
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const updatePartnersVisibility = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const raw = req.body?.enabled;
    const enabled = raw === true || raw === 'true' || raw === 1 || raw === '1';
    const saved = await partnersService.setSectionVisible(enabled);
    res.json({
      success: true,
      enabled: saved,
      message: saved
        ? 'Partners section is now visible on the public website.'
        : 'Partners section is now hidden from the public website.',
    });
  } catch (err) {
    next(err);
  }
};

export const createAdminPartner = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const partner = await partnersService.createPartner(req.body || {});
    res.status(201).json({
      success: true,
      partner,
      message: `Added partner "${partner.name}" successfully.`,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to add partner.' });
  }
};

export const createAdminPartnersBulk = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = Array.isArray(req.body?.partners) ? req.body.partners : [];
    const created = await partnersService.createPartnersBulk(items);
    res.status(201).json({
      success: true,
      partners: created,
      count: created.length,
      message: `Added ${created.length} partner${created.length === 1 ? '' : 's'} successfully.`,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to add partners in bulk.' });
  }
};

export const updateAdminPartner = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id || '');
    const partner = await partnersService.updatePartner(id, req.body || {});
    res.json({
      success: true,
      partner,
      message: `Updated partner "${partner.name}".`,
    });
  } catch (err: any) {
    const status = /not found/i.test(err?.message || '') ? 404 : 400;
    res.status(status).json({ success: false, message: err?.message || 'Failed to update partner.' });
  }
};

export const reorderAdminPartners = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
    const partners = await partnersService.reorderPartners(orderedIds);
    res.json({ success: true, partners });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Failed to reorder partners.' });
  }
};

export const deleteAdminPartner = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id || '');
    await partnersService.deletePartner(id);
    res.json({ success: true, message: 'Partner deleted.' });
  } catch (err) {
    next(err);
  }
};
