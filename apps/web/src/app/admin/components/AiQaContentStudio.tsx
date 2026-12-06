'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  ShieldCheck,
  MessageCircleQuestion,
  Plus,
  Check,
  Trash2,
  ArrowUp,
  ArrowDown,
  Send,
  FileText,
  BookOpen,
  Layers,
  Loader2,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  Rocket,
  Edit3,
  CheckCircle2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../../lib/api';

export interface QaGeneratedDraft {
  title: string;
  slug: string;
  summary: string;
  content: string;
  category: string;
  tags: string;
  keyTakeaways: string[];
  authorName: string;
  authorRole: string;
  readTime: string;
  coverImage: string;
  complianceCheck?: any;
}

interface TopicMeta {
  id: string;
  label: string;
  category: string;
  description: string;
  sensitive: boolean;
  starterQuestions: string[];
  sources: Array<{ title: string; path: string }>;
}

interface QueuedFaqItem {
  id: string;
  question: string;
  answer?: string;
  topicId?: string;
}

interface AiQaContentStudioProps {
  onLoadDraftInEditor: (draft: QaGeneratedDraft) => void;
  onPublishedLive: (blog: any) => void;
  onFeedback?: (msg: string, type: 'success' | 'error') => void;
}

const FEATURED_STARTER_QUESTIONS = [
  'Is Avora Bank safe to use?',
  'How does Avora Bank protect user transactions?',
  'How does the P2P marketplace work?',
  'What makes Avora Bank different from other digital finance platforms?',
  'How are customer funds and transactions managed?',
  'What should users know before using Avora Bank?',
];

