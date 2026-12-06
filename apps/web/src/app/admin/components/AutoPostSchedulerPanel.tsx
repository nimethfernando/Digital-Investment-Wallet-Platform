'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Clock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Rocket,
  Sliders,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../../lib/api';

interface AutoPostSchedulerPanelProps {
  aiStatus: any | null;
  onStatusUpdated: (status: any) => void;
  onPublishedNewPost: () => void;
  onFeedback?: (msg: string, type: 'success' | 'error') => void;
}

const INTERVAL_PRESETS = [
  { label: 'Every 15 Min', minutes: 15 },
  { label: 'Every 30 Min', minutes: 30 },
  { label: 'Every 1 Hour', minutes: 60 },
  { label: 'Every 2 Hours', minutes: 120 },
  { label: 'Every 3 Hours', minutes: 180 },
  { label: 'Every 6 Hours', minutes: 360 },
  { label: 'Every 12 Hours', minutes: 720 },
  { label: 'Every 24 Hours', minutes: 1440 },
];

const TIMEZONE_PRESETS = [
  { label: 'UTC (+00:00)', offset: 0 },
  { label: 'India IST (+05:30)', offset: 330 },
  { label: 'UAE / Georgia (+04:00)', offset: 240 },
  { label: 'UK / London (+00:00)', offset: 0 },
  { label: 'Central Europe (+01:00)', offset: 60 },
  { label: 'Singapore / HK (+08:00)', offset: 480 },
  { label: 'US Eastern (-05:00)', offset: -300 },
  { label: 'US Pacific (-08:00)', offset: -480 },
];

