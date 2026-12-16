'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from '../context/ThemeContext';
import { useLanguage, languageNames, Language } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useFeatureControls } from '../context/FeatureControlContext';
import { AvoraBankLogo } from './AvoraBankLogo';
import { CustomerNotificationBell } from './CustomerNotificationBell';
import { HeaderBalancePill } from './HeaderBalancePill';
import { AvailableBalanceBanner } from './AvailableBalanceBanner';
import { api, ADMIN_PORTAL_PATH } from '../lib/api';
import {
  Sun,
  Moon,
  Globe,
  Menu,
  X,
  ChevronDown,
  ShieldCheck,
  LayoutDashboard,
  LogOut,
  Landmark,
  CreditCard,
  Coins,
  ArrowRightLeft,
  BookOpen,
  Send,
  QrCode,
  TrendingUp,
  Package,
  Building2,
  Users,
  Sparkles,
  PhoneCall,
  Wallet,
  Home,
} from 'lucide-react';

interface NavSubItem {
  href: string;
  label: string;
  description: string;
  badge?: string;
  icon: React.ElementType;
}

interface NavGroup {
  id: string;
  label: string;
  href?: string;
  items?: NavSubItem[];
}

export const Header: React.FC = () => {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, enabledLanguages, availableLanguages, t } = useLanguage();
  const { user, isAdmin, logout, updateAvailability } = useAuth();
  const { isFeatureEnabled } = useFeatureControls();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [virtualCardsEnabled, setVirtualCardsEnabled] = useState(false);

  useEffect(() => {
    if (!user) {
      setVirtualCardsEnabled(false);
      return;
    }
    api
      .get('/cms/settings')
      .then((res) => {
        if (res.data?.settings?.enable_virtual_cards === 'true') {
          setVirtualCardsEnabled(true);
        }
      })
      .catch(() => {});
  }, [user]);

  // Authenticated home destination: Admin goes to secure Admin Portal, clients to /dashboard, guests to /
  const homeHref = user ? (isAdmin ? ADMIN_PORTAL_PATH : '/dashboard') : '/';
  const isHomeActive = pathname === homeHref || (!user && pathname === '/');

  const closeMenus = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    setOpenDropdown(null);
  };

  const langMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setLangMenuOpen(false);
    setUserMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  const authenticatedNavGroups: NavGroup[] = [
    {
      id: 'banking',
      label: 'Banking & Transfers',
      items: [
        ...(isFeatureEnabled('REMITTANCE')
          ? [
              {
                href: '/transfer',
                label: 'Global Money Transfer',
                description: 'Cross-border bank remittance across 8+ corridors',
                badge: 'FX Live',
                icon: Globe,
              },
            ]
          : []),
        ...(isFeatureEnabled('INTERNAL_P2P_TRANSFER')
          ? [
              {
                href: '/dashboard?tab=transfers',
                label: 'Account & QR Transfers',
                description: 'Instant zero-fee internal settlement via QR or AVR ID',
                badge: 'Instant',
                icon: QrCode,
              },
            ]
          : []),
        ...(virtualCardsEnabled && isFeatureEnabled('VIRTUAL_CARDS')
          ? [
              {
                href: '/dashboard?tab=card',
                label: 'Virtual Visa / Mastercard',
                description: 'Private BaaS card with live spending controls',
                icon: CreditCard,
              },
            ]
          : []),
        ...(isFeatureEnabled('INSTANT_SWAP')
          ? [
              {
                href: '/dashboard?tab=swap',
                label: 'Avora Pay & Instant Swap',
                description: 'Multi-currency treasury wallet & real-time FX swap',
                icon: Wallet,
              },
            ]
          : []),
      ],
    },
    {
      id: 'exchange',
      label: 'Exchange & Liquidity',
      items: [
        ...(isFeatureEnabled('P2P_TRADING')
          ? [
              {
                href: '/p2p',
                label: t('nav.p2p', 'P2P Escrow Marketplace'),
                description: 'Verified peer-to-peer USDT & local fiat order book',
                badge: 'Escrow',
                icon: ArrowRightLeft,
              },
            ]
          : []),
        ...(isFeatureEnabled('OTC_DESK')
          ? [
              {
                href: '/exchange',
                label: 'Institutional OTC Desk',
                description: 'High-volume escrow desks & verified local settlement',
                badge: 'OTC',
                icon: Building2,
              },
            ]
          : []),
        ...(isFeatureEnabled('BUY_CRYPTO_ONRAMP')
          ? [
              {
                href: '/buy-crypto',
                label: 'Buy Crypto Direct',
                description: 'Direct card, UPI & wire crypto purchasing',
                icon: Coins,
              },
            ]
          : []),
        {
          href: '/contact',
          label: 'Institutional Support Desk',
          description: '24/7 private client assistance & trade support',
          icon: PhoneCall,
        },
      ],
    },
    {
      id: 'wealth',
      label: 'Wealth & Markets',
      items: [
        ...(isFeatureEnabled('FD_PACKAGES')
          ? [
              {
                href: '/packages',
                label: t('nav.packages', 'Fixed Deposit Packages'),
                description: '1.0% monthly institutional yield with 6-month term',
                badge: '12% APY',
                icon: Package,
              },
            ]
          : []),
        ...(isFeatureEnabled('VENTURE_INVESTMENTS')
          ? [
              {
                href: '/investments',
                label: 'Startups & Venture Equity',
                description: 'Invest in vetted startups or list your venture for funding',
                badge: 'List Startup',
                icon: TrendingUp,
              },
            ]
          : []),
        ...(isFeatureEnabled('AVR_TOKEN_SALE')
          ? [
              {
                href: '/token',
                label: 'Avora Token ($AVR)',
                description: 'Early-access token allocation & Mainnet Genesis roadmap',
                badge: '$0.10',
                icon: Coins,
              },
            ]
          : []),
      ],
    },
    {
      id: 'company',
      label: 'Company',
      items: [
        {
          href: '/announcements',
          label: t('nav.blog', 'Announcements & News'),
          description: 'Market briefings, platform updates & AI financial news',
          badge: 'Latest',
          icon: BookOpen,
        },
        {
          href: '/strategy',
          label: t('nav.strategy', 'Institutional Strategy'),
          description: 'Double-entry ledger architecture & reserve governance',
          icon: ShieldCheck,
        },
        {
          href: '/how-it-works',
          label: 'Operating Model',
          description: 'End-to-end settlement, escrow & compliance workflows',
          icon: Sparkles,
        },
        {
          href: '/about',
          label: t('nav.about', 'About'),
          description: 'Institutional heritage and global banking presence',
          icon: Users,
        },
        {
          href: '/contact',
          label: t('nav.contact', 'Global Desks & Contact'),
          description: '24/7 private client desk & regional office directory',
          icon: PhoneCall,
        },
      ],
    },
  ].filter((g) => !g.items || g.items.length > 0);

  const guestNavGroups: NavGroup[] = [
    {
      id: 'about',
      label: t('nav.about', 'About Avora'),
      href: '/about',
    },
    {
      id: 'blog',
      label: t('nav.blog', 'Blogs & Announcements'),
      href: '/blog',
    },
    {
      id: 'contact',
      label: t('nav.contact', 'Contact & Desk'),
      href: '/contact',
    },
  ];

  const navGroups: NavGroup[] = user ? authenticatedNavGroups : guestNavGroups;
  const isOnAuthRoute = pathname === '/login' || pathname === '/register';

  const isPathActive = (href: string) => {
    const cleanHref = href.split('?')[0];
    if (cleanHref === '/') return pathname === '/';
    if (cleanHref === '/blog' && (pathname === '/announcements' || pathname.startsWith('/announcements/'))) {
      return true;
    }
    return pathname === cleanHref || pathname.startsWith(cleanHref + '/');
  };

  const isGroupActive = (group: NavGroup) => {
    if (group.href) return isPathActive(group.href);
    return group.items?.some((item) => isPathActive(item.href)) || false;
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl transition-colors">
      <div className="max-w-[1680px] w-full mx-auto px-2.5 sm:px-5 h-16 sm:h-20 flex items-center justify-between gap-1.5 sm:gap-2 min-[1620px]:gap-3 min-w-0">
        
        {/* AVORA BANK LOGO */}
        <Link
          href={homeHref}
          onClick={closeMenus}
          className="flex-shrink-0 flex items-center group"
          title={user ? (isAdmin ? 'Admin Command Center' : 'Investor Dashboard') : 'Avora Bank'}
        >
          <AvoraBankLogo size="sm" hideSubtitleOnMobile className="min-[1620px]:hidden" />
          <AvoraBankLogo size="md" className="hidden min-[1620px]:inline-flex" />
        </Link>

        {/* Desktop Categorized Navigation */}
        <nav ref={navRef} className="hidden xl:flex items-center gap-0.5 min-[1620px]:gap-1.5 min-w-0 shrink">
          <Link
            href={homeHref}
            onClick={closeMenus}
            className={`px-2 min-[1440px]:px-2.5 min-[1620px]:px-3.5 py-1.5 min-[1620px]:py-2 rounded-xl text-xs min-[1440px]:text-[13px] min-[1620px]:text-sm font-bold transition-all whitespace-nowrap shrink-0 ${
              isHomeActive
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-900'
            }`}
          >
            {t('nav.home', 'Home')}
          </Link>

          {navGroups.map((group) => {
            const active = isGroupActive(group);
            const isOpen = openDropdown === group.id;

            if (group.href && !group.items) {
              return (
                <Link
                  key={group.id}
                  href={group.href}
                  className={`px-2 min-[1440px]:px-2.5 min-[1620px]:px-3.5 py-1.5 min-[1620px]:py-2 rounded-xl text-xs min-[1440px]:text-[13px] min-[1620px]:text-sm font-bold transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-900'
                  }`}
                >
                  {group.label}
                </Link>
              );
            }

            return (
              <div
                key={group.id}
                className="relative"
                onMouseEnter={() => setOpenDropdown(group.id)}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={() => setOpenDropdown(isOpen ? null : group.id)}
                  className={`flex items-center gap-1 min-[1620px]:gap-1.5 px-2 min-[1440px]:px-2.5 min-[1620px]:px-3.5 py-1.5 min-[1620px]:py-2 rounded-xl text-xs min-[1440px]:text-[13px] min-[1620px]:text-sm font-bold transition-all whitespace-nowrap shrink-0 ${
                    active || isOpen
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-900'
                  }`}
                >
                  <span className="whitespace-nowrap">{group.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-emerald-500' : 'text-slate-400'
                    }`}
                  />
                </button>

                {isOpen && group.items && (
                  <div className="absolute left-0 top-full pt-2 w-[376px] max-w-[92vw] z-[60] animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const itemActive = isPathActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpenDropdown(null)}
                            className={`flex items-center gap-3 p-3 rounded-xl transition-all group ${
                              itemActive
                                ? 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                itemActive
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-emerald-500/10 group-hover:text-emerald-500'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2.5">
                                <span className="text-[13px] font-bold truncate leading-tight">{item.label}</span>
                                {item.badge && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold whitespace-nowrap shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2 mt-1">
                                {item.description}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right Controls (Client Portal Shortcut, Language, Theme, Auth) */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-[1620px]:gap-2 shrink-0">
          {user && (
            <Link
              href="/dashboard"
              className={`hidden md:inline-flex items-center gap-1.5 px-2 min-[1640px]:px-3 py-1.5 min-[1620px]:py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                pathname.startsWith('/dashboard')
                  ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
              }`}
              title="Open Client Portal"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-300" />
              <span className="hidden min-[1640px]:inline">Client Portal</span>
              <span className="min-[1640px]:hidden">Portal</span>
            </Link>
          )}

          {/* Language Selector (desktop/tablet top bar; also inside Mobile Drawer on <640px) */}
          <div className="relative hidden sm:block" ref={langMenuRef}>
            <button
              onClick={() => {
                setLangMenuOpen(!langMenuOpen);
                setUserMenuOpen(false);
              }}
              className="flex items-center gap-1 px-2 min-[1680px]:px-2.5 py-1.5 min-[1620px]:py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Select Language"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{(availableLanguages[language] || availableLanguages.en || languageNames.en)?.flag}</span>
              <span className="hidden min-[1680px]:inline">{(availableLanguages[language] || availableLanguages.en || languageNames.en)?.label}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-36 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1 z-[60]">
                {enabledLanguages.map((lng) => {
                  const meta = availableLanguages[lng];
                  if (!meta) return null;
                  return (
                    <button
                      key={lng}
                      onClick={() => {
                        setLanguage(lng);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                        language === lng ? 'text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50/50 dark:bg-emerald-950/30' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{meta.flag}</span>
                        <span>{meta.label}</span>
                      </span>
                      {language === lng && <div className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Theme Toggle (desktop/tablet top bar; also inside Mobile Drawer on <640px) */}
          <button
            onClick={toggleTheme}
            className="hidden sm:inline-flex p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Toggle Theme"
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {/* Live Available Balance Pill (Visible across every page) */}
          {user && <HeaderBalancePill />}

          {/* Customer Real-Time Notification Bell */}
          {user && <CustomerNotificationBell />}

          {/* User Auth or Menu */}
          {user ? (
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => {
                  setUserMenuOpen(!userMenuOpen);
                  setLangMenuOpen(false);
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-1 sm:gap-1.5 min-[1620px]:gap-2 p-1 sm:px-2 min-[1620px]:px-3 sm:py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/80 transition-all cursor-pointer"
              >
                <div className="relative w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-black shrink-0">
                  {user.firstName ? user.firstName[0].toUpperCase() : 'A'}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 ${
                      user.isAvailable === false ? 'bg-slate-400' : 'bg-emerald-500'
                    }`}
                    title={user.isAvailable === false ? 'P2P Marketplace Offline' : 'P2P Marketplace Online'}
                  />
                </div>
                <span className="hidden md:inline font-semibold truncate max-w-[74px] min-[1440px]:max-w-[92px] min-[1620px]:max-w-[115px]">
                  {user.firstName || user.email.split('@')[0]}
                </span>
                <ChevronDown className="hidden sm:block w-3 h-3 text-emerald-500 shrink-0" />
              </button>

              {userMenuOpen && (
                <div className="fixed inset-x-3 top-[68px] sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-72 sm:min-w-[288px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl py-2 z-[60]">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 space-y-1">
                    <p className="text-[11px] font-medium text-slate-400">Avora Private Banking</p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user.email}</p>
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 whitespace-nowrap">
                        <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                        {user.role}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                          user.isAvailable === false
                            ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            user.isAvailable === false ? 'bg-slate-400' : 'bg-emerald-500'
                          }`}
                        />
                        {user.isAvailable === false ? 'Offline' : 'Online'}
                      </span>
                    </div>
                  </div>

                  {/* Independent P2P Marketplace Availability Toggle */}
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-3 flex-nowrap">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        P2P Status
                      </span>
                      <button
                        type="button"
                        disabled={togglingAvailability}
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (togglingAvailability) return;
                          setTogglingAvailability(true);
                          try {
                            await updateAvailability(user.isAvailable === false);
                          } finally {
                            setTogglingAvailability(false);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-bold leading-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 ${
                          user.isAvailable === false
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            user.isAvailable === false ? 'bg-slate-400' : 'bg-emerald-500'
                          }`}
                        />
                        <span className="whitespace-nowrap">
                          {togglingAvailability
                            ? 'Updating...'
                            : user.isAvailable === false
                            ? 'Go Online'
                            : 'Mark Offline'}
                        </span>
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Controls P2P offer availability only (separate from your OTC Counter Open/Closed status).
                    </p>
                  </div>

                  <Link
                    href="/dashboard"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {t('nav.dashboard', 'Portfolio & Wallets')}
                  </Link>

                  <Link
                    href="/dashboard?tab=packages"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Package className="w-3.5 h-3.5 text-amber-500" />
                    My Investments & Tenure
                  </Link>

                  <Link
                    href="/dashboard?tab=transfers"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5 text-teal-500" />
                    Account & QR Transfers
                  </Link>

                  {virtualCardsEnabled && (
                    <Link
                      href="/dashboard?tab=card"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
                      Virtual Card Module
                    </Link>
                  )}

                  <Link
                    href="/dashboard?tab=support"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Landmark className="w-3.5 h-3.5 text-blue-500" />
                    Support Desk & Tickets
                  </Link>

                  {isAdmin && (
                    <Link
                      href={ADMIN_PORTAL_PATH}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors border-t border-slate-100 dark:border-slate-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {t('nav.admin', 'Admin Console')}
                    </Link>
                  )}

                  <button
                    onClick={() => logout()}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors border-t border-slate-100 dark:border-slate-800"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('nav.logout', 'Sign Out')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/login"
                replace={isOnAuthRoute}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {t('nav.login', 'Sign In')}
              </Link>
              <Link
                href="/register"
                replace={isOnAuthRoute}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 shadow-md transition-all"
              >
                {t('nav.register', 'Open Account')}
              </Link>
            </div>
          )}

          {/* Mobile Menu Button */}
          <button
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              setUserMenuOpen(false);
              setLangMenuOpen(false);
            }}
            className="xl:hidden p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle Mobile Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Categorized Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Mobile Quick Preferences (Language & Theme — keeps top mobile bar uncluttered so Bell/Avatar/Menu never clip) */}
          <div className="sm:hidden flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              {enabledLanguages.map((lng) => {
                const meta = availableLanguages[lng];
                if (!meta) return null;
                return (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setLanguage(lng)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      language === lng
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {meta.flag} {lng.toUpperCase()}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-700" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>

          {user && (
            <div className="space-y-3">
              <AvailableBalanceBanner mode="overview" currencies={['USD', 'USDT']} compact />
              <Link
                href="/dashboard"
                className="flex items-center justify-between px-4 py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow-md"
              >
                <span className="flex items-center gap-2">
                  <LayoutDashboard className="w-4 h-4" />
                  Open Client Portal & Wallets
                </span>
                <span className="text-xs bg-white/20 px-2 py-0.5 rounded-lg">Dashboard →</span>
              </Link>
            </div>
          )}

          {/* Mobile Home Link */}
          <Link
            href={homeHref}
            onClick={closeMenus}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${
              isHomeActive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
              <Home className="w-4 h-4" />
            </div>
            <span>{t('nav.home', 'Home')}</span>
          </Link>

          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1.5">
              {group.items ? (
                <>
                  <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.label}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isPathActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`flex items-center gap-3 p-2.5 rounded-xl text-xs font-bold transition-colors ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate">{item.label}</span>
                              {item.badge && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-md font-extrabold whitespace-nowrap shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-normal text-slate-500 dark:text-slate-400 leading-snug line-clamp-2 mt-0.5">
                              {item.description}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </>
              ) : (
                <Link
                  href={group.href || '/'}
                  onClick={closeMenus}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    isPathActive(group.href || '/')
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                    {group.id === 'about' ? (
                      <Users className="w-4 h-4" />
                    ) : group.id === 'contact' ? (
                      <PhoneCall className="w-4 h-4" />
                    ) : (
                      <BookOpen className="w-4 h-4" />
                    )}
                  </div>
                  <span>{group.label}</span>
                </Link>
              )}
            </div>
          ))}

          {!user && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              <Link
                href="/login"
                replace={isOnAuthRoute}
                className="w-full text-center py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {t('nav.login', 'Sign In')}
              </Link>
              <Link
                href="/register"
                replace={isOnAuthRoute}
                className="w-full text-center py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-md"
              >
                {t('nav.register', 'Open Account')}
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