export default function AiQaContentStudio({
  onLoadDraftInEditor,
  onPublishedLive,
  onFeedback,
}: AiQaContentStudioProps) {
  const [topics, setTopics] = useState<TopicMeta[]>([]);
  const [qaScope, setQaScope] = useState<'AUTO' | 'UNIVERSAL_TOPIC' | 'AVORA_VERIFIED'>('AUTO');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('security_safety');
  const [customTopicInput, setCustomTopicInput] = useState<string>('');
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(FEATURED_STARTER_QUESTIONS);
  const [suggestingQuestions, setSuggestingQuestions] = useState(false);

  // Ask & Answer State
  const [questionInput, setQuestionInput] = useState('');
  const [answerViewFormat, setAnswerViewFormat] = useState<'SHORT' | 'DETAILED'>('SHORT');
  const [answering, setAnswering] = useState(false);
  const [activeAnswer, setActiveAnswer] = useState<any | null>(null);

  // Multi-FAQ Blog Builder Queue
  const [faqQueue, setFaqQueue] = useState<QueuedFaqItem[]>([]);
  const [blogFormat, setBlogFormat] = useState<'SHORT_SEO_POST' | 'FAQ_BLOG' | 'DETAILED_GUIDE'>('FAQ_BLOG');
  const [customBlogTitle, setCustomBlogTitle] = useState('');
  const [includeComplianceBox, setIncludeComplianceBox] = useState(true);
  const [generatingBlog, setGeneratingBlog] = useState(false);

  useEffect(() => {
    api
      .get('/cms/qa/topics')
      .then((res) => {
        if (Array.isArray(res.data?.topics) && res.data.topics.length > 0) {
          setTopics(res.data.topics);
        }
      })
      .catch(() => {});
  }, []);

  const selectedTopic = topics.find((t) => t.id === selectedTopicId) || null;

  const handleSelectTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    const found = topics.find((t) => t.id === topicId);
    if (found && Array.isArray(found.starterQuestions) && found.starterQuestions.length > 0) {
      setSuggestedQuestions(found.starterQuestions);
    }
  };

  const handleGenerateQuestions = async () => {
    setSuggestingQuestions(true);
    try {
      const res = await api.post('/cms/admin/qa/suggest-questions', {
        topicId: qaScope === 'UNIVERSAL_TOPIC' ? 'universal_custom' : selectedTopicId,
        customTopic: customTopicInput.trim() || undefined,
        scope: qaScope,
        count: 6,
      });
      if (res.data?.success && Array.isArray(res.data?.data?.questions)) {
        setSuggestedQuestions(res.data.data.questions);
        onFeedback?.(
          `Generated ${res.data.data.questions.length} questions (${res.data.data.scopeUsed === 'AVORA_VERIFIED' ? 'Verified Avora Docs' : 'Universal Any-Topic'}) via ${res.data.data.engineUsed}.`,
          'success'
        );
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to generate questions.'), 'error');
    } finally {
      setSuggestingQuestions(false);
    }
  };

  const handleAskQuestion = async (rawQuestion?: string, overrideTopicId?: string) => {
    const q = (rawQuestion ?? questionInput).trim();
    if (q.length < 4) {
      onFeedback?.('Please enter a question (at least 4 characters).', 'error');
      return;
    }
    setQuestionInput(q);
    setAnswering(true);
    try {
      const res = await api.post('/cms/admin/qa/answer', {
        question: q,
        topicId: qaScope === 'UNIVERSAL_TOPIC' ? 'universal_custom' : overrideTopicId,
        customTopic: customTopicInput.trim() || undefined,
        scope: qaScope,
        format: answerViewFormat,
      });
      if (res.data?.success && res.data?.data) {
        setActiveAnswer(res.data.data);
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to generate answer.'), 'error');
    } finally {
      setAnswering(false);
    }
  };

  const isQuestionQueued = (q: string) =>
    faqQueue.some((item) => item.question.toLowerCase() === q.trim().toLowerCase());

  const addQuestionToQueue = (q: string, answer?: string, topicId?: string) => {
    const clean = q.trim();
    if (!clean) return;
    if (isQuestionQueued(clean)) {
      onFeedback?.('This question is already in your Multi-FAQ Blog queue.', 'success');
      return;
    }
    setFaqQueue((prev) => [
      ...prev,
      {
        id: `faq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        question: clean,
        answer,
        topicId,
      },
    ]);
  };

  const removeFromQueue = (id: string) => {
    setFaqQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const moveQueueItem = (index: number, delta: -1 | 1) => {
    setFaqQueue((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleGenerateBlog = async (opts: {
    items: Array<{ question: string; answer?: string; topicId?: string }>;
    articleFormat: 'SHORT_SEO_POST' | 'FAQ_BLOG' | 'DETAILED_GUIDE';
    autoPublish: boolean;
    titleOverride?: string;
  }) => {
    if (opts.items.length === 0) {
      onFeedback?.('Select at least one Q&A before generating a blog article.', 'error');
      return;
    }
    setGeneratingBlog(true);
    try {
      const res = await api.post('/cms/admin/qa/generate-blog', {
        items: opts.items,
        articleFormat: opts.articleFormat,
        customTitle: opts.titleOverride?.trim() || undefined,
        customTopic: customTopicInput.trim() || undefined,
        scope: qaScope,
        includeComplianceBox,
        autoPublish: opts.autoPublish,
      });
      if (res.data?.success && res.data?.data?.draft) {
        const { draft, publishedBlog } = res.data.data;
        if (opts.autoPublish && publishedBlog) {
          onFeedback?.(res.data.message || `Published "${draft.title}" to live Blog!`, 'success');
          onPublishedLive(publishedBlog);
        } else {
          onFeedback?.(`Generated verified draft "${draft.title}" — opened in Blog Editor for review.`, 'success');
          onLoadDraftInEditor(draft);
        }
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to generate blog from Q&A.'), 'error');
    } finally {
      setGeneratingBlog(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-slate-950/95 border border-sky-500/35 space-y-5 animate-in fade-in duration-150">
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-black uppercase tracking-wider">
              <MessageCircleQuestion className="w-3.5 h-3.5" /> AI Q&amp;A Blog Studio
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
              <ShieldCheck className="w-3 h-3" /> Verified Avora Docs Guardrail Active
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-black text-white">
            AI Question &amp; Answer Content Generator
          </h3>
          <p className="text-xs text-slate-400 max-w-3xl">
            Ask any question about Avora Bank (security, P2P, OTC, wallets, fees, investments), generate fact-checked short or detailed answers backed by official documentation, and convert single or multiple FAQs into SEO-ready articles.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-400">
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 font-semibold">
            Queued FAQs:{' '}
            <strong className="text-sky-400 font-mono">{faqQueue.length}</strong>
          </span>
        </div>
      </div>

      {/* Compliance Guardrail Reminder */}
      <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/25 flex items-start gap-2.5 text-[11px] text-emerald-200/90">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-emerald-300">Zero Fabricated Guarantees:</strong> Sensitive answers (security, regulatory status, fund management, risk) are grounded strictly in verified Avora Bank disclosures (<code>/security</code>, <code>/legal/risk</code>, <code>/legal/terms</code>, <code>/legal/aml</code>) and automatically sanitize unsupported guarantee claims before preview or publish.
        </span>
      </div>

      {/* Topic Scope Mode Switcher (Any Topic / Industry OR Verified Avora Bank Docs) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase mr-1">Content Scope:</span>
          {[
            { id: 'AUTO', label: 'Auto-Detect (Any Topic + Avora Docs)' },
            { id: 'UNIVERSAL_TOPIC', label: 'Any Custom Topic / Industry' },
            { id: 'AVORA_VERIFIED', label: 'Avora Bank (Verified Docs Only)' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setQaScope(m.id as any)}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                qaScope === m.id
                  ? 'bg-sky-600 text-white shadow'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-400">
          Works for <strong className="text-white">any topic or future project</strong> while keeping Avora security/regulatory claims strictly verified.
        </span>
      </div>

      {/* Topic Selector Pills */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            1. Choose Topic / Service or Enter Custom Subject
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customTopicInput}
              onChange={(e) => setCustomTopicInput(e.target.value)}
              placeholder="Optional custom topic (e.g. UPI deposits, Jaipur OTC)..."
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-500 w-64"
            />
            <button
              type="button"
              disabled={suggestingQuestions}
              onClick={handleGenerateQuestions}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {suggestingQuestions ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Generate Topic Questions</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {topics.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelectTopic(t.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedTopicId === t.id
                  ? 'bg-sky-600 text-white border-sky-500 shadow'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {t.sensitive && <ShieldCheck className="w-3 h-3 text-emerald-300" />}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Interactive Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN: Ask Input + Suggested Questions + Multi-FAQ Queue */}
        <div className="xl:col-span-5 space-y-4">
          {/* Direct Question Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskQuestion();
            }}
            className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5"
          >
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block">
              2. Ask a Question About Avora Bank
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="e.g. Is Avora Bank safe to use?"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={answering}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {answering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Ask AI</span>
              </button>
            </div>
          </form>

          {/* Clickable Question Suggestions */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Suggested Questions ({suggestedQuestions.length})
              </span>
              <button
                type="button"
                onClick={() => setSuggestedQuestions(FEATURED_STARTER_QUESTIONS)}
                className="text-[10px] font-bold text-sky-400 hover:underline cursor-pointer"
              >
                Show Top 6 Core Questions
              </button>
            </div>

            <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
              {suggestedQuestions.map((q, idx) => {
                const queued = isQuestionQueued(q);
                return (
                  <div
                    key={`${q}-${idx}`}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-sky-500/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleAskQuestion(q, selectedTopic?.id)}
                      className="text-left text-xs text-slate-200 hover:text-sky-300 font-medium flex-1 cursor-pointer"
                    >
                      {q}
                    </button>
                    <button
                      type="button"
                      onClick={() => addQuestionToQueue(q, undefined, selectedTopic?.id)}
                      title={queued ? 'Already in Multi-FAQ Queue' : 'Add to Multi-FAQ Blog Builder'}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                        queued
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-800 hover:bg-sky-600 text-slate-300 hover:text-white'
                      }`}
                    >
                      {queued ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{queued ? 'Added' : 'FAQ'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Multi-FAQ Blog Builder Tray */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-indigo-500/35 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Multi-FAQ Blog Composer ({faqQueue.length})</span>
              </h4>
              {faqQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFaqQueue([])}
                  className="text-[10px] text-rose-400 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {faqQueue.length === 0 ? (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Click <strong className="text-white">+ FAQ</strong> next to multiple questions above (or on any answered card) to compile them into a complete SEO-friendly FAQ blog or educational guide.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {faqQueue.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px]"
                    >
                      <span className="text-slate-200 font-medium truncate">
                        <strong className="text-indigo-400 mr-1">{idx + 1}.</strong>
                        {item.question}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveQueueItem(idx, -1)}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQueueItem(idx, 1)}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromQueue(item.id)}
                          className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <select
                    value={blogFormat}
                    onChange={(e) => setBlogFormat(e.target.value as any)}
                    className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none"
                  >
                    <option value="FAQ_BLOG">Structured FAQ Blog (SEO)</option>
                    <option value="SHORT_SEO_POST">Short SEO Article</option>
                    <option value="DETAILED_GUIDE">Detailed Educational Guide</option>
                  </select>
                  <input
                    type="text"
                    value={customBlogTitle}
                    onChange={(e) => setCustomBlogTitle(e.target.value)}
                    placeholder="Optional custom blog title..."
                    className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeComplianceBox}
                    onChange={(e) => setIncludeComplianceBox(e.target.checked)}
                  />
                  <span>Include Verified Transparency &amp; Risk Disclosure section</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={generatingBlog}
                    onClick={() =>
                      handleGenerateBlog({
                        items: faqQueue,
                        articleFormat: blogFormat,
                        autoPublish: false,
                        titleOverride: customBlogTitle,
                      })
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {generatingBlog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Edit3 className="w-3.5 h-3.5" />}
                    <span>Generate &amp; Edit Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={generatingBlog}
                    onClick={() =>
                      handleGenerateBlog({
                        items: faqQueue,
                        articleFormat: blogFormat,
                        autoPublish: true,
                        titleOverride: customBlogTitle,
                      })
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {generatingBlog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
                    <span>Generate &amp; Publish Live</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Verified Answer Workbench + Related Questions + 1-Click Single Conversion */}
        <div className="xl:col-span-7">
          {answering ? (
            <div className="h-full min-h-[380px] p-10 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
              <p className="text-xs font-semibold">
                Grounding answer in verified Avora Bank documentation &amp; running compliance checks...
              </p>
            </div>
          ) : !activeAnswer ? (
            <div className="h-full min-h-[380px] p-8 rounded-2xl bg-slate-900 border border-dashed border-slate-800 flex flex-col items-center justify-center text-center space-y-3">
              <MessageCircleQuestion className="w-10 h-10 text-sky-400/70" />
              <h4 className="text-sm font-black text-white">Select or Ask Any Avora Bank Question</h4>
              <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                Click any suggested question on the left—such as <strong className="text-slate-200">&ldquo;Is Avora Bank safe to use?&rdquo;</strong> or <strong className="text-slate-200">&ldquo;How does the P2P marketplace work?&rdquo;</strong>—to inspect a verified short-form and detailed educational answer, explore automatic follow-up questions, and convert it into an SEO-friendly blog article.
              </p>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              {/* Answer Header & Compliance Verdict */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-bold">
                      {activeAnswer.topicLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Verified Guardrail Passed
                    </span>
                    {activeAnswer.complianceCheck?.isSensitiveTopic && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                        Sensitive Claim Audited
                      </span>
                    )}
                  </div>
                  <h4 className="text-base font-black text-white">{activeAnswer.question}</h4>
                  <div className="text-[10px] text-slate-500 font-mono">
                    Engine: {activeAnswer.engineUsed}
                  </div>
                </div>

                {/* Short vs Detailed Toggle */}
                <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setAnswerViewFormat('SHORT')}
                    className={`px-3 py-1 rounded-lg cursor-pointer transition-all ${
                      answerViewFormat === 'SHORT'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Short Answer
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswerViewFormat('DETAILED')}
                    className={`px-3 py-1 rounded-lg cursor-pointer transition-all ${
                      answerViewFormat === 'DETAILED'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Detailed Educational
                  </button>
                </div>
              </div>

              {/* Answer Body */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-200 leading-relaxed space-y-3 whitespace-pre-line max-h-[280px] overflow-y-auto">
                {answerViewFormat === 'SHORT' ? activeAnswer.shortAnswer : activeAnswer.detailedAnswer}
              </div>

              {/* Key Verified Facts */}
              {Array.isArray(activeAnswer.keyFacts) && activeAnswer.keyFacts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Verified Key Facts
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-300">
                    {activeAnswer.keyFacts.map((fact: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{fact}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Verified Sources + Mandatory Compliance Box */}
              <div className="space-y-2">
                {Array.isArray(activeAnswer.complianceCheck?.verifiedSourcesUsed) &&
                  activeAnswer.complianceCheck.verifiedSourcesUsed.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="font-bold text-slate-400 uppercase">Verified Sources:</span>
                      {activeAnswer.complianceCheck.verifiedSourcesUsed.map((src: any, idx: number) => (
                        <Link
                          key={idx}
                          href={src.path}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 text-sky-300 hover:underline"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                          <span>{src.title}</span>
                        </Link>
                      ))}
                    </div>
                  )}

                {activeAnswer.complianceCheck?.complianceDisclosure && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200/90 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{activeAnswer.complianceCheck.complianceDisclosure}</span>
                  </div>
                )}
              </div>

              {/* Single Q&A Action Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    addQuestionToQueue(
                      activeAnswer.question,
                      answerViewFormat === 'DETAILED' ? activeAnswer.detailedAnswer : activeAnswer.shortAnswer,
                      activeAnswer.topicId
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Multi-FAQ Queue</span>
                </button>
                <button
                  type="button"
                  disabled={generatingBlog}
                  onClick={() =>
                    handleGenerateBlog({
                      items: [
                        {
                          question: activeAnswer.question,
                          answer: activeAnswer.shortAnswer,
                          topicId: activeAnswer.topicId,
                        },
                      ],
                      articleFormat: 'SHORT_SEO_POST',
                      autoPublish: false,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Convert to Short SEO Post</span>
                </button>
                <button
                  type="button"
                  disabled={generatingBlog}
                  onClick={() =>
                    handleGenerateBlog({
                      items: [
                        {
                          question: activeAnswer.question,
                          answer: activeAnswer.detailedAnswer,
                          topicId: activeAnswer.topicId,
                        },
                      ],
                      articleFormat: 'DETAILED_GUIDE',
                      autoPublish: false,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Convert to Detailed Guide</span>
                </button>
              </div>

              {/* Automatic Related Questions & Follow-Up Topics */}
              {(activeAnswer.relatedQuestions?.length > 0 || activeAnswer.followUpTopics?.length > 0) && (
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  {activeAnswer.relatedQuestions?.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Auto-Suggested Related Questions (Click to Answer or Add to FAQ Blog)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {activeAnswer.relatedQuestions.map((rq: string, idx: number) => (
                          <div
                            key={idx}
                            className="inline-flex items-center rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-[11px]"
                          >
                            <button
                              type="button"
                              onClick={() => handleAskQuestion(rq)}
                              className="px-2.5 py-1.5 text-slate-300 hover:text-sky-300 cursor-pointer"
                            >
                              {rq}
                            </button>
                            <button
                              type="button"
                              onClick={() => addQuestionToQueue(rq)}
                              className="px-2 py-1.5 bg-slate-800/80 hover:bg-indigo-600 text-slate-300 hover:text-white border-l border-slate-800 cursor-pointer"
                              title="Add to Multi-FAQ Queue"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeAnswer.followUpTopics?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Follow-Up Topics:
                      </span>
                      {activeAnswer.followUpTopics.map((ft: any) => (
                        <button
                          key={ft.topicId}
                          type="button"
                          onClick={() => handleSelectTopic(ft.topicId)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-sky-600/30 border border-slate-700 text-[10px] font-bold text-sky-300 cursor-pointer"
                        >
                          {ft.label} →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
