'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useWalletBalance, notifyBalanceUpdated } from '../../context/WalletBalanceContext';
import { AvailableBalanceBanner } from '../../components/AvailableBalanceBanner';
import { api, extractErrorMessage, resolveMediaUrl } from '../../lib/api';
import { useScrollToTopOnChange } from '../../lib/scrollUtils';
import InvestorPortfolioTrackingPanel from '../../components/InvestorPortfolioTrackingPanel';
import {
  TrendingUp,
  ShieldCheck,
  Building2,
  Globe,
  Coins,
  Search,
  Filter,
  ArrowRight,
  Clock,
  Users,
  CheckCircle2,
  AlertCircle,
  PlusCircle,
  Sparkles,
  DollarSign,
  FileText,
  Percent,
  X,
  Send,
  Bookmark,
  Check,
  Award,
  ExternalLink,
  Mail,
  Phone,
  MessageSquare,
  Briefcase,
  Rocket,
} from 'lucide-react';
import { SearchableCountrySelect } from '../../components/SearchableCountrySelect';
import { InvestmentInfoTip } from '../../components/InvestmentInfoTip';
import PaginationControls, { usePagination } from '../../components/PaginationControls';
import VentureDealflowSection from '../../components/VentureDealflowSection';
import { STARTUP_CATEGORIES } from '../../lib/startupCategories';

