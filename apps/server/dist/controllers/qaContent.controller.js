"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.qaContentController = exports.QaContentController = void 0;
const qaContent_service_1 = require("../services/qaContent.service");
class QaContentController {
    async getTopics(_req, res, next) {
        try {
            const topics = qaContent_service_1.qaContentService.getTopicsList();
            res.json({ success: true, topics });
        }
        catch (err) {
            next(err);
        }
    }
    async askPublicQuestion(req, res, next) {
        try {
            const question = String(req.body?.question || '').trim();
            const topicId = req.body?.topicId ? String(req.body.topicId) : undefined;
            if (question.length < 4 || question.length > 400) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter a question between 4 and 400 characters.',
                });
            }
            const data = await qaContent_service_1.qaContentService.askPublicVisitorQuestion({ question, topicId });
            res.json({ success: true, data });
        }
        catch (err) {
            res.status(400).json({ success: false, message: err?.message || 'Unable to answer question right now.' });
        }
    }
    async adminSuggestQuestions(req, res, next) {
        try {
            const { topicId, customTopic, scope, count } = req.body || {};
            const data = await qaContent_service_1.qaContentService.suggestQuestions({
                topicId: topicId ? String(topicId) : undefined,
                customTopic: customTopic ? String(customTopic) : undefined,
                scope: scope === 'AVORA_VERIFIED' || scope === 'UNIVERSAL_TOPIC' ? scope : 'AUTO',
                count: count ? Number(count) : 6,
            });
            res.json({ success: true, data });
        }
        catch (err) {
            res.status(400).json({ success: false, message: err?.message || 'Failed to suggest questions.' });
        }
    }
    async adminAnswerQuestion(req, res, next) {
        try {
            const { question, topicId, customTopic, scope, format } = req.body || {};
            const data = await qaContent_service_1.qaContentService.answerQuestion({
                question: String(question || ''),
                topicId: topicId ? String(topicId) : undefined,
                customTopic: customTopic ? String(customTopic) : undefined,
                scope: scope === 'AVORA_VERIFIED' || scope === 'UNIVERSAL_TOPIC' ? scope : 'AUTO',
                format: format === 'DETAILED' ? 'DETAILED' : 'SHORT',
            });
            res.json({ success: true, data });
        }
        catch (err) {
            res.status(400).json({ success: false, message: err?.message || 'Failed to generate verified answer.' });
        }
    }
    async adminGenerateBlogFromQa(req, res, next) {
        try {
            const { items, articleFormat, customTitle, category, customTopic, scope, includeComplianceBox, autoPublish, } = req.body || {};
            const data = await qaContent_service_1.qaContentService.generateBlogFromQA({
                items: Array.isArray(items) ? items : [],
                articleFormat,
                customTitle,
                category,
                customTopic,
                scope: scope === 'AVORA_VERIFIED' || scope === 'UNIVERSAL_TOPIC' ? scope : 'AUTO',
                includeComplianceBox,
                autoPublish: Boolean(autoPublish),
            });
            res.status(autoPublish ? 201 : 200).json({
                success: true,
                message: autoPublish
                    ? `Published verified Q&A article "${data.draft.title}" to live Blog & Announcements.`
                    : 'Generated verified Q&A blog draft ready for review.',
                data,
            });
        }
        catch (err) {
            res.status(400).json({ success: false, message: err?.message || 'Failed to generate blog from Q&A.' });
        }
    }
}
exports.QaContentController = QaContentController;
exports.qaContentController = new QaContentController();
