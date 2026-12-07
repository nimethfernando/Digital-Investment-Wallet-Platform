'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  MessageCircleQuestion,
  Send,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';

const VISITOR_STARTER_QUESTIONS = [
  'Is Avora Bank safe to use?',
  'How does Avora Bank protect user transactions?',
  'How does the P2P marketplace work?',
  'What makes Avora Bank different from other digital finance platforms?',
  'How are customer funds and transactions managed?',
  'What should users know before using Avora Bank?',
];

export default function PublicAvoraQaWidget() {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerData, setAnswerData] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<'SHORT' | 'DETAILED'>('SHORT');

  const askQuestion = async (raw?: string) => {
    const q = (raw ?? question).trim();
    if (q.length < 4) {
      setError('Please enter a question about Avora Bank (at least 4 characters).');
      return;
    }
    setQuestion(q);
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/cms/qa/ask', { question: q });
      if (res.data?.success && res.data?.data) {
        setAnswerData(res.data.data);
        setViewMode('SHORT');
      } else {
        setError('Could not retrieve a verified answer right now.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to answer right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-white via-slate-50 to-emerald-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/30 p-4 sm:p-8 shadow-xl space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold uppercase tracking-wider">
            <MessageCircleQuestion className="w-3.5 h-3.5" />
            <span>Ask Avora Bank • Verified Q&amp;A</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Have Questions About Avora Bank, Security, P2P, OTC, or Fees?
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Ask any question below for clear, fact-based answers grounded strictly in official Avora Bank documentation—with zero fabricated guarantees.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 self-start">
          <ShieldCheck className="w-4 h-4" />
          <span>Verified Docs Grounded</span>
        </div>
      </div>

      {/* Ask Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about security, P2P escrow, OTC desks, wallets, fees, or getting started..."
          className="flex-1 px-4 py-3 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-emerald-500 shadow-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50 shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>Get Verified Answer</span>
        </button>
      </form>

      {/* Starter Question Pills */}
      <div className="flex flex-wrap gap-2">
        {VISITOR_STARTER_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => askQuestion(q)}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 font-medium">
          {error}
        </div>
      )}

      {/* Answer Display */}
      {answerData && (
        <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm animate-in fade-in duration-150">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase">
                  {answerData.topicLabel}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" /> Verified Against Avora Documentation
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {answerData.question}
              </h3>
            </div>

            <div className="flex flex-wrap items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs font-bold shrink-0 max-w-full">
              <button
                type="button"
                onClick={() => setViewMode('SHORT')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  viewMode === 'SHORT'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Quick Answer
              </button>
              <button
                type="button"
                onClick={() => setViewMode('DETAILED')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  viewMode === 'DETAILED'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Detailed Guide
              </button>
            </div>
          </div>

          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line space-y-2">
            {viewMode === 'SHORT' ? answerData.shortAnswer : answerData.detailedAnswer}
          </div>

          {Array.isArray(answerData.keyFacts) && answerData.keyFacts.length > 0 && (
            <ul className="space-y-1.5 pt-1">
              {answerData.keyFacts.map((fact: string, idx: number) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          )}

          {answerData.complianceCheck?.complianceDisclosure && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{answerData.complianceCheck.complianceDisclosure}</span>
            </div>
          )}

          {Array.isArray(answerData.complianceCheck?.verifiedSourcesUsed) &&
            answerData.complianceCheck.verifiedSourcesUsed.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Official Docs:</span>
                {answerData.complianceCheck.verifiedSourcesUsed.map((src: any, idx: number) => (
                  <Link
                    key={idx}
                    href={src.path}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{src.title}</span>
                  </Link>
                ))}
              </div>
            )}

          {/* Related Follow-up Questions */}
          {Array.isArray(answerData.relatedQuestions) && answerData.relatedQuestions.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Related Questions You May Want to Ask
              </span>
              <div className="flex flex-wrap gap-1.5">
                {answerData.relatedQuestions.map((rq: string, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => askQuestion(rq)}
                    className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-emerald-500/15 text-xs text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium cursor-pointer transition-colors"
                  >
                    {rq}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Related Published FAQ / Educational Articles */}
          {Array.isArray(answerData.relatedArticles) && answerData.relatedArticles.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-500" /> Related Avora Bank Guides &amp; Announcements
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {answerData.relatedArticles.map((art: any) => (
                  <Link
                    key={art.slug}
                    href={`/announcements/${art.slug}`}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                  >
                    <span className="truncate">{art.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
