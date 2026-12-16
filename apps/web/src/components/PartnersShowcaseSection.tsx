'use client';

import React, { useEffect, useState } from 'react';
import { api, resolveMediaUrl } from '../lib/api';
import { Building2, ExternalLink, ShieldCheck } from 'lucide-react';

export interface PublicPartnerItem {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl?: string | null;
  category?: string | null;
}

interface PartnersShowcaseSectionProps {
  variant?: 'home' | 'about';
}

function getPartnerInitials(name: string): string {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'AB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function PartnersShowcaseSection({ variant = 'home' }: PartnersShowcaseSectionProps) {
  const [enabled, setEnabled] = useState(false);
  const [partners, setPartners] = useState<PublicPartnerItem[]>([]);
  const [failedLogoIds, setFailedLogoIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    api
      .get('/cms/partners')
      .then((res) => {
        if (!active) return;
        const data = res.data;
        if (data?.success && data?.enabled === true && Array.isArray(data?.partners)) {
          setEnabled(true);
          setPartners(data.partners);
        } else {
          setEnabled(false);
          setPartners([]);
        }
      })
      .catch(() => {
        if (!active) return;
        setEnabled(false);
        setPartners([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!enabled || partners.length === 0) {
    return null;
  }

  const wrapperClass =
    variant === 'home'
      ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
      : 'w-full';

  return (
    <section
      id="partners"
      aria-label="Strategic Partners"
      className={wrapperClass}
    >
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 backdrop-blur-md p-6 sm:p-10 space-y-8 shadow-sm">
        <div className="text-center max-w-3xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-mono text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>[STRATEGIC_PARTNERS // {partners.length}_VERIFIED]</span>
          </div>
          <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            Global Banking, Liquidity &amp; Technology Partners
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Institutions, settlement infrastructure providers, and ecosystem collaborators powering Avora Bank&apos;s multi-rail operations.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {partners.map((partner) => {
            const logoSrc = resolveMediaUrl(partner.logoUrl);
            const hasImageError = Boolean(failedLogoIds[partner.id]) || !logoSrc;

            const cardBody = (
              <div className="h-full p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/90 hover:border-emerald-500/50 hover:shadow-lg hover:shadow-emerald-500/5 transition-all flex flex-col justify-between gap-3 group">
                <div className="h-20 sm:h-24 w-full rounded-xl bg-slate-50 dark:bg-white/95 border border-slate-200/70 dark:border-slate-800/30 p-3 flex items-center justify-center overflow-hidden">
                  {hasImageError ? (
                    <div className="flex flex-col items-center justify-center gap-1 text-slate-500">
                      <Building2 className="w-5 h-5 text-emerald-600" />
                      <span className="text-xs font-black tracking-wider text-slate-700">
                        {getPartnerInitials(partner.name)}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={logoSrc}
                      alt={`${partner.name} logo`}
                      loading="lazy"
                      onError={() =>
                        setFailedLogoIds((prev) => ({ ...prev, [partner.id]: true }))
                      }
                      className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </div>

                <div className="text-center space-y-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 flex items-center justify-center gap-1">
                    <span>{partner.name}</span>
                    {partner.websiteUrl && (
                      <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-emerald-500 shrink-0 transition-colors" />
                    )}
                  </div>
                  {partner.category && (
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                      {partner.category}
                    </div>
                  )}
                </div>
              </div>
            );

            if (partner.websiteUrl) {
              return (
                <a
                  key={partner.id}
                  href={partner.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block h-full focus:outline-none focus:ring-2 focus:ring-emerald-500/60 rounded-2xl"
                >
                  {cardBody}
                </a>
              );
            }

            return (
              <div key={partner.id} className="h-full">
                {cardBody}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