const stripMarkdownText = (raw?: string): string => {
  if (!raw) return '';
  return raw
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '• ')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{2,}/g, ' — ')
    .replace(/\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

const renderInlineBold = (line: string): React.ReactNode => {
  const parts = line.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

function FormattedMarkdownContent({ content }: { content?: string }) {
  if (!content) return null;
  const blocks = content.split(/\r?\n/);
  return (
    <div className="space-y-2 text-slate-700 dark:text-slate-300 leading-relaxed">
      {blocks.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h5 key={idx} className="font-bold text-slate-900 dark:text-white text-xs pt-1">
              {renderInlineBold(line.replace(/^###\s+/, ''))}
            </h5>
          );
        }
        if (line.startsWith('## ') || line.startsWith('# ')) {
          return (
            <h4 key={idx} className="font-extrabold text-slate-900 dark:text-white text-sm pt-1">
              {renderInlineBold(line.replace(/^#{1,2}\s+/, ''))}
            </h4>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-500 font-bold mt-0.5">•</span>
              <span className="flex-1">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

interface PreviousFundingRound {
  roundName: string;
  fundingYear: string;
  stage: string;
  amountRaisedUsd: number;
  valuationUsd?: number;
  leadInvestors?: string;
  useOfFunds?: string;
  verificationBadge?: string;
}

interface YearlyTimelineEntry {
  year: string;
  headline: string;
  revenueUsd?: number;
  fundingRaisedUsd?: number;
  growthPct?: number;
  milestones?: string;
  productLaunches?: string;
  partnerships?: string;
  futurePlans?: string;
  verificationBadge?: string;
}

interface StartupVideoItem {
  title: string;
  category?: string;
  youtubeUrl: string;
  description?: string;
  verificationBadge?: string;
}

interface SupportingDocItem {
  title: string;
  category?: string;
  year?: string;
  url: string;
  uploadedAt?: string;
  verificationBadge?: string;
  summary?: string;
}

interface StartupItem {
  id: string;
  slug: string;
  companyName: string;
  tagline: string;
  logoUrl?: string;
  coverImageUrl?: string;
  country: string;
  countryCode: string;
  city: string;
  industry: string;
  categories?: string[];
  stage: string;
  instrument: string;
  valuation: number;
  fundingTarget: number;
  minInvestment: number;
  verifiedFundsRaised: number;
  remainingRequirement?: number;
  investorCount: number;
  progressPct: number;
  startDate?: string;
  deadline: string;
  lockInMonths?: number;
  commitmentPeriodMonths?: number;
  maturityDate?: string;
  earlyExitPermitted?: boolean;
  earlyExitFeePct?: number;
  earlyExitConditions?: string;
  exitConditions?: string;
  distributionStructure?: string;
  termsVersion?: string;
  expectedReturnPct?: number;
  performancePct?: number;
  termsAndNotes?: string;
  supportingDocuments?: SupportingDocItem[];
  dueDiligenceStatus: string;
  dueDiligenceSummary: string;
  pitchOverview: string;
  problemSolution?: string;
  businessModel?: string;
  marketOpportunity?: string;
  riskFactors?: string;
  registrationDetails?: string;
  pitchDeckUrl?: string;
  officialLinks?: {
    website?: string;
    websiteUrl?: string;
    youtube?: string;
    linkedin?: string;
    linkedinUrl?: string;
    twitter?: string;
    twitterUrl?: string;
    instagram?: string;
    facebook?: string;
    telegram?: string;
    telegramUrl?: string;
    whatsapp?: string;
    whatsappUrl?: string;
    appStore?: string;
    googlePlay?: string;
    github?: string;
    githubUrl?: string;
    pressMedia?: string;
    registryUrl?: string;
    registryVerifyUrl?: string;
    pitchDeck?: string;
    pitchDeckUrl?: string;
    extraLinks?: { label: string; url: string }[];
  };
  contactInfo?: {
    contactName?: string;
    contactRole?: string;
    contactEmail?: string;
    contactPhone?: string;
    contactWhatsApp?: string;
    contactTelegram?: string;
    contactNote?: string;
  };
  providerName?: string | null;
  providerInvestedAmount?: number;
  providerTransferredAt?: string | null;
  providerExpectedReturnAmount?: number;
  providerExpectedReturnDate?: string | null;
  providerActualReceivedAmount?: number;
  providerReceivedAt?: string | null;
  providerNotes?: string | null;
  allocationFeePct: number;
  profitShareFeePct: number;
  useOfFunds?: Record<string, string>;
  milestones?: { title: string; date: string; status: string }[];
  financialHighlights?: Record<string, string> | string;
  founders?: { name: string; role: string; bio: string; linkedinUrl?: string; verificationBadge?: string }[];
  previousFundingHistory?: PreviousFundingRound[];
  yearlyTimeline?: YearlyTimelineEntry[];
  videos?: StartupVideoItem[];
  verificationClassification?: Record<
    string,
    { label: string; status: string; notes?: string }
  >;
}

const getProvenanceMeta = (code?: string) => {
  const norm = String(code || 'STARTUP_PROVIDED').toUpperCase();
  switch (norm) {
    case 'AVORA_VERIFIED':
      return {
        label: 'Avora-Verified Information',
        shortLabel: 'Avora-Verified',
        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'THIRD_PARTY_INDEPENDENT':
      return {
        label: 'Third-Party / Independent Information',
        shortLabel: 'Third-Party Audited',
        cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
      };
    case 'PUBLICLY_AVAILABLE':
      return {
        label: 'Publicly Available Information',
        shortLabel: 'Public Record',
        cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
      };
    case 'NOT_INDEPENDENTLY_VERIFIED':
      return {
        label: 'Not Independently Verified',
        shortLabel: 'Unverified Forecast',
        cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
      };
    default:
      return {
        label: 'Startup-Provided Information',
        shortLabel: 'Startup-Provided',
        cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      };
  }
};

const isRealProvidedUrl = (raw?: string | null): boolean => {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '#') return false;
  return !(
    /youtube\.com\/watch\?v=(dQw4w9WgXcQ|M7lc1UVf-VE|ysz5S6PUM-U)/i.test(trimmed) ||
    /youtu\.be\/(dQw4w9WgXcQ|M7lc1UVf-VE|ysz5S6PUM-U)/i.test(trimmed) ||
    /\.example\.com(\/|$)/i.test(trimmed) ||
    /registry\.gov\.example/i.test(trimmed)
  );
};

const getYouTubeEmbedUrl = (rawUrl?: string): string | null => {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const regExp = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/;
  const match = trimmed.match(regExp);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  return null;
};

export default function InvestmentsMarketplacePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshBalances } = useWalletBalance();

  // Top-Level Navigation Tab: 'PORTFOLIO' (Curated Campaigns) vs 'DEALFLOW' (Capital & Dealflow Matchmaking Desk)
  const [activeInvestmentTab, setActiveInvestmentTab] = useState<'PORTFOLIO' | 'DEALFLOW'>('PORTFOLIO');
  useScrollToTopOnChange(activeInvestmentTab);

  // Directory State (Server-Side Filtered & Paginated)
  const [campaigns, setCampaigns] = useState<StartupItem[]>([]);
  const [campaignsTotal, setCampaignsTotal] = useState<number>(0);
  const [campaignsPage, setCampaignsPage] = useState<number>(1);
  const [campaignsPageSize, setCampaignsPageSize] = useState<number>(12);
  const [loading, setLoading] = useState<boolean>(true);
  const [industryFilter, setIndustryFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [instrumentFilter, setInstrumentFilter] = useState<string>('ALL');
  const [fundingTypeFilter, setFundingTypeFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('most_funded');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected Campaign for Detail Modal / Investment / Contact
  const [selectedCampaign, setSelectedCampaign] = useState<StartupItem | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState<boolean>(false);
  const [contactModalOpen, setContactModalOpen] = useState<boolean>(false);
  const [contactSubject, setContactSubject] = useState<string>('');
  const [contactMessage, setContactMessage] = useState<string>('');
  const [contactSending, setContactSending] = useState<boolean>(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [investModalOpen, setInvestModalOpen] = useState<boolean>(false);
  const [investAmount, setInvestAmount] = useState<string>('1000');
  const [investRiskAccepted, setInvestRiskAccepted] = useState<boolean>(false);
  const [investTermsAccepted, setInvestTermsAccepted] = useState<boolean>(false);
  const [investLockInAccepted, setInvestLockInAccepted] = useState<boolean>(false);
  const [investDueDiligenceAccepted, setInvestDueDiligenceAccepted] = useState<boolean>(false);
  const [investLoading, setInvestLoading] = useState<boolean>(false);
  const [investMsg, setInvestMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Commitment Redemption / Early-Exit State
  const [redeemingCommitmentId, setRedeemingCommitmentId] = useState<string | null>(null);
  const [redeemFeedback, setRedeemFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const refreshSingleCampaign = async (campaign: StartupItem) => {
    try {
      const slugOrId = campaign.slug || campaign.id;
      if (!slugOrId) return;
      const res = await api.get(`/investments/campaigns/${encodeURIComponent(slugOrId)}?_t=${Date.now()}`);
      if (res.data?.success && res.data?.data) {
        const fresh: StartupItem = res.data.data;
        setSelectedCampaign((prev) => (prev && prev.id === fresh.id ? fresh : prev));
        setCampaigns((prev) => prev.map((item) => (item.id === fresh.id ? fresh : item)));
      }
    } catch {
      // keep currently displayed data if background refresh fails
    }
  };

  const openDetailsModal = (campaign: StartupItem) => {
    setSelectedCampaign(campaign);
    setDetailsModalOpen(true);
    refreshSingleCampaign(campaign);
  };

  const openContactModal = (campaign: StartupItem) => {
    setSelectedCampaign(campaign);
    setContactSubject(`Investor Inquiry: ${campaign.companyName}`);
    setContactMessage('');
    setContactFeedback(null);
    setContactModalOpen(true);
    refreshSingleCampaign(campaign);
  };

  const handleSubmitContactInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign) return;
    if (!user) {
      setContactFeedback({
        type: 'error',
        text: 'Please sign in to send an audited portal inquiry, or reach out directly using the Email / Phone details above.',
      });
      return;
    }
    if (!contactMessage.trim()) {
      setContactFeedback({ type: 'error', text: 'Please enter your question or message.' });
      return;
    }
    setContactSending(true);
    setContactFeedback(null);
    try {
      const res = await api.post('/investments/inquiries', {
        listingId: selectedCampaign.id,
        type: 'QUESTION',
        subject: contactSubject.trim() || `Investor Inquiry: ${selectedCampaign.companyName}`,
        message: contactMessage.trim(),
      });
      if (res.data?.success) {
        setContactFeedback({
          type: 'success',
          text: `Your inquiry for ${selectedCampaign.companyName} has been delivered to the Investor Relations Desk.`,
        });
        setContactMessage('');
        loadInvestorDashboard();
      }
    } catch (err: any) {
      setContactFeedback({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setContactSending(false);
    }
  };

  // Apply for Funding Modal (Founders)
  const [applyModalOpen, setApplyModalOpen] = useState<boolean>(false);
  const [founderCompanyName, setFounderCompanyName] = useState<string>('');
  const [founderTagline, setFounderTagline] = useState<string>('');
  const [founderCountry, setFounderCountry] = useState<string>('United States');
  const [founderCountryCode, setFounderCountryCode] = useState<string>('US');
  const [founderCity, setFounderCity] = useState<string>('San Francisco');
  const [founderCategories, setFounderCategories] = useState<string[]>(['FinTech']);
  const [founderFundingType, setFounderFundingType] = useState<'EQUITY_INVESTMENT' | 'DEBT_LOAN' | 'HYBRID_OTHER'>('EQUITY_INVESTMENT');
  const [founderStage, setFounderStage] = useState<string>('SEED');
  const [founderTarget, setFounderTarget] = useState<string>('500000');
  const [founderValuation, setFounderValuation] = useState<string>('5000000');
  const [founderMinInvestment, setFounderMinInvestment] = useState<string>('250');
  const [founderLockInMonths, setFounderLockInMonths] = useState<string>('24');
  const [founderEarlyExitPermitted, setFounderEarlyExitPermitted] = useState<boolean>(false);
  const [founderEarlyExitFeePct, setFounderEarlyExitFeePct] = useState<string>('5');
  const [founderBusinessModel, setFounderBusinessModel] = useState<string>('');
  const [founderName, setFounderName] = useState<string>('');
  const [founderRole, setFounderRole] = useState<string>('CEO & Co-Founder');
  const [founderWebsiteUrl, setFounderWebsiteUrl] = useState<string>('');
  const [founderLinkedinUrl, setFounderLinkedinUrl] = useState<string>('');
  const [founderYoutubeUrl, setFounderYoutubeUrl] = useState<string>('');
  const [founderPitchDeckUrl, setFounderPitchDeckUrl] = useState<string>('');
  const [founderPrevRoundSummary, setFounderPrevRoundSummary] = useState<string>('');
  const [founderInstrument, setFounderInstrument] = useState<string>('SAFE');
  const [founderPitch, setFounderPitch] = useState<string>('');
  const [applyLoading, setApplyLoading] = useState<boolean>(false);
  const [applyMsg, setApplyMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Investor Dashboard Drawer
  const [dashboardOpen, setDashboardOpen] = useState<boolean>(false);
  const [investorData, setInvestorData] = useState<any>(null);
  const [feeConfig, setFeeConfig] = useState<{
    allocationFeePct: number;
    profitSharePct: number;
    minInvestmentUsd: number;
  }>({
    allocationFeePct: 5.0,
    profitSharePct: 5.0,
    minInvestmentUsd: 250,
  });

  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());
  const [campaignsError, setCampaignsError] = useState<string | null>(null);
  const [availableCategories, setAvailableCategories] = useState<string[]>([...STARTUP_CATEGORIES]);
  const [availableInstruments, setAvailableInstruments] = useState<string[]>([
    'SAFE',
    'EQUITY',
    'DEBT',
    'CONVERTIBLE_NOTE',
    'REVENUE_SHARE',
  ]);

  // Load Campaigns (Server-Side Paginated & Category Filtered)
  const fetchCampaigns = async (overrideSearch?: string, overridePage?: number) => {
    setLoading(true);
    setCampaignsError(null);
    try {
      const targetPage = overridePage ?? campaignsPage;
      const res = await api.get('/investments/campaigns', {
        params: {
          category: industryFilter !== 'ALL' ? industryFilter : undefined,
          countryCode: countryFilter !== 'ALL' ? countryFilter : undefined,
          instrument: instrumentFilter !== 'ALL' ? instrumentFilter : undefined,
          fundingType: fundingTypeFilter !== 'ALL' ? fundingTypeFilter : undefined,
          sortBy,
          search: (overrideSearch !== undefined ? overrideSearch : searchQuery) || undefined,
          page: targetPage,
          limit: campaignsPageSize,
        },
      });
      if (res.data?.success) {
        const list = Array.isArray(res.data.data) ? res.data.data : [];
        setCampaigns(list);
        setCampaignsTotal(Number(res.data?.meta?.total ?? res.data?.total ?? list.length));

        // Dynamically collect canonical + published categories
        const serverCats: string[] = Array.isArray(res.data.categories) ? res.data.categories : [];
        const mergedCatsMap = new Map<string, string>();
        for (const cat of [...STARTUP_CATEGORIES, ...serverCats]) {
          const clean = String(cat || '').trim();
          if (clean && !mergedCatsMap.has(clean.toLowerCase())) {
            mergedCatsMap.set(clean.toLowerCase(), clean);
          }
        }
        if (mergedCatsMap.size > 0) {
          setAvailableCategories(Array.from(mergedCatsMap.values()));
        }

        const serverInsts: string[] = Array.isArray(res.data.instruments) ? res.data.instruments : [];
        if (serverInsts.length > 0) {
          setAvailableInstruments(
            Array.from(new Set([...serverInsts, 'SAFE', 'EQUITY', 'DEBT', 'CONVERTIBLE_NOTE', 'REVENUE_SHARE']))
          );
        }
      }
    } catch (e) {
      console.warn('Failed to load campaigns', e);
      setCampaignsError(extractErrorMessage(e, 'Unable to load startup offerings right now. Please retry.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, [industryFilter, countryFilter, instrumentFilter, fundingTypeFilter, sortBy, campaignsPage, campaignsPageSize, user?.id]);

  // Automatically re-sync startups when returning to this browser tab so any Admin updates show immediately
  useEffect(() => {
    let lastRefreshAt = Date.now();
    const onFocus = () => {
      if (Date.now() - lastRefreshAt < 3000) return;
      lastRefreshAt = Date.now();
      fetchCampaigns();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [industryFilter, countryFilter, instrumentFilter, fundingTypeFilter, sortBy, campaignsPage, campaignsPageSize, user?.id]);

  useEffect(() => {
    api.get('/cms/settings')
      .then((res) => {
        const s = res.data?.settings;
        if (s) {
          setFeeConfig({
            allocationFeePct: Math.max(0, parseFloat(s.startup_allocation_fee_percent || '5.0') || 5.0),
            profitSharePct: Math.max(0, parseFloat(s.startup_profit_share_percent || '5.0') || 5.0),
            minInvestmentUsd: Math.max(50, parseFloat(s.startup_min_investment_usd || '250') || 250),
          });
        }
      })
      .catch(() => {});

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'dealflow') {
        setActiveInvestmentTab('DEALFLOW');
      } else if (params.get('tab') === 'portfolio') {
        setActiveInvestmentTab('PORTFOLIO');
      }
      if (params.get('action') === 'list-startup' || params.get('list') === 'true' || params.get('apply') === 'true') {
        setApplyModalOpen(true);
      }
    }
  }, []);

  // Load Investor Dashboard
  const loadInvestorDashboard = async () => {
    if (!user) return;
    try {
      const res = await api.get('/investments/dashboard');
      if (res.data?.success) {
        setInvestorData(res.data.data);
        const wl = Array.isArray(res.data.data?.watchlist) ? res.data.data.watchlist : [];
        setWatchlistIds(new Set(wl.map((w: any) => w.id)));
      }
    } catch (e) {
      // ignore
    }
  };

  const handleToggleWatchlist = async (listingId: string) => {
    if (!user) {
      router.push('/login?redirect=/investments');
      return;
    }
    try {
      const res = await api.post('/investments/watchlist/toggle', { listingId });
      if (res.data?.success) {
        setWatchlistIds((prev) => {
          const next = new Set(prev);
          if (res.data.watchlisted) next.add(listingId);
          else next.delete(listingId);
          return next;
        });
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) loadInvestorDashboard();
  }, [user]);

  // Calculate Dynamic Allocation Fee Added On Top
  const numericInvestAmount = parseFloat(investAmount) || 0;
  const allocationFee = numericInvestAmount * (feeConfig.allocationFeePct / 100);
  const totalRequired = numericInvestAmount + allocationFee;

  const allAcknowledgementsAccepted =
    investRiskAccepted && investTermsAccepted && investLockInAccepted && investDueDiligenceAccepted;

  // Handle Invest Submit
  const handleExecuteInvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login?redirect=/investments');
      return;
    }
    if (!selectedCampaign) return;
    if (!allAcknowledgementsAccepted) {
      setInvestMsg({
        type: 'error',
        text: 'Please review and tick all mandatory Investor Acknowledgement checkboxes (Terms, Lock-In Period, Information Provenance, and Risk Disclosure) before confirming.',
      });
      return;
    }

    setInvestLoading(true);
    setInvestMsg(null);

    try {
      const res = await api.post('/investments/invest', {
        listingId: selectedCampaign.id,
        grossAmount: numericInvestAmount,
        instrument: selectedCampaign.instrument,
        riskAcknowledged: true,
        termsAcknowledged: investTermsAccepted,
        lockInAcknowledged: investLockInAccepted,
        earlyExitAcknowledged: investLockInAccepted,
        dueDiligenceAcknowledged: investDueDiligenceAccepted,
        termsVersion: selectedCampaign.termsVersion || 'AVR-VENTURE-TERMS-v2026.4',
      });

      if (res.data?.success) {
        setInvestMsg({ type: 'success', text: res.data.message });
        fetchCampaigns();
        loadInvestorDashboard();
        refreshBalances(true);
        notifyBalanceUpdated();
        setTimeout(() => {
          setInvestModalOpen(false);
          setInvestMsg(null);
        }, 2200);
      }
    } catch (err: any) {
      setInvestMsg({
        type: 'error',
        text: extractErrorMessage(err, 'Investment failed. Please verify available balance.'),
      });
    } finally {
      setInvestLoading(false);
    }
  };

  // Handle Investor Redemption / Early-Exit Request
  const handleRedeemCommitment = async (c: any) => {
    if (!c?.id) return;
    const isLocked = !c.isLockInEnded;
    if (isLocked && !c.earlyExitPermitted) {
      setRedeemFeedback({
        type: 'error',
        text: `Redemption Locked: ${c.companyName} (${c.investmentCode}) is under a strict ${
          c.lockInMonths ?? 12
        }-month lock-in (${c.daysRemaining ?? 0} days remaining). Early withdrawal is not permitted under the investment terms.`,
      });
      return;
    }

    setRedeemingCommitmentId(c.id);
    setRedeemFeedback(null);
    try {
      const res = await api.post(`/investments/commitments/${c.id}/redeem`, {
        confirmEarlyExitFee: true,
      });
      if (res.data?.success) {
        setRedeemFeedback({
          type: 'success',
          text: res.data.message || 'Redemption processed and credited to your USD wallet.',
        });
        loadInvestorDashboard();
        fetchCampaigns();
        refreshBalances(true);
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setRedeemFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to process redemption at this time.'),
      });
    } finally {
      setRedeemingCommitmentId(null);
    }
  };

  // Handle Apply for Funding Submit
  const handleApplyFunding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login?redirect=/investments');
      return;
    }
    if (!founderCategories || founderCategories.length === 0) {
      setApplyMsg({
        type: 'error',
        text: 'Please select at least one startup category / industry sector.',
      });
      return;
    }

    setApplyLoading(true);
    setApplyMsg(null);

    try {
      const lockM = Math.max(1, parseInt(founderLockInMonths || '24', 10) || 24);
      const res = await api.post('/investments/apply', {
        companyName: founderCompanyName,
        tagline: founderTagline,
        country: founderCountry,
        countryCode: founderCountryCode,
        city: founderCity,
        industry: founderCategories[0],
        categories: founderCategories,
        fundingType: founderFundingType,
        stage: founderStage || 'SEED',
        instrument: founderInstrument,
        valuation: parseFloat(founderValuation) || 0,
        fundingTarget: parseFloat(founderTarget) || 0,
        minInvestment: parseFloat(founderMinInvestment) || 250,
        lockInMonths: lockM,
        commitmentPeriodMonths: lockM,
        earlyExitPermitted: founderEarlyExitPermitted,
        earlyExitFeePct: parseFloat(founderEarlyExitFeePct) || 5,
        businessModel: founderBusinessModel || undefined,
        pitchOverview: founderPitch,
        pitchDeckUrl: founderPitchDeckUrl || undefined,
        founders: founderName
          ? [
              {
                name: founderName,
                role: founderRole || 'CEO & Co-Founder',
                bio: `Founder of ${founderCompanyName}`,
                linkedinUrl: founderLinkedinUrl || undefined,
                verificationBadge: 'STARTUP_PROVIDED',
              },
            ]
          : undefined,
        officialLinks: {
          website: founderWebsiteUrl || undefined,
          linkedin: founderLinkedinUrl || undefined,
          youtube: founderYoutubeUrl || undefined,
          pitchDeck: founderPitchDeckUrl || undefined,
        },
        videos: founderYoutubeUrl
          ? [
              {
                title: `${founderCompanyName} — Founder & Product Presentation`,
                category: 'FOUNDER_MESSAGE',
                youtubeUrl: founderYoutubeUrl,
                description: founderTagline,
                verificationBadge: 'STARTUP_PROVIDED',
              },
            ]
          : undefined,
        previousFundingHistory: founderPrevRoundSummary
          ? [
              {
                roundName: 'Prior Fundraising Round',
                fundingYear: '2025',
                stage: 'PRE_SEED',
                amountRaisedUsd: 0,
                leadInvestors: 'Founder-Reported Prior Round',
                useOfFunds: founderPrevRoundSummary,
                verificationBadge: 'STARTUP_PROVIDED',
              },
            ]
          : undefined,
      });

      if (res.data?.success) {
        setApplyMsg({ type: 'success', text: res.data.message });
        fetchCampaigns();
        setTimeout(() => {
          setApplyModalOpen(false);
          setApplyMsg(null);
        }, 2200);
      }
    } catch (err: any) {
      setApplyMsg({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to submit campaign.'),
      });
    } finally {
      setApplyLoading(false);
    }
  };

  const myCommitmentsPagination = usePagination(
    Array.isArray(investorData?.commitments) ? investorData.commitments : [],
    20
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      
      {/* Hero Header */}
      <div className="text-center max-w-4xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-sm">
          <Award className="w-4 h-4 text-emerald-500" />
          <span>Avora Investments – StartEngine-Style Venture Capital Marketplace</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Invest in High-Growth <span className="text-emerald-600 dark:text-emerald-400">Private Startups</span>
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl mx-auto">
          Access verified startups and venture equity from ${feeConfig.minInvestmentUsd.toLocaleString()}. Transparent {feeConfig.allocationFeePct}% allocation fee, zero fees on unrealized gains, and {feeConfig.profitSharePct}% profit-sharing on realized net exits.
        </p>

        {/* Action CTAs & Fee Badges */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => setApplyModalOpen(true)}
            className="px-6 py-3.5 rounded-2xl font-black text-xs bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl shadow-emerald-950/40 flex items-center gap-2 transition-all cursor-pointer ring-2 ring-emerald-400/30 hover:scale-[1.02]"
            title="Submit your startup for investment desk review and fundraising onboarding"
          >
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>I Want to List My Startup</span>
            <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-mono uppercase tracking-wide">
              Founders
            </span>
          </button>

          {user && (
            <button
              onClick={() => setDashboardOpen(true)}
              className="px-5 py-3 rounded-2xl font-bold text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              <span>Investor Dashboard & Ledger ({investorData?.summary?.totalInvestmentsCount || 0})</span>
            </button>
          )}
        </div>

        {/* Transparent Fee Model Badge Strip */}
        <div className="inline-flex flex-wrap items-center justify-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
            <Percent className="w-3.5 h-3.5 text-emerald-500" />
            Fee Structure:
          </span>
          <span>• {feeConfig.allocationFeePct}% Platform Allocation Fee (Added to investment)</span>
          <span>• {feeConfig.profitSharePct}% Profit-Sharing Fee (On realized net profit only)</span>
          <span className="text-emerald-600 font-bold">• 0% Fee on Unrealized Valuation</span>
          <InvestmentInfoTip
            tone="amber"
            buttonLabel="How Startup Investments Work"
            title="What Happens When You Invest in a Startup"
            subtitle="From wallet debit to valuation tracking & realized cash exits"
            items={[
              {
                label: 'Escrow Deduction & Nominee Allocation',
                detail: `Your net principal (plus the ${feeConfig.allocationFeePct}% platform fee) is debited from your Available USD Wallet (or USDT fallback) and locked into Venture Nominee Escrow under status CLEARED_FUNDS.`,
              },
              {
                label: 'Where to Track Your Holding',
                detail: 'View your startup stake anytime in Client Portal → Investments → Startup Equity, or click "Investor Dashboard & Ledger" right on this page.',
              },
              {
                label: 'Live Valuation Adjustments',
                detail: 'Whenever the company completes a new valuation milestone or Admin adjusts the company valuation, your Holding Valuation & Unrealized Growth % adjust automatically with 0% fee.',
              },
              {
                label: 'Dividends & Exit / Buyout Payouts',
                detail: `When Admin distributes startup dividends or a full exit buyout, your returned principal + profit (minus ${feeConfig.profitSharePct}% profit-share on net gains only) credit straight to your Available USD Wallet for withdrawal.`,
              },
            ]}
            linkHref="/dashboard"
            linkLabel="Go to Client Dashboard → Investments"
          />
        </div>
      </div>

      {/* Live Available Balance Bar for Logged-In Investors */}
      {user && (
        <div className="max-w-4xl mx-auto">
          <AvailableBalanceBanner
            mode="overview"
            currencies={['USD', 'USDT']}
            label="Your Available Investment Balance (Live)"
            helperNote="Startup allocations automatically debit your Available USD Wallet (or USDT Wallet if USD is lower)."
          />
        </div>
      )}

      {/* Guest Preview Notice */}
      {!user && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 text-white border border-amber-500/30 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-white">Avora Angel & Venture Nominee Facility</p>
              <p className="text-xs text-slate-300">You are browsing verified campaigns in preview mode. Sign in to your account to commit capital or manage your angel ledger.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link href="/login?redirect=/investments" className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all shadow-md">
              Sign In to Invest
            </Link>
            <Link href="/register" className="px-4 py-2 rounded-xl text-xs font-bold border border-white/20 hover:bg-white/10 text-white transition-all">
              Open Account
            </Link>
          </div>
        </div>
      )}

      {/* Sub-Navigation Switcher: Curated Portfolio vs Dealflow Desk vs List My Startup */}
      <div className="flex items-center justify-center pt-2">
        <div className="p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2 text-xs font-black shadow-md">
          <button
            type="button"
            onClick={() => setActiveInvestmentTab('PORTFOLIO')}
            className={`px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              activeInvestmentTab === 'PORTFOLIO'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Award className="w-4 h-4 text-emerald-500" />
            <span>Curated Startup Portfolio ({campaignsTotal})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveInvestmentTab('DEALFLOW')}
            className={`px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              activeInvestmentTab === 'DEALFLOW'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Briefcase className="w-4 h-4 text-indigo-300" />
            <span>Venture &amp; Lending Dealflow Desk</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-mono text-[10px] font-bold">
              Matchmaking
            </span>
          </button>
          <button
            type="button"
            onClick={() => setApplyModalOpen(true)}
            className="px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-500/30"
          >
            <Sparkles className="w-4 h-4 text-emerald-500" />
            <span>I Want to List My Startup</span>
          </button>
        </div>
      </div>

      {activeInvestmentTab === 'DEALFLOW' ? (
        <VentureDealflowSection />
      ) : (
        <>
          {/* Filter and Search Bar */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
        
        {/* Dynamic Category / Industry Navigation Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-slate-400 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Startup Categories:
          </span>
          {['ALL', ...availableCategories].map((ind) => (
            <button
              key={ind}
              type="button"
              onClick={() => { setIndustryFilter(ind); setCampaignsPage(1); }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                industryFilter === ind
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {ind === 'ALL' ? 'All Startups' : ind}
            </button>
          ))}
        </div>

        {/* Search, Funding Type, Country, Instrument & Sort Selectors */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setCampaignsPage(1);
                  fetchCampaigns(searchQuery, 1);
                }
              }}
              placeholder="Search startup or sector..."
              className="pl-8 pr-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500 w-44 sm:w-52"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCampaignsPage(1);
              fetchCampaigns(searchQuery, 1);
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-emerald-600 text-white hover:opacity-90 cursor-pointer"
          >
            Search
          </button>

          <select
            value={fundingTypeFilter}
            onChange={(e) => { setFundingTypeFilter(e.target.value); setCampaignsPage(1); }}
            aria-label="Filter by funding type"
            className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none cursor-pointer"
          >
            <option value="ALL">All Funding Types</option>
            <option value="EQUITY_INVESTMENT">Equity Investment</option>
            <option value="DEBT_LOAN">Loan / Debt</option>
            <option value="HYBRID_OTHER">Hybrid / Revenue Share</option>
          </select>

          <SearchableCountrySelect
            showAllOption
            allOptionLabel="All Countries"
            value={countryFilter}
            onChange={(c) => { setCountryFilter(c.code); setCampaignsPage(1); }}
            size="sm"
          />

          <select
            value={instrumentFilter}
            onChange={(e) => { setInstrumentFilter(e.target.value); setCampaignsPage(1); }}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none cursor-pointer"
          >
            <option value="ALL">All Instruments</option>
            {availableInstruments.map((inst) => (
              <option key={inst} value={inst}>
                {inst.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setCampaignsPage(1); }}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none cursor-pointer"
          >
            <option value="most_funded">Sort: Most Funded</option>
            <option value="newest">Sort: Newest Listed</option>
            <option value="target_desc">Sort: Largest Round</option>
            <option value="min_asc">Sort: Lowest Minimum Ticket</option>
          </select>
        </div>
      </div>

      {/* Startup Campaign Grid */}
      {loading ? (
        <div className="p-16 text-center text-xs text-slate-500">
          Loading verified startup offerings...
        </div>
      ) : campaignsError ? (
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-rose-500/30 space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-white">Unable to load startup offerings</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">{campaignsError}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fetchCampaigns()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
            {!user && (
              <Link
                href="/login?redirect=/investments"
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      ) : campaigns.length === 0 ? (
        (() => {
          const hasActiveFilters =
            industryFilter !== 'ALL' ||
            countryFilter !== 'ALL' ||
            instrumentFilter !== 'ALL' ||
            fundingTypeFilter !== 'ALL' ||
            Boolean(searchQuery.trim());
          return (
            <div className="p-14 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {hasActiveFilters
                  ? 'No offerings match your current filters'
                  : 'No published startup offerings are live right now'}
              </p>
              {!hasActiveFilters && (
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Only approved and published startups with active fundraising windows appear here. Check the Venture &amp; Lending Dealflow Desk or check back soon.
                </p>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setIndustryFilter('ALL');
                    setCountryFilter('ALL');
                    setInstrumentFilter('ALL');
                    setFundingTypeFilter('ALL');
                    setSortBy('most_funded');
                    setSearchQuery('');
                    setCampaignsPage(1);
                    fetchCampaigns('', 1);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          );
        })()
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8">
        {campaigns.map((c) => (
          <div
            key={c.id}
            className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md hover:shadow-xl transition-all flex flex-col justify-between space-y-6 relative overflow-hidden"
          >
            <div className="space-y-4">
              {/* Header Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(c.categories && c.categories.length > 0 ? c.categories : [c.industry]).map((cat) => (
                    <span
                      key={cat}
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                    >
                      {cat}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Avora Due Diligence Verified</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleWatchlist(c.id)}
                    title={watchlistIds.has(c.id) ? 'Saved to Watchlist' : 'Save to Watchlist'}
                    className={`p-1.5 rounded-full border transition-colors cursor-pointer ${
                      watchlistIds.has(c.id)
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={watchlistIds.has(c.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              {/* Company Title & Tagline (Clickable to open full scrollable Company & Terms modal) */}
              <button
                type="button"
                onClick={() => openDetailsModal(c)}
                className="w-full text-left group/title cursor-pointer focus:outline-none"
                title={`Click to view complete company details, valuation, lock-in, documents & risks for ${c.companyName}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {c.logoUrl && (
                      <img
                        src={resolveMediaUrl(c.logoUrl)}
                        alt={c.companyName}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    )}
                    <h3 className="text-xl font-black text-slate-900 dark:text-white group-hover/title:text-emerald-600 dark:group-hover/title:text-emerald-400 transition-colors truncate">
                      {c.companyName}
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-400 shrink-0">
                    {c.city}, {c.country}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">
                  {c.tagline}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 group-hover/title:underline">
                  <span>View Complete Company Details, Terms &amp; Risks</span>
                  <ArrowRight className="w-3 h-3 group-hover/title:translate-x-0.5 transition-transform" />
                </span>
              </button>

              {/* Progress Bar & Amount Raised / Remaining Requirement */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between items-baseline text-xs">
                  <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400">
                    ${c.verifiedFundsRaised?.toLocaleString()} USD Raised
                  </span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    Target: ${c.fundingTarget?.toLocaleString()} ({c.progressPct}%)
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, c.progressPct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                  <span>
                    Stage: <strong className="text-slate-800 dark:text-slate-200">{c.stage?.replace('_', ' ')}</strong>
                  </span>
                  <span>
                    Remaining Allocation:{' '}
                    <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                      ${Math.max(0, Number(c.remainingRequirement ?? (c.fundingTarget - c.verifiedFundsRaised))).toLocaleString()} USD
                    </strong>
                  </span>
                </div>
              </div>

              {/* Metric Grid (Only filled metrics displayed) */}
              <div className={`grid grid-cols-2 ${Number(c.valuation) > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2 text-center text-xs pt-1`}>
                {Number(c.valuation) > 0 && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block font-semibold">Valuation</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      ${(c.valuation / 1000000).toFixed(1)}M
                    </span>
                  </div>
                )}

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Min Ticket</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    ${c.minInvestment}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Lock-In</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {c.lockInMonths ?? 12}m
                    {(c.lockInMonths ?? 12) >= 12 && (c.lockInMonths ?? 12) % 12 === 0
                      ? ` (${(c.lockInMonths ?? 12) / 12}yr)`
                      : ''}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Early Exit</span>
                  <span className={`font-mono font-bold text-[11px] ${c.earlyExitPermitted ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {c.earlyExitPermitted ? `${c.earlyExitFeePct ?? 5}% Fee` : 'Locked'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400 block font-semibold">Instrument</span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {c.instrument}
                  </span>
                </div>
              </div>

              {/* Business Model, Founders & Risk Transparency Strip */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1.5 text-[11px]">
                {c.businessModel && (
                  <div className="text-slate-600 dark:text-slate-300 line-clamp-1">
                    <strong className="text-slate-900 dark:text-white">Business Model:</strong> {c.businessModel}
                  </div>
                )}
                {Array.isArray(c.founders) && c.founders.length > 0 && (
                  <div className="text-slate-600 dark:text-slate-300 line-clamp-1">
                    <strong className="text-slate-900 dark:text-white">Founders:</strong>{' '}
                    {c.founders.map((f) => `${f.name}${f.role ? ` (${f.role.split('&')[0].trim()})` : ''}`).join(' • ')}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[10px]">
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">
                    {[
                      Array.isArray(c.previousFundingHistory) && c.previousFundingHistory.length > 0
                        ? `${c.previousFundingHistory.length} Prior Round${c.previousFundingHistory.length > 1 ? 's' : ''}`
                        : null,
                      Array.isArray(c.supportingDocuments) && c.supportingDocuments.length > 0
                        ? `${c.supportingDocuments.length} Document${c.supportingDocuments.length > 1 ? 's' : ''}`
                        : null,
                      Array.isArray(c.videos) && c.videos.length > 0
                        ? `${c.videos.length} Video${c.videos.length > 1 ? 's' : ''}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Founder Profile'}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold">
                    Capital at Risk • Returns Not Guaranteed
                  </span>
                </div>
              </div>

              {/* Pitch Snippet */}
              <div className="space-y-1.5">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {stripMarkdownText(c.pitchOverview)}
                </p>
                <button
                  type="button"
                  onClick={() => openDetailsModal(c)}
                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  View Full Startup Details →
                </button>
              </div>
            </div>

            {/* Action Bar */}
            <div className="space-y-2.5 pt-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    setSelectedCampaign(c);
                    setInvestAmount(String(Math.max(1000, c.minInvestment)));
                    setInvestRiskAccepted(false);
                    setInvestTermsAccepted(false);
                    setInvestLockInAccepted(false);
                    setInvestDueDiligenceAccepted(false);
                    setInvestMsg(null);
                    setInvestModalOpen(true);
                    refreshSingleCampaign(c);
                  }}
                  className="py-3 rounded-2xl font-bold text-xs bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>Invest in {c.companyName.split(' ')[0]}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => openDetailsModal(c)}
                  className="py-3 rounded-2xl font-bold text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Full Company Dossier</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => openContactModal(c)}
                className="w-full py-2.5 rounded-2xl font-bold text-xs border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Contact / Reach Out About {c.companyName.split(' ')[0]}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
      )}
      <PaginationControls
        currentPage={campaignsPage}
        totalItems={campaignsTotal}
        pageSize={campaignsPageSize}
        onPageChange={setCampaignsPage}
        onPageSizeChange={(newSize) => {
          setCampaignsPageSize(newSize);
          setCampaignsPage(1);
        }}
        pageSizeOptions={[12, 24, 48]}
        itemLabel="startups"
        theme="auto"
      />
        </>
      )}

      {/* ========================================================================= */}
      {/* MODAL 0: SCROLLABLE COMPLETE COMPANY & INVESTMENT DOSSIER MODAL           */}
      {/* ========================================================================= */}
      {detailsModalOpen && selectedCampaign && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setDetailsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Modal Header */}
            <div className="shrink-0 p-5 sm:px-7 sm:py-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                {selectedCampaign.logoUrl ? (
                  <img
                    src={resolveMediaUrl(selectedCampaign.logoUrl)}
                    alt={selectedCampaign.companyName}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Building2 className="w-6 h-6 text-emerald-500" />
                  </div>
                )}
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {selectedCampaign.industry}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{selectedCampaign.dueDiligenceStatus || 'VERIFIED'}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {selectedCampaign.stage} • {selectedCampaign.instrument}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white truncate">
                    {selectedCampaign.companyName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedCampaign.tagline} • {selectedCampaign.city}, {selectedCampaign.country}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                aria-label="Close company dossier"
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-xs">
              {/* 0. Information Verification Provenance Classification Legend */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black uppercase tracking-wider text-[10px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Information Provenance &amp; Verification Transparency Standard</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Terms Version: {selectedCampaign.termsVersion || 'AVR-VENTURE-TERMS-v2026.4'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {[
                    'AVORA_VERIFIED',
                    'THIRD_PARTY_INDEPENDENT',
                    'STARTUP_PROVIDED',
                    'PUBLICLY_AVAILABLE',
                    'NOT_INDEPENDENTLY_VERIFIED',
                  ].map((code) => {
                    const meta = getProvenanceMeta(code);
                    return (
                      <span
                        key={code}
                        className={`px-2 py-0.5 rounded-full font-bold border ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Avora Bank never presents startup-provided projections, valuations, or commercial claims as independently verified unless explicitly tagged{' '}
                  <strong>Avora-Verified Information</strong> or <strong>Third-Party / Independent Information</strong>.
                </p>
              </div>

              {/* 1. Valuation, Progress, Remaining Requirement & Deal Summary */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm sm:text-base">
                      ${Number(selectedCampaign.verifiedFundsRaised || 0).toLocaleString()} USD Raised
                    </span>
                    <span className="ml-2 text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                      (Remaining Requirement: $
                      {Math.max(
                        0,
                        Number(
                          selectedCampaign.remainingRequirement ??
                            Number(selectedCampaign.fundingTarget || 0) -
                              Number(selectedCampaign.verifiedFundsRaised || 0)
                        )
                      ).toLocaleString()}{' '}
                      USD)
                    </span>
                  </div>
                  <span className="text-slate-500 font-mono">
                    Target: ${Number(selectedCampaign.fundingTarget || 0).toLocaleString()} USD ({selectedCampaign.progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                    style={{ width: `${Math.min(100, selectedCampaign.progressPct)}%` }}
                  />
                </div>

                <div className={`grid grid-cols-2 ${Number(selectedCampaign.valuation) > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2.5 text-center pt-1`}>
                  {Number(selectedCampaign.valuation) > 0 && (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Post-Money Valuation</span>
                      <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                        ${Number(selectedCampaign.valuation).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Minimum Ticket</span>
                    <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                      ${Number(selectedCampaign.minInvestment || 250).toLocaleString()} USD
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Current Round / Stage</span>
                    <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                      {selectedCampaign.stage?.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Participating Investors</span>
                    <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                      {selectedCampaign.investorCount?.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-1">
                    <span className="text-[10px] text-slate-400 block">Security / Instrument</span>
                    <span className="text-sm font-black font-mono text-indigo-600 dark:text-indigo-400">
                      {selectedCampaign.instrument}
                    </span>
                  </div>
                </div>
                {(Number(selectedCampaign.expectedReturnPct || 0) > 0 || Number(selectedCampaign.performancePct || 0) !== 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {Number(selectedCampaign.expectedReturnPct || 0) > 0 && (
                      <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-500/30 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase block">
                            Target / Projected Return (Not Guaranteed)
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            Startup-provided forward target
                          </span>
                        </div>
                        <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                          +{Number(selectedCampaign.expectedReturnPct).toFixed(1)}%
                        </span>
                      </div>
                    )}
                    {Number(selectedCampaign.performancePct || 0) !== 0 && (
                      <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-500/30 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-bold uppercase block">
                            Reported Valuation Performance
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            Cumulative marked valuation change
                          </span>
                        </div>
                        <span
                          className={`text-sm font-black font-mono ${
                            Number(selectedCampaign.performancePct) >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-500'
                          }`}
                        >
                          {Number(selectedCampaign.performancePct) >= 0 ? '+' : ''}
                          {Number(selectedCampaign.performancePct).toFixed(2)}%
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Company Details, Business Model & Founders (only filled fields rendered) */}
              {(selectedCampaign.pitchOverview?.trim() ||
                selectedCampaign.problemSolution?.trim() ||
                selectedCampaign.businessModel?.trim() ||
                selectedCampaign.marketOpportunity?.trim() ||
                (Array.isArray(selectedCampaign.founders) && selectedCampaign.founders.length > 0)) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Startup Profile, Business Model &amp; Founding Leadership</span>
                    </h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getProvenanceMeta('STARTUP_PROVIDED').cls}`}>
                      Startup-Provided Information
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    {selectedCampaign.pitchOverview?.trim() && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">Business Summary &amp; Overview</span>
                        <FormattedMarkdownContent content={selectedCampaign.pitchOverview} />
                      </div>
                    )}

                    {(selectedCampaign.problemSolution?.trim() || selectedCampaign.businessModel?.trim() || selectedCampaign.marketOpportunity?.trim()) && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                        {selectedCampaign.problemSolution?.trim() && (
                          <div>
                            <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block mb-1">
                              Problem &amp; Solution
                            </span>
                            <div className="text-[11px]">
                              <FormattedMarkdownContent content={selectedCampaign.problemSolution} />
                            </div>
                          </div>
                        )}
                        {selectedCampaign.businessModel?.trim() && (
                          <div>
                            <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block mb-1">
                              Business Model &amp; Revenue
                            </span>
                            <div className="text-[11px]">
                              <FormattedMarkdownContent content={selectedCampaign.businessModel} />
                            </div>
                          </div>
                        )}
                        {selectedCampaign.marketOpportunity?.trim() && (
                          <div>
                            <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 block mb-1">
                              Market Opportunity
                            </span>
                            <div className="text-[11px]">
                              <FormattedMarkdownContent content={selectedCampaign.marketOpportunity} />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {Array.isArray(selectedCampaign.founders) && selectedCampaign.founders.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Founders &amp; Executive Team
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {selectedCampaign.founders.map((f, idx) => {
                            const fProv = getProvenanceMeta(f.verificationBadge || 'STARTUP_PROVIDED');
                            return (
                              <div
                                key={idx}
                                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white text-xs">{f.name}</span>
                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${fProv.cls}`}>
                                    {fProv.shortLabel}
                                  </span>
                                </div>
                                {f.role && <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">{f.role}</div>}
                                {f.bio && <p className="text-[11px] text-slate-500 leading-snug">{f.bio}</p>}
                                {isRealProvidedUrl(f.linkedinUrl) && (
                                  <a
                                    href={f.linkedinUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline pt-0.5"
                                  >
                                    <ExternalLink className="w-2.5 h-2.5" />
                                    <span>Founder LinkedIn</span>
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Investment Terms, Commitment & Lock-In Period, Early-Exit Conditions & Return Structure */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    <span>Investment Terms, Commitment &amp; Lock-In Governance, and Early-Exit Rules</span>
                  </h4>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getProvenanceMeta('AVORA_VERIFIED').cls}`}>
                    Avora-Verified Terms
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Commitment Period</span>
                    <span className="font-black font-mono text-slate-900 dark:text-white">
                      {selectedCampaign.commitmentPeriodMonths ?? selectedCampaign.lockInMonths ?? 12} Months
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Lock-In Period</span>
                    <span className="font-black font-mono text-amber-600 dark:text-amber-400">
                      {selectedCampaign.lockInMonths ?? 12} Months
                      {(selectedCampaign.lockInMonths ?? 12) >= 12 && (selectedCampaign.lockInMonths ?? 12) % 12 === 0
                        ? ` (${(selectedCampaign.lockInMonths ?? 12) / 12} Yr)`
                        : ''}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Early-Exit Policy</span>
                    <span className={`font-black font-mono ${selectedCampaign.earlyExitPermitted ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {selectedCampaign.earlyExitPermitted
                        ? `Permitted (${selectedCampaign.earlyExitFeePct ?? 5}% Fee)`
                        : 'Not Permitted'}
                    </span>
                  </div>
                  {selectedCampaign.startDate && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Round Open Date</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                        {new Date(selectedCampaign.startDate).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                  {selectedCampaign.deadline && new Date(selectedCampaign.deadline).getUTCFullYear() < 2090 && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Closing Date</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                        {new Date(selectedCampaign.deadline).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                  {selectedCampaign.maturityDate && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Exit / Maturity Date</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                        {new Date(selectedCampaign.maturityDate).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Transparent Fee Schedule & Any Provided Exit/Distribution Conditions */}
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-500/30 space-y-3">
                  <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5" />
                    <span>Fee Schedule &amp; Lock-In Enforcement</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900">
                      <span className="text-slate-500 block">Entry Allocation Fee</span>
                      <strong className="text-slate-900 dark:text-white font-mono">
                        {Number(selectedCampaign.allocationFeePct ?? feeConfig.allocationFeePct)}%
                      </strong>
                      <span className="block text-[10px] text-slate-500">Added on top of net principal</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900">
                      <span className="text-slate-500 block">Realized Exit Profit-Share</span>
                      <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                        {Number(selectedCampaign.profitShareFeePct ?? feeConfig.profitSharePct)}% on net gain only
                      </strong>
                      <span className="block text-[10px] text-slate-500">Principal returns 100% fee-free at maturity</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900">
                      <span className="text-slate-500 block">Early Withdrawal Rule</span>
                      <strong className={selectedCampaign.earlyExitPermitted ? 'text-amber-700 dark:text-amber-300' : 'text-rose-600 dark:text-rose-400'}>
                        {selectedCampaign.earlyExitPermitted
                          ? `Permitted (${selectedCampaign.earlyExitFeePct ?? 5}% Early-Exit Fee)`
                          : `Strictly Locked (${selectedCampaign.lockInMonths ?? 12} Months)`}
                      </strong>
                      <span className="block text-[10px] text-slate-500">Enforced automatically by backend ledger</span>
                    </div>
                  </div>
                  {(selectedCampaign.exitConditions || selectedCampaign.earlyExitConditions || selectedCampaign.distributionStructure) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] pt-1">
                      {selectedCampaign.exitConditions && (
                        <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                          <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">Exit Conditions</strong>
                          <span className="text-slate-700 dark:text-slate-300">{selectedCampaign.exitConditions}</span>
                        </div>
                      )}
                      {selectedCampaign.earlyExitConditions && (
                        <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                          <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">Early Withdrawal Conditions</strong>
                          <span className="text-slate-700 dark:text-slate-300">{selectedCampaign.earlyExitConditions}</span>
                        </div>
                      )}
                      {selectedCampaign.distributionStructure && (
                        <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                          <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">Distribution / Return Structure</strong>
                          <span className="text-slate-700 dark:text-slate-300">{selectedCampaign.distributionStructure}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {selectedCampaign.termsAndNotes && (
                    <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px]">
                      <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">Additional Deal Terms &amp; Notes</strong>
                      <span className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{selectedCampaign.termsAndNotes}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Previous Fundraising History & Current Funding Target Breakdown (only when founder provided) */}
              {Array.isArray(selectedCampaign.previousFundingHistory) &&
                selectedCampaign.previousFundingHistory.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Previous Fundraising History &amp; Capitalization Track Record</span>
                    </h4>
                    <span className="text-[10px] font-mono text-slate-500">
                      Current Target: ${Number(selectedCampaign.fundingTarget || 0).toLocaleString()} • Remaining: $
                      {Math.max(
                        0,
                        Number(
                          selectedCampaign.remainingRequirement ??
                            Number(selectedCampaign.fundingTarget || 0) -
                              Number(selectedCampaign.verifiedFundsRaised || 0)
                        )
                      ).toLocaleString()}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-950 text-slate-500 uppercase text-[10px]">
                          <th className="p-2.5 font-bold">Round / Stage</th>
                          <th className="p-2.5 font-bold">Year</th>
                          <th className="p-2.5 font-bold">Amount Raised</th>
                          <th className="p-2.5 font-bold">Valuation</th>
                          <th className="p-2.5 font-bold">Lead Investors &amp; Use of Funds</th>
                          <th className="p-2.5 font-bold text-right">Provenance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {selectedCampaign.previousFundingHistory.map((r, idx) => {
                          const pMeta = getProvenanceMeta(r.verificationBadge);
                          return (
                            <tr key={idx}>
                              <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                                {r.roundName}
                                <span className="block text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                  {r.stage}
                                </span>
                              </td>
                              <td className="p-2.5 font-mono text-slate-600 dark:text-slate-300">{r.fundingYear}</td>
                              <td className="p-2.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                ${Number(r.amountRaisedUsd || 0).toLocaleString()}
                              </td>
                              <td className="p-2.5 font-mono text-slate-700 dark:text-slate-300">
                                {r.valuationUsd ? `$${Number(r.valuationUsd).toLocaleString()}` : 'Not Disclosed'}
                              </td>
                              <td className="p-2.5 text-slate-600 dark:text-slate-300">
                                {r.leadInvestors && (
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    {r.leadInvestors}
                                  </div>
                                )}
                                {r.useOfFunds && <div className="text-[10px] text-slate-500">{r.useOfFunds}</div>}
                              </td>
                              <td className="p-2.5 text-right">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${pMeta.cls}`}>
                                  {pMeta.shortLabel}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5. Year-by-Year Financial & Milestone Timeline (2024 -> 2025 -> 2026) */}
              {Array.isArray(selectedCampaign.yearlyTimeline) && selectedCampaign.yearlyTimeline.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Year-by-Year Revenue, Funding, Growth &amp; Milestones Timeline</span>
                  </h4>
                  <div className="space-y-2.5">
                    {selectedCampaign.yearlyTimeline.map((yt, idx) => {
                      const yMeta = getProvenanceMeta(yt.verificationBadge);
                      return (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-mono font-black text-xs">
                                {yt.year}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white text-xs">
                                {yt.headline}
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${yMeta.cls}`}>
                              {yMeta.label}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block">Annual Revenue / Turnover</span>
                              <strong className="font-mono text-slate-900 dark:text-white">
                                {yt.revenueUsd !== undefined ? `$${Number(yt.revenueUsd).toLocaleString()} USD` : '—'}
                              </strong>
                            </div>
                            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block">Funding Raised in Year</span>
                              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                {yt.fundingRaisedUsd !== undefined
                                  ? `$${Number(yt.fundingRaisedUsd).toLocaleString()} USD`
                                  : '—'}
                              </strong>
                            </div>
                            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block">YoY Growth Rate</span>
                              <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                                {yt.growthPct !== undefined ? `+${yt.growthPct}% YoY` : '—'}
                              </strong>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                            {yt.milestones && (
                              <div>
                                <strong className="text-slate-900 dark:text-white">Major Milestones:</strong>{' '}
                                {yt.milestones}
                              </div>
                            )}
                            {yt.productLaunches && (
                              <div>
                                <strong className="text-slate-900 dark:text-white">Product Launches:</strong>{' '}
                                {yt.productLaunches}
                              </div>
                            )}
                            {yt.partnerships && (
                              <div>
                                <strong className="text-slate-900 dark:text-white">Key Partnerships:</strong>{' '}
                                {yt.partnerships}
                              </div>
                            )}
                            {yt.futurePlans && (
                              <div>
                                <strong className="text-slate-900 dark:text-white">Forward Plans:</strong>{' '}
                                {yt.futurePlans}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 6. Use of Funds & Financial Highlights (only when non-empty data provided) */}
              {(() => {
                const hasUseOfFunds =
                  selectedCampaign.useOfFunds &&
                  typeof selectedCampaign.useOfFunds === 'object' &&
                  Object.keys(selectedCampaign.useOfFunds).length > 0;
                const fh = selectedCampaign.financialHighlights;
                const hasFinancialHighlights =
                  typeof fh === 'string'
                    ? fh.trim().length > 0
                    : Boolean(fh && typeof fh === 'object' && Object.keys(fh).length > 0);
                if (!hasUseOfFunds && !hasFinancialHighlights) return null;
                return (
                  <div className={`grid grid-cols-1 ${hasUseOfFunds && hasFinancialHighlights ? 'sm:grid-cols-2' : ''} gap-3 text-xs`}>
                    {hasUseOfFunds && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <h4 className="font-bold text-slate-900 dark:text-white text-[11px] uppercase tracking-wider">
                          Use of Proceeds (Current Round)
                        </h4>
                        <div className="space-y-1">
                          {Object.entries(selectedCampaign.useOfFunds!).map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-2 text-[11px]">
                              <span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{String(v)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasFinancialHighlights && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <h4 className="font-bold text-slate-900 dark:text-white text-[11px] uppercase tracking-wider">
                          Financial Highlights
                        </h4>
                        {typeof fh === 'string' ? (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line">
                            {fh}
                          </p>
                        ) : (
                          <div className="space-y-1">
                            {Object.entries(fh as Record<string, any>).map(([k, v]) => (
                              <div key={k} className="flex justify-between gap-2 text-[11px]">
                                <span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{String(v)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 7. Supporting Documents Data Room (Only founder-provided documents) */}
              {(() => {
                const validDocs = Array.isArray(selectedCampaign.supportingDocuments)
                  ? selectedCampaign.supportingDocuments.filter((doc) => isRealProvidedUrl(doc?.url))
                  : [];
                return (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                        <FileText className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Investor Data Room &amp; Supporting Documents</span>
                      </h4>
                      {validDocs.length > 0 && (
                        <span className="text-[10px] text-slate-400">
                          Click any document to view or download
                        </span>
                      )}
                    </div>
                    {validDocs.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {validDocs.map((doc, idx) => {
                          const dMeta = getProvenanceMeta(doc.verificationBadge);
                          return (
                            <div
                              key={idx}
                              className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2"
                            >
                              <div className="space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                    <span>{doc.title}</span>
                                  </span>
                                  {doc.year && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                      {doc.year}
                                    </span>
                                  )}
                                </div>
                                {doc.summary && (
                                  <p className="text-[10px] text-slate-500 leading-snug">{doc.summary}</p>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${dMeta.cls}`}>
                                  {dMeta.shortLabel}
                                </span>
                                <a
                                  href={resolveMediaUrl(doc.url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={doc.title}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition-colors"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>View / Download</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        No Documents
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 8. Dedicated Videos & Embedded YouTube Previews Section (Only founder-provided videos) */}
              {(() => {
                const validVideos = Array.isArray(selectedCampaign.videos)
                  ? selectedCampaign.videos.filter((vid) => isRealProvidedUrl(vid?.youtubeUrl))
                  : [];
                return (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Videos &amp; Presentations</span>
                      </h4>
                      {validVideos.length > 0 && (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getProvenanceMeta('STARTUP_PROVIDED').cls}`}>
                          Startup-Provided Media
                        </span>
                      )}
                    </div>
                    {validVideos.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {validVideos.map((vid, idx) => {
                          const embedUrl = getYouTubeEmbedUrl(vid.youtubeUrl);
                          return (
                            <div
                              key={idx}
                              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="font-bold text-slate-900 dark:text-white text-xs block">
                                    {vid.title}
                                  </span>
                                  {vid.category && (
                                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 uppercase">
                                      {vid.category.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </div>
                                <a
                                  href={vid.youtubeUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Open Video</span>
                                </a>
                              </div>
                              {embedUrl && (
                                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
                                  <iframe
                                    src={embedUrl}
                                    title={vid.title}
                                    className="w-full h-full"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                  />
                                </div>
                              )}
                              {vid.description && (
                                <p className="text-[11px] text-slate-500 leading-snug">{vid.description}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        No Video
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 9. Official External Links (ONLY founder-provided links and registration details) */}
              {(() => {
                const links = selectedCampaign.officialLinks || {};
                const websiteUrl = isRealProvidedUrl(links.website || links.websiteUrl)
                  ? String(links.website || links.websiteUrl).trim()
                  : null;
                const youtubeUrl = isRealProvidedUrl(links.youtube) ? String(links.youtube).trim() : null;
                const linkedinUrl = isRealProvidedUrl(links.linkedin || links.linkedinUrl)
                  ? String(links.linkedin || links.linkedinUrl).trim()
                  : null;
                const twitterUrl = isRealProvidedUrl(links.twitter || links.twitterUrl)
                  ? String(links.twitter || links.twitterUrl).trim()
                  : null;
                const instagramUrl = isRealProvidedUrl(links.instagram) ? String(links.instagram).trim() : null;
                const facebookUrl = isRealProvidedUrl(links.facebook) ? String(links.facebook).trim() : null;
                const resolveMsgLink = (raw?: string | null): { label: string; display: string; url: string } | null => {
                  const trimmed = typeof raw === 'string' ? raw.trim() : '';
                  if (!trimmed || trimmed === '#') return null;
                  const lower = trimmed.toLowerCase();
                  if (trimmed.startsWith('@')) {
                    const handle = trimmed.slice(1).replace(/\s+/g, '');
                    if (!handle) return null;
                    return { label: `Telegram (@${handle})`, display: `@${handle}`, url: `https://t.me/${handle}` };
                  }
                  if (lower.includes('t.me/') || lower.includes('telegram.me/') || lower.includes('telegram.dog/')) {
                    const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
                    const handlePart = href.split('/').filter(Boolean).pop()?.replace(/^@/, '');
                    return { label: handlePart ? `Telegram (@${handlePart})` : 'Telegram', display: handlePart ? `@${handlePart}` : trimmed, url: href };
                  }
                  if (lower.includes('wa.me/') || lower.includes('whatsapp.com')) {
                    const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
                    return { label: 'WhatsApp', display: trimmed, url: href };
                  }
                  if (/^https?:\/\//i.test(trimmed)) {
                    return { label: 'Messaging / Direct Link', display: trimmed, url: trimmed };
                  }
                  const digits = trimmed.replace(/[^0-9]/g, '');
                  if (digits.length >= 7 && /^[+0-9\s().-]+$/.test(trimmed)) {
                    return { label: `WhatsApp (${trimmed})`, display: trimmed, url: `https://wa.me/${digits}` };
                  }
                  const handle = trimmed.replace(/^@/, '').replace(/\s+/g, '');
                  return { label: `Telegram (@${handle})`, display: `@${handle}`, url: `https://t.me/${handle}` };
                };
                const telegramFromLinks = resolveMsgLink(links.telegram || links.telegramUrl);
                const whatsappFromLinks = resolveMsgLink(links.whatsapp || links.whatsappUrl);
                const contactMessaging = resolveMsgLink(
                  selectedCampaign.contactInfo?.contactTelegram || selectedCampaign.contactInfo?.contactWhatsApp
                );
                const appStoreUrl = isRealProvidedUrl(links.appStore) ? String(links.appStore).trim() : null;
                const googlePlayUrl = isRealProvidedUrl(links.googlePlay) ? String(links.googlePlay).trim() : null;
                const githubUrl = isRealProvidedUrl(links.github || links.githubUrl)
                  ? String(links.github || links.githubUrl).trim()
                  : null;
                const pressMediaUrl = isRealProvidedUrl(links.pressMedia) ? String(links.pressMedia).trim() : null;
                const registryUrl = isRealProvidedUrl(links.registryUrl || links.registryVerifyUrl)
                  ? String(links.registryUrl || links.registryVerifyUrl).trim()
                  : null;
                const pitchDeckUrl = isRealProvidedUrl(
                  links.pitchDeck || links.pitchDeckUrl || selectedCampaign.pitchDeckUrl
                )
                  ? String(links.pitchDeck || links.pitchDeckUrl || selectedCampaign.pitchDeckUrl).trim()
                  : null;

                const rawPillLinks = [
                  websiteUrl ? { label: 'Website', url: websiteUrl } : null,
                  youtubeUrl ? { label: 'YouTube Channel', url: youtubeUrl } : null,
                  linkedinUrl ? { label: 'LinkedIn', url: linkedinUrl } : null,
                  twitterUrl ? { label: 'X / Twitter', url: twitterUrl } : null,
                  instagramUrl ? { label: 'Instagram', url: instagramUrl } : null,
                  facebookUrl ? { label: 'Facebook', url: facebookUrl } : null,
                  telegramFromLinks ? { label: telegramFromLinks.label, url: telegramFromLinks.url } : null,
                  whatsappFromLinks ? { label: whatsappFromLinks.label, url: whatsappFromLinks.url } : null,
                  contactMessaging ? { label: contactMessaging.label, url: contactMessaging.url } : null,
                  appStoreUrl ? { label: 'App Store', url: appStoreUrl } : null,
                  googlePlayUrl ? { label: 'Google Play', url: googlePlayUrl } : null,
                  githubUrl ? { label: 'GitHub', url: githubUrl } : null,
                  pressMediaUrl ? { label: 'Press & Media', url: pressMediaUrl } : null,
                  registryUrl ? { label: 'Corporate Registry', url: registryUrl } : null,
                  pitchDeckUrl ? { label: 'Investor Presentation', url: pitchDeckUrl } : null,
                  ...(Array.isArray(links.extraLinks)
                    ? links.extraLinks
                        .filter((x) => x && isRealProvidedUrl(x.url))
                        .map((x) => ({ label: String(x.label || 'External Link').trim(), url: String(x.url).trim() }))
                    : []),
                ].filter((x): x is { label: string; url: string } => Boolean(x && x.url));

                const seenUrls = new Set<string>();
                const pillLinks = rawPillLinks.filter((item) => {
                  const key = item.url.toLowerCase();
                  if (seenUrls.has(key)) return false;
                  seenUrls.add(key);
                  return true;
                });

                const regDetails =
                  selectedCampaign.registrationDetails && String(selectedCampaign.registrationDetails).trim()
                    ? String(selectedCampaign.registrationDetails).trim()
                    : null;

                return (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                        <Globe className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Official Public Profiles, External Links &amp; Corporate Registration</span>
                      </div>
                      {(pillLinks.length > 0 || regDetails) && (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getProvenanceMeta('PUBLICLY_AVAILABLE').cls}`}>
                          Founder-Provided Information
                        </span>
                      )}
                    </div>
                    {regDetails && (
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">
                          Registration &amp; Legal Entity
                        </strong>
                        {regDetails}
                      </div>
                    )}
                    {pillLinks.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {pillLinks.map((lnk, i) => (
                          <a
                            key={i}
                            href={lnk.url.startsWith('http') || lnk.url.startsWith('/') ? lnk.url : `https://${lnk.url}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:text-emerald-600 transition-colors"
                          >
                            <ExternalLink className="w-3 h-3 text-emerald-500" />
                            <span>{lnk.label}</span>
                          </a>
                        ))}
                      </div>
                    ) : !regDetails ? (
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        No Links Provided
                      </p>
                    ) : null}
                  </div>
                );
              })()}

              {/* 10. Information Verification Matrix (What Has Been Verified vs Startup-Provided) */}
              {selectedCampaign.verificationClassification &&
                Object.keys(selectedCampaign.verificationClassification).length > 0 && (
                  <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-500/30 space-y-2.5">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Due-Diligence &amp; Verification Provenance Breakdown</span>
                    </div>
                    {selectedCampaign.dueDiligenceSummary && selectedCampaign.dueDiligenceSummary.trim() && (
                      <div className="p-3 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-emerald-500/30 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        <strong className="block text-[10px] uppercase text-emerald-700 dark:text-emerald-400 mb-1">
                          Due Diligence Summary
                        </strong>
                        {selectedCampaign.dueDiligenceSummary.trim()}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(selectedCampaign.verificationClassification).map(([key, item]) => {
                        const vMeta = getProvenanceMeta(item.status);
                        return (
                          <div
                            key={key}
                            className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-slate-900 dark:text-white text-[11px]">
                                {item.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border shrink-0 ${vMeta.cls}`}>
                                {vMeta.shortLabel}
                              </span>
                            </div>
                            {item.notes && (
                              <p className="text-[10px] text-slate-500 leading-snug">{item.notes}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* 10.5. SPV / Crowdfunding Provider & Custody Fund Tracking (only shown when Admin provides details) */}
              {(() => {
                const pName = selectedCampaign.providerName?.trim() || '';
                const pInvested = Number(selectedCampaign.providerInvestedAmount || 0);
                const pTransferredAt = selectedCampaign.providerTransferredAt || null;
                const pExpectedAmt = Number(selectedCampaign.providerExpectedReturnAmount || 0);
                const pExpectedDate = selectedCampaign.providerExpectedReturnDate || null;
                const pReceivedAmt = Number(selectedCampaign.providerActualReceivedAmount || 0);
                const pReceivedAt = selectedCampaign.providerReceivedAt || null;
                const pNotes = selectedCampaign.providerNotes?.trim() || '';
                const hasProviderInfo = Boolean(
                  pName ||
                    pInvested > 0 ||
                    pTransferredAt ||
                    pExpectedAmt > 0 ||
                    pExpectedDate ||
                    pReceivedAmt > 0 ||
                    pReceivedAt ||
                    pNotes
                );
                if (!hasProviderInfo) return null;
                return (
                  <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sky-900 dark:text-sky-300 flex items-center gap-1.5 text-xs">
                        <Building2 className="w-4 h-4 shrink-0" />
                        <span>Crowdfunding Provider / SPV Custody &amp; Fund Tracking</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getProvenanceMeta('AVORA_VERIFIED').cls}`}>
                        SPV Custody Record
                      </span>
                    </div>

                    {pName && (
                      <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-sky-200/70 dark:border-sky-900/70 text-xs">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Crowdfunding Provider / SPV Partner
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{pName}</span>
                      </div>
                    )}

                    {(pInvested > 0 || pTransferredAt || pExpectedAmt > 0 || pExpectedDate || pReceivedAmt > 0 || pReceivedAt) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                        {(pInvested > 0 || pTransferredAt) && (
                          <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">
                              Funds Transferred to SPV / Provider
                            </span>
                            {pInvested > 0 && (
                              <strong className="font-mono text-sm text-slate-900 dark:text-white block">
                                ${pInvested.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                              </strong>
                            )}
                            {pTransferredAt && (
                              <span className="text-[10px] font-mono text-slate-500 block">
                                Transferred: {new Date(pTransferredAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        )}
                        {(pExpectedAmt > 0 || pExpectedDate) && (
                          <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">
                              Expected Return / Target Maturity
                            </span>
                            {pExpectedAmt > 0 && (
                              <strong className="font-mono text-sm text-amber-600 dark:text-amber-400 block">
                                ${pExpectedAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                              </strong>
                            )}
                            {pExpectedDate && (
                              <span className="text-[10px] font-mono text-slate-500 block">
                                Target Date: {new Date(pExpectedDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        )}
                        {(pReceivedAmt > 0 || pReceivedAt) && (
                          <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">
                              Actual Proceeds Received Back
                            </span>
                            {pReceivedAmt > 0 && (
                              <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400 block">
                                ${pReceivedAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                              </strong>
                            )}
                            {pReceivedAt && (
                              <span className="text-[10px] font-mono text-slate-500 block">
                                Received: {new Date(pReceivedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {pNotes && (
                      <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        <strong className="block text-[10px] uppercase text-slate-400 mb-0.5">
                          Settlement Reference &amp; Custody Notes
                        </strong>
                        {pNotes}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 11. Key Investment Risks Disclosure */}
              <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-500/30 space-y-2">
                <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Mandatory Risk &amp; Non-Guaranteed Return Disclosure</span>
                </div>
                <p className="text-[11px] font-bold text-rose-900 dark:text-rose-200">
                  Startup investments are NOT guaranteed or risk-free. Investors may lose some or all of their invested capital.
                </p>
                {selectedCampaign.riskFactors && (
                  <p className="text-[11px] text-rose-900/90 dark:text-rose-200/90 leading-relaxed whitespace-pre-line">
                    {selectedCampaign.riskFactors}
                  </p>
                )}
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-rose-900/90 dark:text-rose-200/90 leading-relaxed">
                  <li>
                    <strong>No Guaranteed Returns:</strong> Historical performance or forward projections provided by the startup do not guarantee future results. Only invest capital you can afford to lose.
                  </li>
                  <li>
                    <strong>Lock-In &amp; Illiquidity ({selectedCampaign.lockInMonths ?? 12} Months):</strong>{' '}
                    {selectedCampaign.earlyExitPermitted
                      ? `Early withdrawal prior to the ${selectedCampaign.lockInMonths ?? 12}-month maturity date is subject to an automatic ${selectedCampaign.earlyExitFeePct ?? 15}% early-exit adjustment fee.`
                      : `Funds are strictly locked for ${selectedCampaign.lockInMonths ?? 12} months and cannot be withdrawn prior to the eligible exit/maturity date.`}
                  </li>
                  <li>
                    <strong>Independent Due Diligence:</strong> Investors are encouraged to review all data room documents and verification provenance badges before committing funds.
                  </li>
                </ul>
              </div>
              {/* 12. Direct Investor Contact / Reach Out Desk */}
              {(() => {
                const cInfo = selectedCampaign.contactInfo || {};
                const rawMsg = (cInfo.contactTelegram || cInfo.contactWhatsApp || '').trim();
                const lowerMsg = rawMsg.toLowerCase();
                let msgChannel: { label: string; display: string; href: string } | null = null;
                if (rawMsg && rawMsg !== '#') {
                  if (rawMsg.startsWith('@')) {
                    const h = rawMsg.slice(1).replace(/\s+/g, '');
                    if (h) msgChannel = { label: 'Telegram', display: `@${h}`, href: `https://t.me/${h}` };
                  } else if (lowerMsg.includes('t.me/') || lowerMsg.includes('telegram.me/') || lowerMsg.includes('telegram.dog/')) {
                    const href = /^https?:\/\//i.test(rawMsg) ? rawMsg : `https://${rawMsg}`;
                    const h = href.split('/').filter(Boolean).pop()?.replace(/^@/, '');
                    msgChannel = { label: 'Telegram', display: h ? `@${h}` : rawMsg, href };
                  } else if (lowerMsg.includes('wa.me/') || lowerMsg.includes('whatsapp.com')) {
                    const href = /^https?:\/\//i.test(rawMsg) ? rawMsg : `https://${rawMsg}`;
                    msgChannel = { label: 'WhatsApp', display: rawMsg, href };
                  } else if (/^https?:\/\//i.test(rawMsg)) {
                    msgChannel = { label: 'Messaging', display: rawMsg, href: rawMsg };
                  } else {
                    const digits = rawMsg.replace(/[^0-9]/g, '');
                    if (digits.length >= 7 && /^[+0-9\s().-]+$/.test(rawMsg)) {
                      msgChannel = { label: 'WhatsApp', display: rawMsg, href: `https://wa.me/${digits}` };
                    } else {
                      const h = rawMsg.replace(/^@/, '').replace(/\s+/g, '');
                      msgChannel = { label: 'Telegram', display: `@${h}`, href: `https://t.me/${h}` };
                    }
                  }
                }
                const cEmail = cInfo.contactEmail?.trim() || '';
                const cPhone = cInfo.contactPhone?.trim() || '';
                const cRole = cInfo.contactRole?.trim() || '';
                const cNote = cInfo.contactNote?.trim() || '';
                return (
                  <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>
                          {cInfo.contactName
                            ? `Questions About ${selectedCampaign.companyName}? Reach Out to ${cInfo.contactName}${cRole ? ` (${cRole})` : ''}`
                            : `Questions About ${selectedCampaign.companyName}?`}
                        </span>
                      </div>
                      {(cEmail || cPhone || msgChannel) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msgChannel && (
                            <a
                              href={msgChannel.href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-500/40 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:border-emerald-500 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 text-emerald-500" />
                              <span>{msgChannel.label}: {msgChannel.display}</span>
                            </a>
                          )}
                          {cEmail && (
                            <a
                              href={`mailto:${cEmail}?subject=${encodeURIComponent(`Investment Inquiry: ${selectedCampaign.companyName}`)}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:border-emerald-500 transition-colors"
                            >
                              <Mail className="w-3 h-3 text-emerald-500" />
                              <span>{cEmail}</span>
                            </a>
                          )}
                          {cPhone && (
                            <a
                              href={`tel:${cPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 hover:border-emerald-500 transition-colors"
                            >
                              <Phone className="w-3 h-3 text-emerald-500" />
                              <span>{cPhone}</span>
                            </a>
                          )}
                        </div>
                      )}
                      {cNote && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {cNote}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailsModalOpen(false);
                        openContactModal(selectedCampaign);
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Contact / Send Inquiry</span>
                    </button>
                  </div>
                );
              })()}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 px-5 sm:px-7 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500">
                Min Ticket: <strong className="font-mono text-slate-900 dark:text-white">${Number(selectedCampaign.minInvestment || 250).toLocaleString()} USD</strong> •{' '}
                Lock-In: <strong className="font-mono text-amber-600 dark:text-amber-400">{selectedCampaign.lockInMonths ?? 12}m</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailsModalOpen(false);
                    openContactModal(selectedCampaign);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/40 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Contact / Reach Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailsModalOpen(false);
                    setInvestAmount(String(Math.max(1000, selectedCampaign.minInvestment)));
                    setInvestRiskAccepted(false);
                    setInvestTermsAccepted(false);
                    setInvestLockInAccepted(false);
                    setInvestDueDiligenceAccepted(false);
                    setInvestMsg(null);
                    setInvestModalOpen(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Invest in {selectedCampaign.companyName.split(' ')[0]}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: INVEST NOW (WITH TRANSPARENT 5% FEE & MANDATORY RISK ACK)        */}
      {/* ========================================================================= */}
      {investModalOpen && selectedCampaign && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setInvestModalOpen(false)}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center font-bold">
                {selectedCampaign.countryCode}
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Invest in {selectedCampaign.companyName}
                </h3>
                <p className="text-xs text-slate-500">
                  Instrument: {selectedCampaign.instrument} • Minimum: ${selectedCampaign.minInvestment} • Lock-In:{' '}
                  {selectedCampaign.lockInMonths ?? 12} Months
                </p>
              </div>
            </div>

            {investMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  investMsg.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                }`}
              >
                {investMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{investMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleExecuteInvest} className="space-y-4">
              {user && (
                <AvailableBalanceBanner
                  mode="usd_or_usdt"
                  requiredAmount={totalRequired}
                  label="Available Spendable Wallet Balance"
                  compact
                />
              )}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Target Investment in Startup (USD)
                  </label>
                  <InvestmentInfoTip
                    tone="amber"
                    buttonLabel="What happens next?"
                    title={`How Your ${selectedCampaign.companyName} Investment Works`}
                    subtitle={`Instrument: ${selectedCampaign.instrument} • ${feeConfig.allocationFeePct}% entry / ${feeConfig.profitSharePct}% realized profit-share`}
                    items={[
                      {
                        label: 'Wallet Deduction',
                        detail: `Your Available USD Wallet (or USDT if USD is lower) is debited by the investment amount + ${feeConfig.allocationFeePct}% allocation fee.`,
                      },
                      {
                        label: 'Track Equity Anytime',
                        detail: 'Immediately appears in Dashboard → Investments → Startup Equity and the Investor Dashboard & Ledger on this page.',
                      },
                      {
                        label: 'Valuation Growth vs Cash Payouts',
                        detail: `Paper valuation updates reflect in your Holding Value automatically. Cash returns pay out to your USD Wallet only when dividends or an exit/buyout are distributed (${feeConfig.profitSharePct}% fee on profit only).`,
                      },
                    ]}
                    linkHref="/dashboard"
                    linkLabel="Open My Dashboard"
                  />
                </div>
                <div className="relative mt-1">
                  <span className="absolute left-4 top-3 text-lg font-bold text-slate-400">$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={investAmount}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^0-9.]/g, '');
                      const parts = val.split('.');
                      if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
                      if (investAmount === '0' && val.length > 1 && !val.includes('.')) {
                        val = val.replace(/^0+/, '');
                      }
                      setInvestAmount(val);
                    }}
                    required
                    className="w-full pl-9 pr-4 py-3 rounded-2xl text-2xl font-black font-mono border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* 1. Investment Terms, Lock-In & Allocation Fee Breakdown */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>Investment Allocated to Startup:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    ${numericInvestAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400 font-medium">
                  <span>+ {feeConfig.allocationFeePct}% Platform Allocation Fee:</span>
                  <span className="font-mono text-amber-600 dark:text-amber-400 font-semibold">
                    +${allocationFee.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>
                <div className="flex justify-between font-black text-slate-900 dark:text-white border-t border-slate-200 dark:border-slate-800 pt-2 text-sm">
                  <span>Total Payable from Wallet:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    ${totalRequired.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Lock-In / Commitment Period</span>
                    <strong className="font-mono text-amber-600 dark:text-amber-400">
                      {selectedCampaign.lockInMonths ?? 12} Months
                      {(selectedCampaign.lockInMonths ?? 12) >= 12 && (selectedCampaign.lockInMonths ?? 12) % 12 === 0
                        ? ` (${(selectedCampaign.lockInMonths ?? 12) / 12} Years)`
                        : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Early Withdrawal Rule</span>
                    <strong className={selectedCampaign.earlyExitPermitted ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                      {selectedCampaign.earlyExitPermitted
                        ? `Permitted (${selectedCampaign.earlyExitFeePct ?? 15}% Early-Exit Fee)`
                        : 'Strict Lock-In (Not Permitted)'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* 2. Profit-Sharing Disclosure */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                <span className="font-bold">Avora {feeConfig.profitSharePct}% Profit-Sharing Model:</span>
                <p className="text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-300">
                  Avora Bank receives {feeConfig.profitSharePct}% of eligible net profit upon realized exit distributions. No fees are ever charged on unrealized paper valuations.
                </p>
              </div>

              {/* 3. Mandatory Audited Investor Acknowledgements (Stored with User ID, Commitment ID, Timestamp & Terms Version) */}
              <div className="p-4 rounded-2xl bg-rose-50/75 dark:bg-rose-950/30 border border-rose-500/40 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Mandatory Investor Acknowledgement &amp; Risk Disclosure</span>
                  </div>
                  <span className="font-mono text-[10px] text-rose-700 dark:text-rose-300">
                    {selectedCampaign.termsVersion || 'AVR-VENTURE-TERMS-v2026.4'}
                  </span>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={investTermsAccepted}
                      onChange={(e) => setInvestTermsAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] text-slate-900 dark:text-white leading-snug">
                      <strong>1. Investment Terms &amp; Fee Structure:</strong> I understand the {selectedCampaign.instrument} instrument terms, the {feeConfig.allocationFeePct}% entry allocation fee, and the {feeConfig.profitSharePct}% profit-share fee applied strictly on net realized profits at exit.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={investLockInAccepted}
                      onChange={(e) => setInvestLockInAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] text-slate-900 dark:text-white leading-snug">
                      <strong>2. {selectedCampaign.lockInMonths ?? 12}-Month Lock-In &amp; Early-Exit Conditions:</strong> I understand my principal is committed for{' '}
                      <strong>{selectedCampaign.lockInMonths ?? 12} months</strong> and{' '}
                      {selectedCampaign.earlyExitPermitted
                        ? `any early exit prior to maturity is subject to an automatic ${selectedCampaign.earlyExitFeePct ?? 15}% early-exit adjustment fee.`
                        : 'early withdrawal is strictly prohibited prior to the eligible maturity/exit date.'}
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={investDueDiligenceAccepted}
                      onChange={(e) => setInvestDueDiligenceAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] text-slate-900 dark:text-white leading-snug">
                      <strong>3. Information Provenance &amp; Independent Due Diligence:</strong> I understand the distinction between <em>Avora-Verified Information</em> and <em>Startup-Provided / Unverified Projections</em>, and I have conducted my own due diligence on the data room documents.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={investRiskAccepted}
                      onChange={(e) => setInvestRiskAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-bold text-rose-900 dark:text-rose-200 leading-snug">
                      <strong>4. Capital at Risk (Non-Guaranteed Returns):</strong> I acknowledge that startup investments are not guaranteed or risk-free, I may lose some or all of my investment, and I am investing only capital I can afford to lose.
                    </span>
                  </label>
                </div>

                <div className="pt-1.5 border-t border-rose-200/80 dark:border-rose-900/60 text-[10px] text-slate-500">
                  Audit Notice: Your User ID, Investment ID, Timestamp, IP, and Terms Version (
                  <span className="font-mono">{selectedCampaign.termsVersion || 'AVR-VENTURE-TERMS-v2026.4'}</span>) will be permanently recorded in the compliance ledger upon confirmation.
                </div>
              </div>

              <button
                type="submit"
                disabled={investLoading || !allAcknowledgementsAccepted}
                className={`w-full py-4 rounded-2xl font-bold text-xs shadow-lg flex items-center justify-center gap-2 transition-all ${
                  allAcknowledgementsAccepted && !investLoading
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25 cursor-pointer'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>
                  {investLoading
                    ? 'Securing Allocation & Recording Audit...'
                    : `Acknowledge & Commit $${totalRequired.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} USD`}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: APPLY FOR FUNDING (FOUNDER REGISTRATION WIZARD) */}
      {/* ========================================================================= */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-6 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setApplyModalOpen(false)}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
                <Rocket className="w-6 h-6 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  I Want to List My Startup
                </h3>
                <p className="text-xs text-slate-500">
                  Avora Venture Desk Onboarding &amp; Capital Support. Pitch your venture to our team — we will review your proposal and help list your startup to connect with verified angel investors and funding facilities.
                </p>
              </div>
            </div>

            {applyMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  applyMsg.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                }`}
              >
                {applyMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{applyMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleApplyFunding} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Company Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HyperScale Cloud Technologies Inc."
                  value={founderCompanyName}
                  onChange={(e) => setFounderCompanyName(e.target.value)}
                  className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Elevator Tagline</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Autonomous GPU orchestration infrastructure for generative AI"
                  value={founderTagline}
                  onChange={(e) => setFounderTagline(e.target.value)}
                  className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Country</label>
                  <SearchableCountrySelect
                    value={founderCountryCode || founderCountry}
                    onChange={(c) => {
                      setFounderCountry(c.name);
                      setFounderCountryCode(c.code);
                    }}
                    size="sm"
                    className="mt-1 w-full"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">City</label>
                  <input
                    type="text"
                    required
                    placeholder="San Francisco"
                    value={founderCity}
                    onChange={(e) => setFounderCity(e.target.value)}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              {/* Required Multi-Select Startup Categories */}
              <div className="space-y-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Startup Categories / Industries * (Select Multiple)
                  </label>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    {founderCategories.length} selected
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STARTUP_CATEGORIES.map((cat) => {
                    const active = founderCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setFounderCategories((prev) =>
                            prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                          )
                        }
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Funding Type *</label>
                  <select
                    value={founderFundingType}
                    onChange={(e) => {
                      const ft = e.target.value as 'EQUITY_INVESTMENT' | 'DEBT_LOAN' | 'HYBRID_OTHER';
                      setFounderFundingType(ft);
                      if (ft === 'DEBT_LOAN') setFounderInstrument('DEBT');
                      else if (ft === 'HYBRID_OTHER') setFounderInstrument('REVENUE_SHARE');
                      else if (founderInstrument === 'DEBT') setFounderInstrument('SAFE');
                    }}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-bold"
                  >
                    <option value="EQUITY_INVESTMENT">Equity Investment</option>
                    <option value="DEBT_LOAN">Loan / Debt Facility</option>
                    <option value="HYBRID_OTHER">Hybrid / Revenue Share</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Instrument</label>
                  <select
                    value={founderInstrument}
                    onChange={(e) => setFounderInstrument(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  >
                    <option value="SAFE">SAFE Note</option>
                    <option value="EQUITY">Preferred Equity</option>
                    <option value="DEBT">Debt / Business Loan</option>
                    <option value="CONVERTIBLE_NOTE">Convertible Note</option>
                    <option value="REVENUE_SHARE">Revenue Share / Hybrid</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Funding Target (USD)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="500000"
                    required
                    value={founderTarget}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^0-9.]/g, '');
                      const parts = val.split('.');
                      if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
                      setFounderTarget(val);
                    }}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Valuation Cap (USD)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="5000000"
                    required
                    value={founderValuation}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^0-9.]/g, '');
                      const parts = val.split('.');
                      if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
                      setFounderValuation(val);
                    }}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Min Investment (USD)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="250"
                    required
                    value={founderMinInvestment}
                    onChange={(e) => setFounderMinInvestment(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Current Stage</label>
                  <select
                    value={founderStage}
                    onChange={(e) => setFounderStage(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  >
                    <option value="PRE_SEED">Pre-Seed</option>
                    <option value="SEED">Seed Round</option>
                    <option value="SERIES_A">Series A</option>
                    <option value="GROWTH">Growth / Expansion</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Lock-In Period</label>
                  <select
                    value={founderLockInMonths}
                    onChange={(e) => setFounderLockInMonths(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  >
                    <option value="12">12 Months (1 Year)</option>
                    <option value="24">24 Months (2 Years)</option>
                    <option value="36">36 Months (3 Years)</option>
                    <option value="48">48 Months (4 Years)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Early-Exit Policy</label>
                  <select
                    value={founderEarlyExitPermitted ? 'PERMITTED' : 'LOCKED'}
                    onChange={(e) => setFounderEarlyExitPermitted(e.target.value === 'PERMITTED')}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  >
                    <option value="LOCKED">Strict Lock-In</option>
                    <option value="PERMITTED">Permitted w/ Fee</option>
                  </select>
                </div>
              </div>

              {founderEarlyExitPermitted && (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Early-Exit Fee / Adjustment (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={founderEarlyExitFeePct}
                    onChange={(e) => setFounderEarlyExitFeePct(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-mono"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Lead Founder Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Alex Morgan"
                    value={founderName}
                    onChange={(e) => setFounderName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Founder Role</label>
                  <input
                    type="text"
                    placeholder="CEO & Co-Founder"
                    value={founderRole}
                    onChange={(e) => setFounderRole(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Business Model &amp; Revenue Streams</label>
                <input
                  type="text"
                  placeholder="e.g. B2B SaaS subscription + 0.65% transaction settlement take-rate"
                  value={founderBusinessModel}
                  onChange={(e) => setFounderBusinessModel(e.target.value)}
                  className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Previous Fundraising History (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Raised $350K Pre-Seed in 2025 from angel syndicate for MVP & licensing"
                  value={founderPrevRoundSummary}
                  onChange={(e) => setFounderPrevRoundSummary(e.target.value)}
                  className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Official Website URL</label>
                  <input
                    type="text"
                    placeholder="https://yourstartup.com"
                    value={founderWebsiteUrl}
                    onChange={(e) => setFounderWebsiteUrl(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">LinkedIn Profile URL</label>
                  <input
                    type="text"
                    placeholder="https://linkedin.com/company/..."
                    value={founderLinkedinUrl}
                    onChange={(e) => setFounderLinkedinUrl(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">YouTube Pitch / Demo Video URL</label>
                  <input
                    type="text"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={founderYoutubeUrl}
                    onChange={(e) => setFounderYoutubeUrl(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">2026 Investor Presentation / Deck URL</label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={founderPitchDeckUrl}
                    onChange={(e) => setFounderPitchDeckUrl(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Pitch, Milestones &amp; Use of Funds</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe your market problem, 2024-2026 traction/revenue milestones, and use of funds..."
                  value={founderPitch}
                  onChange={(e) => setFounderPitch(e.target.value)}
                  className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={applyLoading}
                className="w-full py-3.5 rounded-2xl font-bold text-xs bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white shadow-md disabled:opacity-50 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Rocket className="w-4 h-4 text-emerald-300" />
                <span>{applyLoading ? 'Submitting Application...' : 'Submit: I Want to List My Startup'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DRAWER: INVESTOR DASHBOARD & PROFIT-SHARING LEDGER */}
      {/* ========================================================================= */}
      {dashboardOpen && investorData && (
        <div className="fixed inset-0 z-[100] flex items-center justify-end bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-4xl h-full p-4 sm:p-8 border-l border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-6 overflow-y-auto">
            <button
              onClick={() => setDashboardOpen(false)}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">
                Venture Capital Portfolio
              </span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                Investor Dashboard & Statement
              </h3>
            </div>

            {/* Fee & Profit-Sharing Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-400 block font-semibold">Total Gross Paid (Principal + Fee)</span>
                <span className="text-lg font-black font-mono text-slate-900 dark:text-white">
                  ${investorData.summary.totalGrossCommitted} USD
                </span>
                <div className="text-[11px] text-amber-500">
                  {feeConfig.allocationFeePct}% Entry Fee Paid: ${investorData.summary.totalAllocationFees}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-400 block font-semibold">Net Capital Deployed</span>
                <span className="text-lg font-black font-mono text-emerald-600">
                  ${investorData.summary.totalNetInvested} USD
                </span>
                <div className="text-[11px] text-slate-400">
                  {investorData.summary.totalInvestmentsCount} startup {investorData.summary.totalInvestmentsCount === 1 ? 'commitment' : 'commitments'}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-400 block font-semibold">Realized Net Profit</span>
                <span className="text-lg font-black font-mono text-slate-900 dark:text-white">
                  ${investorData.summary.totalEligibleNetProfit} USD
                </span>
                <div className="text-[11px] text-emerald-500">
                  Avora {feeConfig.profitSharePct}% Profit Share: ${investorData.summary.totalProfitShareFees}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-1">
                <span className="text-emerald-800 dark:text-emerald-300 block font-semibold">Net Distributions Paid</span>
                <span className="text-lg font-black font-mono text-emerald-600">
                  ${investorData.summary.totalNetDistributedProfit} USD
                </span>
                <div className="text-[11px] text-emerald-700/80">Available for withdrawal</div>
              </div>
            </div>

            <InvestorPortfolioTrackingPanel />

            {/* Commitments Table */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Your Startup Commitments, Lock-In Governance &amp; Acknowledgement Audit
              </h4>

              {redeemFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    redeemFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {redeemFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{redeemFeedback.text}</span>
                </div>
              )}

              {investorData.commitments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
                  No startup investments yet. Explore the marketplace to make your first allocation!
                </div>
              ) : (
                <div className="space-y-3">
                  {myCommitmentsPagination.pagedItems.map((c: any) => {
                    const netAmt = Number(c.netInvestedAmount || 0);
                    const curVal = Number(c.currentValuation ?? netAmt);
                    const plUsd = c.profitLossUsd !== undefined ? Number(c.profitLossUsd) : curVal - netAmt;
                    const plPct = netAmt > 0 ? (plUsd / netAmt) * 100 : 0;
                    const matDate = c.expectedMaturityDate || c.lockInEnd || c.listing?.maturityDate;
                    const docs = Array.isArray(c.listing?.supportingDocuments) ? c.listing.supportingDocuments : [];
                    return (
                    <div
                      key={c.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="font-bold text-sm text-slate-900 dark:text-white block">{c.companyName}</span>
                          <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                            {c.investmentCode} • Invested {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}
                          </span>
                        </div>
                        <span className={`font-mono text-[10px] px-2 py-0.5 rounded font-bold ${
                          c.status === 'EXITED'
                            ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        }`}>
                          {c.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1 border-t border-slate-200/70 dark:border-slate-800">
                        <div>
                          <span className="text-slate-400 block">Invested (Net)</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">${netAmt.toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Current Value</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">${curVal.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Profit / Loss</span>
                          <span className={`font-mono font-bold ${plUsd >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                            {plUsd >= 0 ? '+' : '-'}${Math.abs(plUsd).toFixed(2)} ({plPct >= 0 ? '+' : ''}{plPct.toFixed(1)}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Lock-In / Exit</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                            {c.status === 'EXITED'
                              ? 'Exited'
                              : c.isLockInEnded
                              ? 'Unlocked'
                              : `${c.lockInMonths ?? 12}m (${c.daysRemaining ?? 0}d left)`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                        <span>
                          Gross Paid: <strong className="font-mono">${c.grossAmount}</strong> (Entry Fee: <strong className="font-mono">${c.allocationFeeAmount}</strong>)
                        </span>
                        {matDate && (
                          <span className="font-mono">Eligible Exit / Maturity: {new Date(matDate).toLocaleDateString()}</span>
                        )}
                      </div>

                      {/* Audited Acknowledgement & Early-Exit / Redemption Governance Box */}
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px]">
                        <div className="space-y-0.5">
                          <div className="text-slate-500">
                            Terms Acknowledged:{' '}
                            <strong className="font-mono text-slate-800 dark:text-slate-200">
                              {c.termsVersion || 'AVR-VENTURE-TERMS-v2026.4'}
                            </strong>{' '}
                            on{' '}
                            {c.acknowledgedAt
                              ? new Date(c.acknowledgedAt).toLocaleString()
                              : c.createdAt
                              ? new Date(c.createdAt).toLocaleString()
                              : 'Recorded'}
                          </div>
                          <div className="text-slate-500">
                            {c.status === 'EXITED' ? (
                              <span className="text-purple-600 dark:text-purple-400 font-bold">
                                Exited &amp; Settled (Proceeds: ${Number(c.realizedProceeds || 0).toLocaleString()} USD)
                              </span>
                            ) : c.isLockInEnded ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                Lock-In Complete — Eligible for Maturity Redemption ($
                                {Number(c.estimatedNetExitPayout ?? netAmt).toLocaleString()} USD, 0% Penalty)
                              </span>
                            ) : c.earlyExitPermitted ? (
                              <span className="text-amber-600 dark:text-amber-400 font-bold">
                                Early Exit Permitted ({c.earlyExitFeePct ?? 15}% Fee = -$
                                {Number(c.applicableEarlyExitFee || 0).toLocaleString()} • Net Payout: $
                                {Number(c.estimatedNetExitPayout || 0).toLocaleString()} USD)
                              </span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                Strict {c.lockInMonths ?? 12}-Month Lock-In Active ({c.daysRemaining ?? 0} days remaining) — Early Withdrawal Locked
                              </span>
                            )}
                          </div>
                        </div>

                        {c.status !== 'EXITED' && (
                          <button
                            type="button"
                            onClick={() => handleRedeemCommitment(c)}
                            disabled={redeemingCommitmentId === c.id || (!c.isLockInEnded && !c.earlyExitPermitted)}
                            className={`px-3 py-1.5 rounded-lg font-bold text-[10px] shrink-0 transition-all ${
                              c.isLockInEnded
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                : c.earlyExitPermitted
                                ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            {redeemingCommitmentId === c.id
                              ? 'Processing...'
                              : c.isLockInEnded
                              ? 'Redeem Matured Investment'
                              : c.earlyExitPermitted
                              ? `Request Early Exit (-${c.earlyExitFeePct ?? 15}% Fee)`
                              : `Locked Until ${matDate ? new Date(matDate).toISOString().slice(0, 10) : 'Maturity'}`}
                          </button>
                        )}
                      </div>

                      {docs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {docs.map((doc: any, i: number) => (
                            <a
                              key={i}
                              href={resolveMediaUrl(doc.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-emerald-600 hover:underline"
                            >
                              <FileText className="w-3 h-3" />
                              <span>{doc.title}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                  })}
                  <PaginationControls
                    currentPage={myCommitmentsPagination.page}
                    totalItems={investorData.commitments.length}
                    pageSize={myCommitmentsPagination.pageSize}
                    onPageChange={myCommitmentsPagination.setPage}
                    onPageSizeChange={myCommitmentsPagination.setPageSize}
                    itemLabel="commitments"
                    theme="auto"
                  />
                </div>
              )}
            </div>

            {/* Investor Submitted Inquiries & Replies */}
            {Array.isArray(investorData.inquiries) && investorData.inquiries.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Your Submitted Inquiries &amp; Official Responses ({investorData.inquiries.length})
                </h4>
                <div className="space-y-2.5 text-xs">
                  {investorData.inquiries.map((inq: any) => (
                    <div key={inq.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {inq.listing?.companyName ? `${inq.listing.companyName}: ` : ''}{inq.subject}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          inq.response ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}>
                          {inq.status || 'OPEN'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">{inq.message}</p>
                      {inq.response && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-200">
                          <strong>Response:</strong> {inq.response}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: CONTACT / REACH OUT TO COMPANY & INVESTOR RELATIONS              */}
      {/* ========================================================================= */}
      {contactModalOpen && selectedCampaign && (() => {
        const contact = selectedCampaign.contactInfo || {};
        const contactEmail = contact.contactEmail?.trim() || '';
        const contactName = contact.contactName?.trim() || '';
        const contactRole = contact.contactRole?.trim() || '';
        const contactPhone = contact.contactPhone?.trim() || '';
        const contactWhatsApp = (contact.contactTelegram || contact.contactWhatsApp || '').trim();
        const contactNote = contact.contactNote?.trim() || '';
        const lowerMsgVal = contactWhatsApp.toLowerCase();
        let resolvedMessaging: { label: string; display: string; href: string } | null = null;
        if (contactWhatsApp && contactWhatsApp !== '#') {
          if (contactWhatsApp.startsWith('@')) {
            const h = contactWhatsApp.slice(1).replace(/\s+/g, '');
            if (h) resolvedMessaging = { label: 'Telegram', display: `@${h}`, href: `https://t.me/${h}` };
          } else if (lowerMsgVal.includes('t.me/') || lowerMsgVal.includes('telegram.me/') || lowerMsgVal.includes('telegram.dog/')) {
            const href = /^https?:\/\//i.test(contactWhatsApp) ? contactWhatsApp : `https://${contactWhatsApp}`;
            const h = href.split('/').filter(Boolean).pop()?.replace(/^@/, '');
            resolvedMessaging = { label: 'Telegram', display: h ? `@${h}` : contactWhatsApp, href };
          } else if (lowerMsgVal.includes('wa.me/') || lowerMsgVal.includes('whatsapp.com')) {
            const href = /^https?:\/\//i.test(contactWhatsApp) ? contactWhatsApp : `https://${contactWhatsApp}`;
            resolvedMessaging = { label: 'WhatsApp', display: contactWhatsApp, href };
          } else if (/^https?:\/\//i.test(contactWhatsApp)) {
            resolvedMessaging = { label: 'WhatsApp / Messaging', display: contactWhatsApp, href: contactWhatsApp };
          } else {
            const digits = contactWhatsApp.replace(/[^0-9]/g, '');
            if (digits.length >= 7 && /^[+0-9\s().-]+$/.test(contactWhatsApp)) {
              resolvedMessaging = { label: 'WhatsApp', display: contactWhatsApp, href: `https://wa.me/${digits}` };
            } else {
              const h = contactWhatsApp.replace(/^@/, '').replace(/\s+/g, '');
              resolvedMessaging = { label: 'Telegram', display: `@${h}`, href: `https://t.me/${h}` };
            }
          }
        }
        const hasAnyDirectChannel = Boolean(contactEmail || contactPhone || resolvedMessaging || contactNote);

        return (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in"
            onClick={() => setContactModalOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                      Contact {selectedCampaign.companyName}
                    </h3>
                    {(contactName || contactRole) && (
                      <p className="text-xs text-slate-500">
                        {[contactName, contactRole].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setContactModalOpen(false)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Direct Channels (only shown if founder provided contact details) */}
              {hasAnyDirectChannel && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  {contactNote && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{contactNote}</p>
                  )}
                  {(contactEmail || contactPhone || resolvedMessaging) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {contactEmail && (
                        <a
                          href={`mailto:${contactEmail}?subject=${encodeURIComponent(`Investment Inquiry: ${selectedCampaign.companyName}`)}`}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 flex items-center gap-2.5 transition-colors"
                        >
                          <Mail className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block uppercase font-bold">Direct Email</span>
                            <span className="font-bold text-slate-900 dark:text-white truncate block">{contactEmail}</span>
                          </div>
                        </a>
                      )}

                      {contactPhone && (
                        <a
                          href={`tel:${contactPhone.replace(/\s+/g, '')}`}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 flex items-center gap-2.5 transition-colors"
                        >
                          <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block uppercase font-bold">Phone / Hotline</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white truncate block">{contactPhone}</span>
                          </div>
                        </a>
                      )}

                      {resolvedMessaging && (
                        <a
                          href={resolvedMessaging.href}
                          target="_blank"
                          rel="noreferrer"
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 flex items-center gap-2.5 transition-colors sm:col-span-2"
                        >
                          <ExternalLink className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-400 block uppercase font-bold">{resolvedMessaging.label}</span>
                            <span className="font-bold text-slate-900 dark:text-white truncate block">{resolvedMessaging.display}</span>
                          </div>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Direct Portal Inquiry Form */}
              <form onSubmit={handleSubmitContactInquiry} className="space-y-3 text-xs">
                <div className="font-bold text-slate-900 dark:text-white">Send an Investor Inquiry Directly</div>
                {contactFeedback && (
                  <div
                    className={`p-3 rounded-xl font-bold flex items-center gap-2 ${
                      contactFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {contactFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{contactFeedback.text}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Subject</label>
                  <input
                    type="text"
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Your Question or Request</label>
                  <textarea
                    rows={4}
                    required
                    placeholder={`Ask ${contactName} about ${selectedCampaign.companyName}'s valuation, roadmap, lock-in period, or supporting documents...`}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setContactModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={contactSending}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{contactSending ? 'Sending...' : 'Send Inquiry'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

    </div>
  );
}