function getDefaultLocalDateTimePlus(minutesAhead = 60): string {
  const d = new Date(Date.now() + minutesAhead * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AutoPostSchedulerPanel({
  aiStatus,
  onStatusUpdated,
  onPublishedNewPost,
  onFeedback,
}: AutoPostSchedulerPanelProps) {
  const [enabled, setEnabled] = useState<boolean>(true);
  const [scheduleMode, setScheduleMode] = useState<'INTERVAL' | 'DAILY_TIMES'>('INTERVAL');
  const [intervalMinutes, setIntervalMinutes] = useState<number>(60);
  const [dailyTimes, setDailyTimes] = useState<string>('09:00, 14:00, 20:00');
  const [tzOffsetMinutes, setTzOffsetMinutes] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    return -new Date().getTimezoneOffset();
  });
  const [contentType, setContentType] = useState<'STANDARD_ARTICLE' | 'QA_FAQ_BLOG' | 'MIXED_ROTATION'>('MIXED_ROTATION');
  const [topicsText, setTopicsText] = useState<string>(
    'Apple Inc., NVDA, Bitcoin, Avora Bank Security & Escrow, Gold, Ethereum'
  );
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [triggeringNow, setTriggeringNow] = useState(false);

  // One-Time Custom Scheduled Queue
  const [jobs, setJobs] = useState<any[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [newJobTopic, setNewJobTopic] = useState('');
  const [newJobType, setNewJobType] = useState<'STANDARD_ARTICLE' | 'QA_FAQ_BLOG' | 'SHORT_SEO_QA'>('QA_FAQ_BLOG');
  const [newJobDateTime, setNewJobDateTime] = useState<string>(() => getDefaultLocalDateTimePlus(60));
  const [newJobPrompt, setNewJobPrompt] = useState('');
  const [creatingJob, setCreatingJob] = useState(false);
  const [runningJobId, setRunningJobId] = useState<string | null>(null);

  useEffect(() => {
    if (!aiStatus) return;
    if (typeof aiStatus.autoPublishEnabled === 'boolean') setEnabled(aiStatus.autoPublishEnabled);
    if (aiStatus.autoPublishScheduleMode === 'DAILY_TIMES' || aiStatus.autoPublishScheduleMode === 'INTERVAL') {
      setScheduleMode(aiStatus.autoPublishScheduleMode);
    }
    if (aiStatus.autoPublishIntervalMinutes) {
      setIntervalMinutes(Number(aiStatus.autoPublishIntervalMinutes) || 60);
    } else if (aiStatus.autoPublishIntervalHours) {
      setIntervalMinutes(Number(aiStatus.autoPublishIntervalHours) * 60 || 60);
    }
    if (aiStatus.autoPublishDailyTimes) setDailyTimes(String(aiStatus.autoPublishDailyTimes));
    if (aiStatus.autoPublishTimezoneOffsetMinutes !== undefined) {
      setTzOffsetMinutes(Number(aiStatus.autoPublishTimezoneOffsetMinutes) || 0);
    }
    if (
      aiStatus.autoPublishContentType === 'STANDARD_ARTICLE' ||
      aiStatus.autoPublishContentType === 'QA_FAQ_BLOG' ||
      aiStatus.autoPublishContentType === 'MIXED_ROTATION'
    ) {
      setContentType(aiStatus.autoPublishContentType);
    }
    if (aiStatus.autoPublishTopics) setTopicsText(String(aiStatus.autoPublishTopics));
  }, [aiStatus]);

  const loadScheduledJobs = async () => {
    setLoadingJobs(true);
    try {
      const res = await api.get('/cms/admin/blogs/scheduled');
      if (Array.isArray(res.data?.jobs)) {
        setJobs(res.data.jobs);
      }
    } catch {
      // ignore transient load failure
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    loadScheduledJobs();
  }, []);

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      const res = await api.post('/cms/admin/ai-config', {
        autoPublishEnabled: enabled,
        autoPublishScheduleMode: scheduleMode,
        autoPublishIntervalMinutes: Math.max(5, Math.min(10080, Number(intervalMinutes) || 60)),
        autoPublishDailyTimes: dailyTimes,
        autoPublishTimezoneOffsetMinutes: tzOffsetMinutes,
        autoPublishContentType: contentType,
        autoPublishTopics: topicsText,
      });
      if (res.data?.success && res.data?.status) {
        onStatusUpdated(res.data.status);
        onFeedback?.(
          enabled
            ? scheduleMode === 'INTERVAL'
              ? `Auto-posting saved! Publishing every ${intervalMinutes >= 60 && intervalMinutes % 60 === 0 ? `${intervalMinutes / 60} hour(s)` : `${intervalMinutes} min`}.`
              : `Auto-posting saved! Publishing daily at ${res.data.status.autoPublishDailyTimes}.`
            : 'Recurring auto-posting paused.',
          'success'
        );
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to save auto-post schedule.'), 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handlePublishNextNow = async () => {
    setTriggeringNow(true);
    try {
      const res = await api.post('/cms/admin/blogs/auto-publish-fresh', {}, { timeout: 90000 });
      if (res.data?.success) {
        onFeedback?.(
          res.data.message || `Published fresh post for "${res.data.topic || 'next topic'}" right now!`,
          'success'
        );
        onPublishedNewPost();
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to publish immediately.'), 'error');
    } finally {
      setTriggeringNow(false);
    }
  };

  const handleCreateScheduledJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJobTopic.trim()) {
      onFeedback?.('Enter a topic or question to schedule.', 'error');
      return;
    }
    setCreatingJob(true);
    try {
      const isoTime = new Date(newJobDateTime).toISOString();
      const res = await api.post('/cms/admin/blogs/scheduled', {
        topic: newJobTopic.trim(),
        contentType: newJobType,
        customPrompt: newJobPrompt.trim() || undefined,
        scheduledFor: isoTime,
      });
      if (res.data?.success) {
        onFeedback?.(res.data.message || 'Scheduled post added to queue!', 'success');
        setNewJobTopic('');
        setNewJobPrompt('');
        setNewJobDateTime(getDefaultLocalDateTimePlus(120));
        await loadScheduledJobs();
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to schedule post.'), 'error');
    } finally {
      setCreatingJob(false);
    }
  };

  const handleRunJobNow = async (jobId: string) => {
    setRunningJobId(jobId);
    try {
      const res = await api.post(`/cms/admin/blogs/scheduled/${jobId}/run-now`, {}, { timeout: 90000 });
      if (res.data?.success) {
        onFeedback?.(res.data.message || 'Scheduled post published live!', 'success');
        await loadScheduledJobs();
        onPublishedNewPost();
      }
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to publish scheduled job.'), 'error');
      await loadScheduledJobs();
    } finally {
      setRunningJobId(null);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      await api.delete(`/cms/admin/blogs/scheduled/${jobId}`);
      onFeedback?.('Scheduled post cancelled.', 'success');
      await loadScheduledJobs();
    } catch (err: any) {
      onFeedback?.(extractErrorMessage(err, 'Failed to cancel scheduled job.'), 'error');
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-slate-950/95 border border-amber-500/35 space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5 shrink-0" /> Flexible Auto-Post Engine (1-Min Precision Cron)
          </div>
          <h3 className="text-base sm:text-lg font-black text-white">
            Automated Blog Posting Schedule &amp; Custom Date/Time Queue
          </h3>
          <p className="text-xs text-slate-400 max-w-3xl">
            Auto-publish blogs on ANY topic every 15 min, 30 min, 1 hour, custom intervals, or exact daily clock times—and schedule individual future posts for any date and time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={triggeringNow}
            onClick={handlePublishNextNow}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50 whitespace-nowrap"
          >
            {triggeringNow ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Rocket className="w-3.5 h-3.5 shrink-0" />}
            <span>Publish Next Topic Anytime (Now)</span>
          </button>
        </div>
      </div>

      {/* SECTION A: RECURRING AUTO-POST SCHEDULE */}
      <form onSubmit={handleSaveSchedule} className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-emerald-500"
            />
            <span className="font-black text-sm text-white">
              Enable Recurring Autonomous Auto-Posting
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {aiStatus?.lastAutoPublishAt && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
                Last Run: <strong className="text-slate-200">{new Date(aiStatus.lastAutoPublishAt).toLocaleString()}</strong>
              </span>
            )}
            {enabled && aiStatus?.nextScheduledPublishAt && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                Next Auto-Post: {new Date(aiStatus.nextScheduledPublishAt).toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Schedule Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScheduleMode('INTERVAL')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  scheduleMode === 'INTERVAL'
                    ? 'bg-amber-600/20 border-amber-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-black text-xs">Recurring Interval</div>
                <div className="text-[10px] opacity-80">Every 15m, 30m, 1h, or custom</div>
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode('DAILY_TIMES')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  scheduleMode === 'DAILY_TIMES'
                    ? 'bg-amber-600/20 border-amber-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-black text-xs">Specific Daily Times</div>
                <div className="text-[10px] opacity-80">e.g. 09:00, 14:30, 20:00</div>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Auto-Post Blog Format
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'STANDARD_ARTICLE', title: 'Research Articles', desc: 'News, quotes & analysis' },
                { id: 'QA_FAQ_BLOG', title: 'AI Q&A / FAQ Blogs', desc: 'Multi-FAQ SEO guides' },
                { id: 'MIXED_ROTATION', title: 'Mixed Rotation', desc: 'Alternates Articles & FAQs' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setContentType(opt.id as any)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    contentType === opt.id
                      ? 'bg-sky-600/20 border-sky-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold text-xs">{opt.title}</div>
                  <div className="text-[10px] opacity-80">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cadence Controls */}
        {scheduleMode === 'INTERVAL' ? (
          <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">
                Quick Interval Presets (Click &ldquo;Every 1 Hour&rdquo; or any cadence):
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Custom (minutes):</span>
                <input
                  type="number"
                  min={5}
                  max={10080}
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(Math.max(5, Number(e.target.value) || 60))}
                  className="w-24 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {INTERVAL_PRESETS.map((p) => (
                <button
                  key={p.minutes}
                  type="button"
                  onClick={() => setIntervalMinutes(p.minutes)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                    intervalMinutes === p.minutes
                      ? 'bg-amber-600 text-white border-amber-500 shadow'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="md:col-span-7">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Exact Daily Publish Times (24-hour HH:MM, comma-separated)
              </label>
              <input
                type="text"
                value={dailyTimes}
                onChange={(e) => setDailyTimes(e.target.value)}
                placeholder="09:00, 14:30, 20:00"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Schedule Timezone
              </label>
              <select
                value={tzOffsetMinutes}
                onChange={(e) => setTzOffsetMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              >
                {TIMEZONE_PRESETS.map((tz) => (
                  <option key={tz.label} value={tz.offset}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Watchlist Topics */}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 mb-1">
            Rotating Auto-Post Topics (ANY topics/industries, comma-separated — rotates without consecutive repeats)
          </label>
          <input
            type="text"
            value={topicsText}
            onChange={(e) => setTopicsText(e.target.value)}
            placeholder="Apple Inc., NVDA, Bitcoin, Avora Bank P2P Escrow, Dubai Real Estate, Gold"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSchedule}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {savingSchedule ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Auto-Post Schedule</span>
          </button>
        </div>
      </form>

      {/* SECTION B: SCHEDULE ONE-TIME POST FOR ANY EXACT FUTURE DATE & TIME */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              <span>Schedule Specific Posts for Any Future Date &amp; Time</span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Queue any topic or Q&amp;A blog to auto-publish automatically at an exact date and minute.
            </p>
          </div>
          <button
            type="button"
            onClick={loadScheduledJobs}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loadingJobs ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        <form onSubmit={handleCreateScheduledJob} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Topic or Question</label>
            <input
              type="text"
              required
              value={newJobTopic}
              onChange={(e) => setNewJobTopic(e.target.value)}
              placeholder="e.g. Dubai Real Estate Investing or Avora Bank Fees"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Content Type</label>
            <select
              value={newJobType}
              onChange={(e) => setNewJobType(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
            >
              <option value="QA_FAQ_BLOG">Multi-FAQ SEO Blog</option>
              <option value="SHORT_SEO_QA">Short Q&amp;A SEO Post</option>
              <option value="STANDARD_ARTICLE">Standard Research Article</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Publish Date &amp; Time</label>
            <input
              type="datetime-local"
              required
              value={newJobDateTime}
              onChange={(e) => setNewJobDateTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={creatingJob}
              className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {creatingJob ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Schedule</span>
            </button>
          </div>
        </form>

        {/* Queue List */}
        {jobs.length > 0 && (
          <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950">
            <table className="w-full text-left text-[11px] text-slate-300">
              <thead className="bg-slate-900 border-b border-slate-800 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 px-3">Topic</th>
                  <th className="py-2 px-3">Format</th>
                  <th className="py-2 px-3">Scheduled For</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {jobs.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 px-3 font-bold text-white">{j.topic}</td>
                    <td className="py-2.5 px-3 font-mono text-sky-300">{j.contentType}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {new Date(j.scheduledFor).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          j.status === 'PUBLISHED'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : j.status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-300'
                            : j.status === 'FAILED'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {j.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                      {j.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            disabled={runningJobId === j.id}
                            onClick={() => handleRunJobNow(j.id)}
                            className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            {runningJobId === j.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                            <span>Run Now</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelJob(j.id)}
                            className="px-2 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-600 text-rose-300 hover:text-white font-bold cursor-pointer"
                            title="Cancel scheduled post"
                          >
                            <Trash2 className="w-3 h-3 inline" />
                          </button>
                        </>
                      )}
                      {j.status === 'PUBLISHED' && j.publishedSlug && (
                        <Link
                          href={`/announcements/${j.publishedSlug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-bold"
                        >
                          <span>View Post</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
