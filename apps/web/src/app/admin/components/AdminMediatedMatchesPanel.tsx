'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Users,
  Calendar,
  Mail,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  Plus,
  ExternalLink,
  FileText,
  X,
  Send,
  Edit3,
  Video,
  Building2,
  Briefcase,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { api, extractErrorMessage, resolveMediaUrl } from '../../../lib/api';
import PaginationControls from '../../../components/PaginationControls';
import { STARTUP_CATEGORIES, formatDealTypeLabel } from '../../../lib/startupCategories';

interface AdminMediatedMatchesPanelProps {
  onFeedback: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
}

const MATCH_STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  PENDING: {
    label: 'Pending',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  CONTACTED: {
    label: 'Contacted',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  MEETING_SCHEDULED: {
    label: 'Meeting Scheduled',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  },
  IN_DISCUSSION: {
    label: 'In Discussion',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  },
  SUCCESSFUL: {
    label: 'Successful',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  CLOSED: {
    label: 'Closed',
    badgeClass: 'bg-slate-700/60 text-slate-300 border-slate-600/50',
  },
};

export default function AdminMediatedMatchesPanel({ onFeedback }: AdminMediatedMatchesPanelProps) {
  const [subMode, setSubMode] = useState<'PIPELINE' | 'SUGGESTIONS'>('PIPELINE');
  const [matches, setMatches] = useState<any[]>([]);
  const [matchesTotal, setMatchesTotal] = useState(0);
  const [matchesPage, setMatchesPage] = useState(1);
  const [matchesPageSize, setMatchesPageSize] = useState(20);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [sugTotal, setSugTotal] = useState(0);
  const [sugPage, setSugPage] = useState(1);
  const [sugPageSize, setSugPageSize] = useState(20);
  const [investorProfiles, setInvestorProfiles] = useState<any[]>([]);
  const [startupProfiles, setStartupProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dealTypeFilter, setDealTypeFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedInvFilter, setSelectedInvFilter] = useState('ALL');

  // Create Manual Match Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    investorOpportunityId: '',
    startupRef: '', // "SL:<id>" or "SO:<id>"
    proposedAmount: '',
    initiatorDirection: 'ADMIN_CURATED' as 'ADMIN_CURATED' | 'INVESTOR_TO_STARTUP' | 'STARTUP_TO_INVESTOR',
    internalNotes: '',
    sharedSummary: '',
    meetingScheduledAt: '',
    meetingMode: 'VIDEO_CALL',
    meetingLink: '',
    meetingAgenda: '',
    notifyPartiesNow: true,
  });

  // Manage Match & Schedule Meeting Modal
  const [editMatch, setEditMatch] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    status: 'PENDING',
    proposedAmount: '',
    internalNotes: '',
    sharedSummary: '',
    meetingScheduledAt: '',
    meetingMode: 'VIDEO_CALL',
    meetingLink: '',
    meetingAgenda: '',
    meetingNotes: '',
    notifyParties: false,
  });

  // Contact Parties Modal
  const [contactMatch, setContactMatch] = useState<any | null>(null);
  const [contactForm, setContactForm] = useState({
    recipients: 'BOTH' as 'BOTH' | 'INVESTOR' | 'STARTUP',
    subject: '',
    message: '',
    includeMeetingDetails: true,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setMatchesPage(1);
      setSugPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([
        api.get('/admin/dealflow/matches', {
          params: {
            status: statusFilter,
            dealType: dealTypeFilter,
            category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
            search: debouncedSearch || undefined,
            page: matchesPage,
            limit: matchesPageSize,
          },
        }),
        api.get('/admin/dealflow/match-suggestions', {
          params: {
            dealType: dealTypeFilter,
            category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
            investorOpportunityId: selectedInvFilter,
            search: debouncedSearch || undefined,
            page: sugPage,
            limit: sugPageSize,
          },
        }),
      ]);
      if (mRes.data?.success) {
        setMatches(mRes.data.data || []);
        setMatchesTotal(Number(mRes.data?.meta?.total ?? mRes.data?.total ?? (mRes.data.data || []).length));
        setCounts(mRes.data.counts || {});
      }
      if (sRes.data?.success && sRes.data?.data) {
        setSuggestions(sRes.data.data.suggestions || []);
        setSugTotal(Number(sRes.data?.meta?.total ?? sRes.data.data.total ?? (sRes.data.data.suggestions || []).length));
        setInvestorProfiles(sRes.data.data.investorProfiles || []);
        setStartupProfiles(sRes.data.data.startupProfiles || []);
      }
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to load mediated matches.'), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter, dealTypeFilter, categoryFilter, selectedInvFilter, debouncedSearch, matchesPage, matchesPageSize, sugPage, sugPageSize]);

  const handleQuickCreateFromSuggestion = async (s: any) => {
    setBusyId(s.suggestionKey);
    try {
      const res = await api.post('/admin/dealflow/matches', {
        investorOpportunityId: s.investor.opportunityId,
        investorUserId: s.investor.userId,
        startupListingId: s.startup.startupListingId || undefined,
        startupOpportunityId: s.startup.startupOpportunityId || undefined,
        startupUserId: s.startup.userId || undefined,
        initiatorDirection: 'ADMIN_CURATED',
        dealType: s.dealType,
        proposedAmount: s.suggestedAmount || undefined,
        internalNotes: `Auto-identified match (${s.score}%): ${(s.reasons || []).join('; ')}`,
        sharedSummary: `Avora Bank Mediation Desk has identified a strong alignment between ${s.investor.title} and ${s.startup.companyName} (${s.startup.industry}).`,
        notifyPartiesNow: false,
      });
      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'Mediated match created!', type: 'success' });
        setSubMode('PIPELINE');
        await loadAll();
      }
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to create match.'), type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleManualCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.investorOpportunityId || !createForm.startupRef) {
      onFeedback({ text: 'Please select both an Investor/Lender profile and a Startup profile.', type: 'error' });
      return;
    }
    const [prefix, stId] = createForm.startupRef.split(':');
    setBusyId('create-manual');
    try {
      const res = await api.post('/admin/dealflow/matches', {
        investorOpportunityId: createForm.investorOpportunityId,
        startupListingId: prefix === 'SL' ? stId : undefined,
        startupOpportunityId: prefix === 'SO' ? stId : undefined,
        initiatorDirection: createForm.initiatorDirection,
        proposedAmount: createForm.proposedAmount ? Number(createForm.proposedAmount) : undefined,
        internalNotes: createForm.internalNotes || undefined,
        sharedSummary: createForm.sharedSummary || undefined,
        meetingScheduledAt: createForm.meetingScheduledAt || undefined,
        meetingMode: createForm.meetingMode || undefined,
        meetingLink: createForm.meetingLink || undefined,
        meetingAgenda: createForm.meetingAgenda || undefined,
        notifyPartiesNow: createForm.notifyPartiesNow,
      });
      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'Mediated match created.', type: 'success' });
        setCreateModalOpen(false);
        setSubMode('PIPELINE');
        await loadAll();
      }
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to create match.'), type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (m: any) => {
    setEditMatch(m);
    const isoLocal = m.meetingScheduledAt
      ? new Date(new Date(m.meetingScheduledAt).getTime() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : '';
    setEditForm({
      status: m.status || 'PENDING',
      proposedAmount: m.proposedAmount ? String(m.proposedAmount) : '',
      internalNotes: m.internalNotes || '',
      sharedSummary: m.sharedSummary || '',
      meetingScheduledAt: isoLocal,
      meetingMode: m.meetingMode || 'VIDEO_CALL',
      meetingLink: m.meetingLink || '',
      meetingAgenda: m.meetingAgenda || '',
      meetingNotes: m.meetingNotes || '',
      notifyParties: false,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMatch) return;
    setBusyId(editMatch.id);
    try {
      const res = await api.patch(`/admin/dealflow/matches/${editMatch.id}`, {
        status: editForm.status,
        proposedAmount: editForm.proposedAmount ? Number(editForm.proposedAmount) : null,
        internalNotes: editForm.internalNotes,
        sharedSummary: editForm.sharedSummary,
        meetingScheduledAt: editForm.meetingScheduledAt ? new Date(editForm.meetingScheduledAt).toISOString() : null,
        meetingMode: editForm.meetingMode || null,
        meetingLink: editForm.meetingLink || null,
        meetingAgenda: editForm.meetingAgenda || null,
        meetingNotes: editForm.meetingNotes || null,
        notifyParties: editForm.notifyParties,
      });
      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'Match updated successfully.', type: 'success' });
        setEditMatch(null);
        await loadAll();
      }
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to update match.'), type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const openContactModal = (m: any) => {
    setContactMatch(m);
    setContactForm({
      recipients: 'BOTH',
      subject: m.meetingScheduledAt
        ? `Avora Mediation Meeting Invite — ${m.startup?.companyName} (${m.matchCode})`
        : `Avora Mediation Introduction — ${m.startup?.companyName} (${m.matchCode})`,
      message:
        m.sharedSummary ||
        `Hello,\n\nAvora Bank Venture & Lending Mediation Desk has reviewed both profiles and identified a strong fit between ${m.investor?.name} and ${m.startup?.companyName}. Please confirm your availability so our desk can finalize the introduction meeting.`,
      includeMeetingDetails: Boolean(m.meetingScheduledAt),
    });
  };

  const handleSendContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactMatch) return;
    setBusyId(`contact-${contactMatch.id}`);
    try {
      const res = await api.post(`/admin/dealflow/matches/${contactMatch.id}/contact`, contactForm);
      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'Parties contacted successfully.', type: 'success' });
        setContactMatch(null);
        await loadAll();
      }
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to contact match parties.'), type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Pipeline Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
        {[
          { key: 'ALL', label: 'Total Matches', val: counts.TOTAL || 0, color: 'text-white border-slate-800' },
          { key: 'PENDING', label: 'Pending', val: counts.PENDING || 0, color: 'text-amber-400 border-amber-500/30' },
          { key: 'CONTACTED', label: 'Contacted', val: counts.CONTACTED || 0, color: 'text-sky-400 border-sky-500/30' },
          {
            key: 'MEETING_SCHEDULED',
            label: 'Meetings Scheduled',
            val: (counts.MEETING_SCHEDULED || 0) + (counts.IN_DISCUSSION || 0),
            color: 'text-indigo-400 border-indigo-500/30',
          },
          {
            key: 'SUCCESSFUL',
            label: 'Successful / Done',
            val: (counts.SUCCESSFUL || 0) + (counts.COMPLETED || 0),
            color: 'text-emerald-400 border-emerald-500/30',
          },
          {
            key: 'REJECTED',
            label: 'Rejected / Closed',
            val: (counts.REJECTED || 0) + (counts.CLOSED || 0),
            color: 'text-rose-400 border-rose-500/30',
          },
        ].map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => {
              setSubMode('PIPELINE');
              setStatusFilter(k.key);
            }}
            className={`p-3.5 rounded-2xl bg-slate-900 border text-left transition-all cursor-pointer ${k.color} ${
              subMode === 'PIPELINE' && statusFilter === k.key ? 'ring-2 ring-indigo-500/50' : ''
            }`}
          >
            <div className="text-[10px] uppercase font-mono text-slate-400 font-bold">{k.label}</div>
            <div className="text-xl font-black font-mono mt-0.5">{k.val}</div>
          </button>
        ))}
      </div>

      {/* Mode Switcher + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/70 p-4 rounded-3xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubMode('PIPELINE')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              subMode === 'PIPELINE' ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Active Mediated Matches ({matchesTotal})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('SUGGESTIONS')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              subMode === 'SUGGESTIONS' ? 'bg-indigo-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Smart Match Finder ({sugTotal} Potential Pairs)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Manual Match</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-slate-900/50 p-3.5 rounded-2xl border border-slate-800 text-xs">
        <div className="relative sm:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadAll()}
            placeholder="Search match code, startup name, investor email, category..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
          />
        </div>

        {subMode === 'PIPELINE' ? (
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setMatchesPage(1); }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-semibold outline-none"
          >
            <option value="ALL">All Match Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONTACTED">Contacted</option>
            <option value="MEETING_SCHEDULED">Meeting Scheduled</option>
            <option value="IN_DISCUSSION">In Discussion</option>
            <option value="COMPLETED">Completed</option>
            <option value="SUCCESSFUL">Successful</option>
            <option value="REJECTED">Rejected</option>
            <option value="CLOSED">Closed</option>
          </select>
        ) : (
          <select
            value={selectedInvFilter}
            onChange={(e) => { setSelectedInvFilter(e.target.value); setSugPage(1); }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-semibold outline-none"
          >
            <option value="ALL">All Investor/Lender Profiles ({investorProfiles.length})</option>
            {investorProfiles.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.name} — {inv.title.slice(0, 32)}
              </option>
            ))}
          </select>
        )}

        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setMatchesPage(1); setSugPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-semibold outline-none"
        >
          <option value="ALL">All Startup Categories</option>
          {STARTUP_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={dealTypeFilter}
          onChange={(e) => { setDealTypeFilter(e.target.value); setMatchesPage(1); setSugPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-semibold outline-none"
        >
          <option value="ALL">All Funding Types</option>
          <option value="EQUITY_INVESTMENT">Equity Investment</option>
          <option value="DEBT_LOAN">Loan / Debt</option>
          <option value="HYBRID_OTHER">Hybrid / Other</option>
        </select>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
          <span>Loading mediated matchmaking pipeline...</span>
        </div>
      ) : subMode === 'SUGGESTIONS' ? (
        /* SMART MATCH SUGGESTIONS LIST */
        suggestions.length === 0 ? (
          <div className="p-10 rounded-3xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-2 text-xs text-slate-400">
            <Sparkles className="w-7 h-7 text-slate-500 mx-auto" />
            <p className="font-bold text-slate-200">No Unmatched Potential Pairs Found</p>
            <p>
              Once Investor/Lender capital mandates (<code className="text-emerald-300">OFFERING_CAPITAL</code>) and Startup profiles exist, Avora automatically ranks compatible pairs here. You can also click <strong>Create Manual Match</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {suggestions.map((s) => (
              <div
                key={s.suggestionKey}
                className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-indigo-500/40 transition-all space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono font-black text-[11px]">
                      {s.score}% Compatibility
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 font-bold text-[10px]">
                      {formatDealTypeLabel(s.dealType)}
                    </span>
                    {s.suggestedAmount > 0 && (
                      <span className="font-mono text-emerald-400 font-bold">
                        Est. Ticket: ${Number(s.suggestedAmount).toLocaleString()} USD
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === s.suggestionKey}
                    onClick={() => handleQuickCreateFromSuggestion(s)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {busyId === s.suggestionKey ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Create Mediated Match</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-indigo-400 flex items-center gap-1">
                      <Briefcase className="w-3 h-3" /> Investor / Lender Profile
                    </div>
                    <div className="font-bold text-white">{s.investor.title}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.investor.name} ({s.investor.email}) • KYC: {s.investor.kycStatus}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400">
                      Budget: ${Number(s.investor.budget).toLocaleString()} • {s.investor.country}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(s.investor.categories || [s.investor.industry]).filter(Boolean).map((cat: string) => (
                        <span key={cat} className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px] font-bold">
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-amber-400 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Startup Profile ({s.startup.source === 'STARTUP_LISTING' ? 'Full Startup Listing' : 'Funding Request'})
                    </div>
                    <div className="font-bold text-white">{s.startup.companyName}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.startup.founderName} {s.startup.founderEmail ? `(${s.startup.founderEmail})` : ''} • {s.startup.stage}
                    </div>
                    <div className="text-[11px] font-mono text-amber-300">
                      Target: ${Number(s.startup.fundingTarget).toLocaleString()} • {s.startup.country}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(s.startup.categories || [s.startup.industry]).filter(Boolean).map((cat: string) => (
                        <span key={cat} className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {Array.isArray(s.reasons) && s.reasons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.reasons.map((r: string, i: number) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 text-[10px] font-semibold"
                      >
                        ✓ {r}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sugTotal > 0 && (
              <PaginationControls
                currentPage={sugPage}
                totalItems={sugTotal}
                pageSize={sugPageSize}
                onPageChange={setSugPage}
                onPageSizeChange={(s) => {
                  setSugPageSize(s);
                  setSugPage(1);
                }}
                pageSizeOptions={[10, 20, 50]}
                itemLabel="suggested pairs"
                theme="dark"
              />
            )}
          </div>
        )
      ) : matches.length === 0 ? (
        <div className="p-10 rounded-3xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-2 text-xs text-slate-400">
          <Users className="w-7 h-7 text-slate-500 mx-auto" />
          <p className="font-bold text-slate-200">No Mediated Matches in This View</p>
          <p>
            Switch to <strong>Smart Match Finder</strong> to review suggested pairs or click <strong>Create Manual Match</strong> to link an Investor/Lender with a Startup.
          </p>
        </div>
      ) : (
        /* ACTIVE MEDIATED MATCHES PIPELINE */
        <div className="space-y-4">
          {matches.map((m) => {
            const stMeta = MATCH_STATUS_META[m.status] || MATCH_STATUS_META.PENDING;
            return (
              <div
                key={m.id}
                className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 text-xs"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-black text-white text-sm">{m.matchCode}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${stMeta.badgeClass}`}>
                      {stMeta.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 font-bold text-[10px]">
                      {m.dealType === 'DEBT_LOAN' ? 'Loan / Debt' : 'Equity'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 font-mono font-bold text-[10px]">
                      {m.matchScore}% Fit
                    </span>
                    {m.proposedAmount && (
                      <span className="font-mono font-bold text-emerald-400">
                        ${Number(m.proposedAmount).toLocaleString()} {m.currency}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openContactModal(m)}
                      className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/30 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Contact Parties</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Schedule Meeting / Update Status</span>
                    </button>
                  </div>
                </div>

                {/* Two-Sided Profile Comparison */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-indigo-400 flex items-center justify-between">
                      <span>Investor / Lender Side</span>
                      {m.contactedInvestorAt && (
                        <span className="text-emerald-400 font-mono">
                          Contacted {new Date(m.contactedInvestorAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <div className="font-black text-white text-sm">{m.investor?.name}</div>
                    <div className="text-[11px] text-slate-300 font-mono">
                      {m.investor?.email} {m.investor?.phone ? `• ${m.investor.phone}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Mandate: <strong className="text-slate-200">{m.investor?.opportunityTitle}</strong>
                    </div>
                    <div className="text-[11px] text-emerald-400 font-mono">
                      Budget: ${Number(m.investor?.budget || 0).toLocaleString()} • {m.investor?.industry || 'Multi-Sector'} • {m.investor?.country}
                      {m.investor?.tenureMonths ? ` • ${m.investor.tenureMonths}m` : ''}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-amber-400 flex items-center justify-between">
                      <span>Startup / Borrower Side</span>
                      {m.contactedStartupAt && (
                        <span className="text-emerald-400 font-mono">
                          Contacted {new Date(m.contactedStartupAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <div className="font-black text-white text-sm">{m.startup?.companyName}</div>
                    <div className="text-[11px] text-slate-300 font-mono">
                      {m.startup?.founderName} ({m.startup?.founderEmail || 'Internal Listing'})
                    </div>
                    <div className="text-[11px] text-amber-300 font-mono">
                      Target: ${Number(m.startup?.fundingTarget || 0).toLocaleString()} • {m.startup?.industry} • {m.startup?.stage || 'Seed'} • {m.startup?.country}
                    </div>
                    {Array.isArray(m.startup?.documents) && m.startup.documents.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.startup.documents.slice(0, 4).map((doc: any, idx: number) => (
                          <a
                            key={idx}
                            href={resolveMediaUrl(doc.url || doc.documentUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] font-bold"
                          >
                            <FileText className="w-3 h-3" />
                            <span>{doc.title || `Document #${idx + 1}`}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Meeting Details Banner */}
                {m.meetingScheduledAt && (
                  <div className="p-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-black text-indigo-300 flex items-center gap-1.5">
                        <Video className="w-4 h-4" />
                        <span>Facilitated Meeting Scheduled ({m.meetingMode || 'VIDEO_CALL'})</span>
                      </div>
                      <div className="font-mono text-white text-xs">
                        {new Date(m.meetingScheduledAt).toLocaleString()}
                      </div>
                      {m.meetingAgenda && (
                        <div className="text-[11px] text-slate-300">Agenda: {m.meetingAgenda}</div>
                      )}
                      {m.meetingNotes && (
                        <div className="text-[11px] text-emerald-300">Outcome / Notes: {m.meetingNotes}</div>
                      )}
                    </div>
                    {m.meetingLink && (
                      <a
                        href={m.meetingLink.startsWith('http') ? m.meetingLink : `https://${m.meetingLink}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Open Meeting Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                {/* Internal Notes & Activity Log */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Admin Internal Notes</div>
                    <p className="text-slate-300 whitespace-pre-wrap">
                      {m.internalNotes || 'No internal mediation notes added yet.'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Mediation Timeline ({Array.isArray(m.activityLog) ? m.activityLog.length : 0})
                    </div>
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {(Array.isArray(m.activityLog) ? m.activityLog : []).slice(-4).map((ev: any, i: number) => (
                        <div key={i} className="text-slate-400">
                          <span className="font-mono text-[10px] text-slate-500">
                            {new Date(ev.at).toLocaleDateString()}:
                          </span>{' '}
                          <span className="text-slate-200">{ev.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {matchesTotal > 0 && (
            <PaginationControls
              currentPage={matchesPage}
              totalItems={matchesTotal}
              pageSize={matchesPageSize}
              onPageChange={setMatchesPage}
              onPageSizeChange={(s) => {
                setMatchesPageSize(s);
                setMatchesPage(1);
              }}
              pageSizeOptions={[10, 20, 50]}
              itemLabel="mediated matches"
              theme="dark"
            />
          )}
        </div>
      )}

      {/* MODAL 1: CREATE MANUAL MEDIATED MATCH */}
      {createModalOpen && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleManualCreateSubmit}
            className="bg-slate-950 border border-slate-800 rounded-3xl p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto space-y-4 text-xs text-white"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="font-black text-base">Create Mediated Startup–Investor/Lender Match</h4>
              <button type="button" onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">1. Select Investor / Lender Requirement *</label>
              <select
                required
                value={createForm.investorOpportunityId}
                onChange={(e) => setCreateForm({ ...createForm, investorOpportunityId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white"
              >
                <option value="">— Choose Investor / Lender Mandate —</option>
                {investorProfiles.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    [{inv.dealType === 'DEBT_LOAN' ? 'LOAN' : 'EQUITY'}] {inv.name} — {inv.title} (${Number(inv.targetAmount).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">2. Select Startup Profile / Funding Requirement *</label>
              <select
                required
                value={createForm.startupRef}
                onChange={(e) => setCreateForm({ ...createForm, startupRef: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white"
              >
                <option value="">— Choose Startup Profile —</option>
                {startupProfiles.map((st) => (
                  <option key={`${st.source}:${st.id}`} value={`${st.source === 'STARTUP_LISTING' ? 'SL' : 'SO'}:${st.id}`}>
                    [{st.source === 'STARTUP_LISTING' ? 'STARTUP LISTING' : 'SEEKING POST'}] {st.companyName} — ${Number(st.fundingTarget).toLocaleString()} ({st.industry})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-400 mb-1">Proposed / Target Deal Size (USD)</label>
                <input
                  type="number"
                  min="1"
                  value={createForm.proposedAmount}
                  onChange={(e) => setCreateForm({ ...createForm, proposedAmount: e.target.value })}
                  placeholder="Optional (auto from profile)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-400 mb-1">Optional Meeting Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={createForm.meetingScheduledAt}
                  onChange={(e) => setCreateForm({ ...createForm, meetingScheduledAt: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
              </div>
            </div>

            {createForm.meetingScheduledAt && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-400 mb-1">Meeting Link / Venue</label>
                  <input
                    type="text"
                    value={createForm.meetingLink}
                    onChange={(e) => setCreateForm({ ...createForm, meetingLink: e.target.value })}
                    placeholder="https://meet.google.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-400 mb-1">Meeting Agenda</label>
                  <input
                    type="text"
                    value={createForm.meetingAgenda}
                    onChange={(e) => setCreateForm({ ...createForm, meetingAgenda: e.target.value })}
                    placeholder="Intro call, financials & term sheet review"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-400 mb-1">Shared Facilitation Summary (Visible to Both Parties)</label>
              <textarea
                rows={2}
                value={createForm.sharedSummary}
                onChange={(e) => setCreateForm({ ...createForm, sharedSummary: e.target.value })}
                placeholder="Summary of why Avora matched these two parties and proposed next steps..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Admin Internal Notes (Private — Never Shown to Users)</label>
              <textarea
                rows={2}
                value={createForm.internalNotes}
                onChange={(e) => setCreateForm({ ...createForm, internalNotes: e.target.value })}
                placeholder="Internal screening, due diligence, or follow-up notes..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={createForm.notifyPartiesNow}
                onChange={(e) => setCreateForm({ ...createForm, notifyPartiesNow: e.target.checked })}
                className="rounded"
              />
              <span>Immediately email &amp; send in-app notification to both parties</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'create-manual'}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {busyId === 'create-manual' ? 'Creating...' : 'Create Match'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: SCHEDULE MEETING & UPDATE MATCH STATUS */}
      {editMatch && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-slate-950 border border-slate-800 rounded-3xl p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto space-y-4 text-xs text-white"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="font-black text-base">
                Manage Match &amp; Meeting — {editMatch.matchCode}
              </h4>
              <button type="button" onClick={() => setEditMatch(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-400 mb-1">Match Lifecycle Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                >
                  <option value="PENDING">Pending</option>
                  <option value="CONTACTED">Contacted</option>
                  <option value="MEETING_SCHEDULED">Meeting Scheduled</option>
                  <option value="IN_DISCUSSION">In Discussion</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="SUCCESSFUL">Successful</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-400 mb-1">Proposed Amount (USD)</label>
                <input
                  type="number"
                  value={editForm.proposedAmount}
                  onChange={(e) => setEditForm({ ...editForm, proposedAmount: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-500/30 space-y-3">
              <div className="font-black text-indigo-300 flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                <span>Meeting Schedule &amp; Recording</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Meeting Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={editForm.meetingScheduledAt}
                    onChange={(e) => setEditForm({ ...editForm, meetingScheduledAt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Meeting Mode</label>
                  <select
                    value={editForm.meetingMode}
                    onChange={(e) => setEditForm({ ...editForm, meetingMode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="VIDEO_CALL">Video Call (Zoom / Meet / Teams)</option>
                    <option value="PHONE_CALL">Phone Call</option>
                    <option value="IN_PERSON">In-Person Meeting</option>
                    <option value="AVORA_DESK">Avora Facilitated Desk Session</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Meeting URL / Venue</label>
                <input
                  type="text"
                  value={editForm.meetingLink}
                  onChange={(e) => setEditForm({ ...editForm, meetingLink: e.target.value })}
                  placeholder="https://meet.google.com/... or office location"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Meeting Agenda</label>
                <input
                  type="text"
                  value={editForm.meetingAgenda}
                  onChange={(e) => setEditForm({ ...editForm, meetingAgenda: e.target.value })}
                  placeholder="Pitch presentation, Q&A, valuation/loan terms discussion"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Post-Meeting Outcome &amp; Next Steps</label>
                <textarea
                  rows={2}
                  value={editForm.meetingNotes}
                  onChange={(e) => setEditForm({ ...editForm, meetingNotes: e.target.value })}
                  placeholder="Record meeting summary, due diligence requests, term sheet status..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Shared Facilitation Summary (Visible to Matched Parties)</label>
              <textarea
                rows={2}
                value={editForm.sharedSummary}
                onChange={(e) => setEditForm({ ...editForm, sharedSummary: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Admin Internal Notes (Private)</label>
              <textarea
                rows={2}
                value={editForm.internalNotes}
                onChange={(e) => setEditForm({ ...editForm, internalNotes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={editForm.notifyParties}
                onChange={(e) => setEditForm({ ...editForm, notifyParties: e.target.checked })}
                className="rounded"
              />
              <span>Notify both parties by email &amp; dashboard notification upon saving</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditMatch(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editMatch.id}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {busyId === editMatch.id ? 'Saving...' : 'Save Match & Meeting'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: CONTACT MATCHED PARTIES */}
      {contactMatch && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSendContact}
            className="bg-slate-950 border border-slate-800 rounded-3xl p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto overscroll-contain my-auto space-y-4 text-xs text-white"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="font-black text-base">Contact Matched Parties — {contactMatch.matchCode}</h4>
              <button type="button" onClick={() => setContactMatch(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Recipients</label>
              <select
                value={contactForm.recipients}
                onChange={(e) => setContactForm({ ...contactForm, recipients: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
              >
                <option value="BOTH">Both Investor/Lender &amp; Startup</option>
                <option value="INVESTOR">Investor / Lender Only ({contactMatch.investor?.email})</option>
                <option value="STARTUP">Startup Only ({contactMatch.startup?.founderEmail || contactMatch.startup?.companyName})</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Subject *</label>
              <input
                type="text"
                required
                value={contactForm.subject}
                onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-400 mb-1">Message *</label>
              <textarea
                rows={4}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            {contactMatch.meetingScheduledAt && (
              <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                <input
                  type="checkbox"
                  checked={contactForm.includeMeetingDetails}
                  onChange={(e) => setContactForm({ ...contactForm, includeMeetingDetails: e.target.checked })}
                  className="rounded"
                />
                <span>Include scheduled meeting date, mode, link, and agenda in notification</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setContactMatch(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === `contact-${contactMatch.id}`}
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{busyId === `contact-${contactMatch.id}` ? 'Sending...' : 'Send Notification & Email'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
