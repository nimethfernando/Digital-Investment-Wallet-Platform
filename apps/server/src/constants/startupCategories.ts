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

export type StartupCategory = (typeof STARTUP_CATEGORIES)[number];

export const FUNDING_STAGES = [
  'Pre-Seed',
  'Seed',
  'Series A',
  'Series B+',
  'Growth / Profitable SME',
  'Revenue-Stage',
] as const;

export function parseCategoryList(raw: unknown, fallback?: string | null): string[] {
  const result: string[] = [];
  const pushClean = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    const canonical = STARTUP_CATEGORIES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
    const finalVal = canonical || trimmed.slice(0, 80);
    if (!result.some((existing) => existing.toLowerCase() === finalVal.toLowerCase())) {
      result.push(finalVal);
    }
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        item.split(',').forEach(pushClean);
      }
    }
  } else if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string') pushClean(item);
          }
        }
      } catch {
        trimmed.split(',').forEach(pushClean);
      }
    } else {
      trimmed.split(',').forEach(pushClean);
    }
  }

  if (result.length === 0 && fallback && fallback.trim()) {
    fallback.split(',').forEach(pushClean);
  }

  return result;
}
