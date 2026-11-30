export const STARTUP_CATEGORIES = [
  'FinTech',
  'AI',
  'SaaS',
  'Web3 / Blockchain',
  'Healthcare',
  'EdTech',
  'E-commerce',
  'Real Estate',
  'CleanTech',
  'Manufacturing',
  'Consumer',
  'Logistics & Supply Chain',
  'Agritech',
  'Cybersecurity',
  'Media & Entertainment',
  'Other',
] as const;

export const FUNDING_STAGES = [
  'Pre-Seed',
  'Seed',
  'Series A',
  'Series B+',
  'Growth / Profitable SME',
  'Revenue-Stage',
] as const;

export function formatDealTypeLabel(dealType?: string | null): string {
  const norm = String(dealType || '').toUpperCase();
  if (norm === 'DEBT_LOAN' || norm === 'DEBT') return 'Loan / Debt';
  if (norm === 'HYBRID_OTHER' || norm === 'HYBRID' || norm === 'REVENUE_SHARE') return 'Hybrid / Other';
  return 'Equity Investment';
}
