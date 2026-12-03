'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

export type FrontendFeatureStatus =
  | 'ENABLED'
  | 'DISABLED'
  | 'MAINTENANCE'
  | 'RESTRICTED'
  | 'TEMPORARILY_SUSPENDED';

export interface FrontendFeatureControl {
  key: string;
  label: string;
  category: string;
  description: string;
  parentKey: string | null;
  routes?: string[];
  status: FrontendFeatureStatus;
  enabled: boolean;
  effectiveStatus: FrontendFeatureStatus;
  effectiveEnabled: boolean;
  inheritedFromParent: string | null;
  blockedByEmergency: boolean;
  isSensitive: boolean;
  reason: string | null;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  autoEnable: boolean;
  pendingTxPolicy: 'ALLOW_COMPLETION' | 'BLOCK_ALL' | 'ADMIN_ONLY';
}

export interface FrontendEmergencyState {
  active: boolean;
  affectedGroups: string[];
  reason: string | null;
  pendingTxPolicy: 'ALLOW_COMPLETION' | 'BLOCK_ALL' | 'ADMIN_ONLY';
  activatedAt: string | null;
  autoDisableAt: string | null;
}

const FEATURE_ALIASES: Record<string, string> = {
  P2P_ENABLED: 'P2P_TRADING',
  OTC_ENABLED: 'OTC_DESK',
  FD_ENABLED: 'FD_PACKAGES',
  STARTUP_INVESTMENT_ENABLED: 'VENTURE_INVESTMENTS',
  DEPOSITS_ENABLED: 'DEPOSITS',
  WITHDRAWALS_ENABLED: 'WITHDRAWALS',
  UPI_ENABLED: 'GATEWAY_UPI_IMPS',
  CARD_PAYMENTS_ENABLED: 'GATEWAY_CARD_PAYMENT',
  CRYPTO_PAYMENTS_ENABLED: 'GATEWAY_CRYPTO_ONCHAIN',
  REMITTANCE_ENABLED: 'REMITTANCE',
};

const DEFAULT_DISABLED_FEATURES = new Set<string>(['REMITTANCE']);

const ROUTE_TO_FEATURE_KEY: Array<{ prefix: string; key: string; excludePrefixes?: string[] }> = [
  { prefix: '/p2p', key: 'P2P_TRADING' },
  { prefix: '/exchange', key: 'OTC_DESK' },
  { prefix: '/packages', key: 'FD_PACKAGES' },
  { prefix: '/investments', key: 'VENTURE_INVESTMENTS' },
  { prefix: '/transfer', key: 'REMITTANCE', excludePrefixes: ['/transfer/track'] },
  { prefix: '/buy-crypto', key: 'BUY_CRYPTO_ONRAMP' },
  { prefix: '/token', key: 'AVR_TOKEN_SALE' },
];

interface FeatureControlContextValue {
  features: FrontendFeatureControl[];
  featureMap: Record<string, FrontendFeatureControl>;
  emergency: FrontendEmergencyState;
  isLoaded: boolean;
  isFeatureEnabled: (key: string) => boolean;
  getFeature: (key: string) => FrontendFeatureControl | null;
  getDisabledFeatureForPath: (pathname: string) => FrontendFeatureControl | null;
  refreshFeatures: () => Promise<void>;
}

const DEFAULT_EMERGENCY: FrontendEmergencyState = {
  active: false,
  affectedGroups: [],
  reason: null,
  pendingTxPolicy: 'ALLOW_COMPLETION',
  activatedAt: null,
  autoDisableAt: null,
};

const FeatureControlContext = createContext<FeatureControlContextValue>({
  features: [],
  featureMap: {},
  emergency: DEFAULT_EMERGENCY,
  isLoaded: false,
  isFeatureEnabled: () => true,
  getFeature: () => null,
  getDisabledFeatureForPath: () => null,
  refreshFeatures: async () => {},
});

export const FeatureControlProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [features, setFeatures] = useState<FrontendFeatureControl[]>([]);
  const [featureMap, setFeatureMap] = useState<Record<string, FrontendFeatureControl>>({});
  const [emergency, setEmergency] = useState<FrontendEmergencyState>(DEFAULT_EMERGENCY);
  const [isLoaded, setIsLoaded] = useState(false);

  const refreshFeatures = useCallback(async () => {
    try {
      const res = await api.get('/cms/feature-flags');
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        const list: FrontendFeatureControl[] = Array.isArray(d.features) ? d.features : [];
        const map: Record<string, FrontendFeatureControl> = d.featureMap || {};
        if (Object.keys(map).length === 0) {
          for (const f of list) map[f.key] = f;
        }
        setFeatures(list);
        setFeatureMap(map);
        if (d.emergency) {
          setEmergency({ ...DEFAULT_EMERGENCY, ...d.emergency });
        }
      }
    } catch {
      // Keep last known flags on transient network errors
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshFeatures();
    const interval = setInterval(refreshFeatures, 45_000);
    const onFocus = () => refreshFeatures();
    const onCustomUpdate = () => refreshFeatures();

    window.addEventListener('focus', onFocus);
    window.addEventListener('avora-feature-flags-updated', onCustomUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('avora-feature-flags-updated', onCustomUpdate);
    };
  }, [refreshFeatures, user?.id, user?.role]);

  const getFeature = useCallback(
    (rawKey: string): FrontendFeatureControl | null => {
      const norm = String(rawKey || '').trim().toUpperCase();
      const key = FEATURE_ALIASES[norm] || norm;
      return featureMap[key] || null;
    },
    [featureMap]
  );

  const isFeatureEnabled = useCallback(
    (rawKey: string): boolean => {
      const norm = String(rawKey || '').trim().toUpperCase();
      const key = FEATURE_ALIASES[norm] || norm;
      const feat = featureMap[key];
      if (!feat) return !DEFAULT_DISABLED_FEATURES.has(key);
      return feat.effectiveEnabled !== false;
    },
    [featureMap]
  );

  const getDisabledFeatureForPath = useCallback(
    (pathname: string): FrontendFeatureControl | null => {
      const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
      for (const mapping of ROUTE_TO_FEATURE_KEY) {
        if (mapping.excludePrefixes?.some((ex) => clean === ex || clean.startsWith(`${ex}/`))) {
          continue;
        }
        if (clean === mapping.prefix || clean.startsWith(`${mapping.prefix}/`)) {
          const feat = getFeature(mapping.key);
          if (feat && !feat.effectiveEnabled) {
            return feat;
          }
        }
      }
      // Also honor routes[] on dynamically registered custom modules
      for (const feat of features) {
        if (!feat.effectiveEnabled && Array.isArray(feat.routes)) {
          for (const r of feat.routes) {
            const cleanRoute = String(r || '').split('?')[0].replace(/\/+$/, '');
            if (cleanRoute && (clean === cleanRoute || clean.startsWith(`${cleanRoute}/`))) {
              return feat;
            }
          }
        }
      }
      return null;
    },
    [features, getFeature]
  );

  const value = useMemo(
    () => ({
      features,
      featureMap,
      emergency,
      isLoaded,
      isFeatureEnabled,
      getFeature,
      getDisabledFeatureForPath,
      refreshFeatures,
    }),
    [features, featureMap, emergency, isLoaded, isFeatureEnabled, getFeature, getDisabledFeatureForPath, refreshFeatures]
  );

  return <FeatureControlContext.Provider value={value}>{children}</FeatureControlContext.Provider>;
};

export const useFeatureControls = () => useContext(FeatureControlContext);
