import { EventEmitter } from 'events';
import Decimal from 'decimal.js';
import { prisma } from '../lib/prisma';
import { rateService } from './rate.service';

export type ActivityCategory =
  | 'CRYPTO_BUY'
  | 'CRYPTO_SELL'
  | 'EXCHANGE_SWAP'
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'P2P'
  | 'OTC'
  | 'FIXED_DEPOSIT'
  | 'STARTUP_INVESTMENT'
  | 'REMITTANCE'
  | 'FEE'
  | 'SYSTEM';

export type ActivityAction =
  | 'BUY'
  | 'SELL'
  | 'SWAP'
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'TRANSFER'
  | 'INVEST'
  | 'REDEMPTION'
  | 'FEE'
  | 'SYSTEM';

export type ActivityStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'PARTIAL'
  | 'DUPLICATE'
  | 'EXPIRED';

export type ActivityEdgeCaseFlag =
  | 'NONE'
  | 'PENDING'
  | 'FAILED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'PARTIAL'
  | 'DUPLICATE'
  | 'BLOCKED'
  | 'HIGH_RISK';

export interface RecordAdminTxEventInput {
  referenceCode: string;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  category: ActivityCategory;
  action: ActivityAction;
  asset: string;
  amount: string | number;
  counterAsset?: string | null;
  counterAmount?: string | number | null;
  fiatValueUsd?: string | number | null;
  feeAmount?: string | number | null;
  feeCurrency?: string | null;
  status: ActivityStatus;
  paymentStatus?: string | null;
  lifecycleStage?: string | null;
  balanceBefore?: string | number | null;
  balanceAfter?: string | number | null;
  balanceDelta?: string | null;
  txHash?: string | null;
  paymentMethod?: string | null;
  edgeCaseFlag?: ActivityEdgeCaseFlag | null;
  summary: string;
  metadata?: Record<string, any> | null;
}

export interface AdminTxEventPayload {
  id: string;
  referenceCode: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  category: ActivityCategory;
  action: ActivityAction;
  asset: string;
  amount: string;
  counterAsset: string | null;
  counterAmount: string | null;
  fiatValueUsd: string;
  feeAmount: string | null;
  feeCurrency: string | null;
  status: ActivityStatus;
  paymentStatus: string;
  lifecycleStage: string;
  balanceBefore: string | null;
  balanceAfter: string | null;
  balanceDelta: string | null;
  txHash: string | null;
  paymentMethod: string | null;
  edgeCaseFlag: ActivityEdgeCaseFlag;
  summary: string;
  metadata: Record<string, any> | null;
  createdAt: string;
}

const FIAT_AND_STABLE = new Set(['USD', 'USDT', 'USDC', 'EUR', 'GBP', 'INR', 'AED', 'GEL', 'LKR', 'SGD', 'AUD', 'CAD']);
const VOLATILE_CRYPTO = new Set(['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'LTC', 'AVAX', 'DOT', 'MATIC', 'TRX', 'TON', 'AVR']);
// Newly submitted unapproved withdrawal requests belong strictly in Alerts & Pending Queue + Settlements,
// and only enter Live Transactions once Admin approves, settles, or rejects them.
const EXCLUDE_UNAPPROVED_WITHDRAWALS_SQL =
  "NOT (category = 'WITHDRAWAL' AND status = 'PENDING' AND paymentStatus IN ('REQUESTED', 'PENDING', 'UNDER_REVIEW'))";

export function classifySwapAction(fromCurrency: string, toCurrency: string): {
  category: ActivityCategory;
  action: ActivityAction;
  primaryAsset: string;
} {
  const from = String(fromCurrency || '').toUpperCase();
  const to = String(toCurrency || '').toUpperCase();
  if (FIAT_AND_STABLE.has(from) && VOLATILE_CRYPTO.has(to)) {
    return { category: 'CRYPTO_BUY', action: 'BUY', primaryAsset: to };
  }
  if (VOLATILE_CRYPTO.has(from) && FIAT_AND_STABLE.has(to)) {
    return { category: 'CRYPTO_SELL', action: 'SELL', primaryAsset: from };
  }
  if (from === 'USD' && (to === 'USDT' || to === 'USDC')) {
    return { category: 'CRYPTO_BUY', action: 'BUY', primaryAsset: to };
  }
  if ((from === 'USDT' || from === 'USDC') && to === 'USD') {
    return { category: 'CRYPTO_SELL', action: 'SELL', primaryAsset: from };
  }
  return { category: 'EXCHANGE_SWAP', action: 'SWAP', primaryAsset: to };
}

class AdminActivityStreamService {
  private emitter = new EventEmitter();
  private schemaReady = false;
  private backfilled = false;

  constructor() {
    this.emitter.setMaxListeners(200);
  }

  onEvent(listener: (event: AdminTxEventPayload) => void): () => void {
    this.emitter.on('tx_event', listener);
    return () => {
      this.emitter.off('tx_event', listener);
    };
  }

  async ensureSchema(): Promise<void> {
    if (this.schemaReady) return;
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS diw_admin_tx_events (
          id VARCHAR(48) NOT NULL PRIMARY KEY,
          referenceCode VARCHAR(128) NOT NULL,
          userId VARCHAR(64) NULL,
          userEmail VARCHAR(191) NOT NULL DEFAULT 'System',
          userName VARCHAR(191) NOT NULL DEFAULT 'Platform User',
          category VARCHAR(40) NOT NULL,
          action VARCHAR(32) NOT NULL,
          asset VARCHAR(24) NOT NULL,
          amount DECIMAL(28, 8) NOT NULL DEFAULT 0,
          counterAsset VARCHAR(24) NULL,
          counterAmount DECIMAL(28, 8) NULL,
          fiatValueUsd DECIMAL(20, 2) NOT NULL DEFAULT 0.00,
          feeAmount DECIMAL(20, 8) NULL,
          feeCurrency VARCHAR(24) NULL,
          status VARCHAR(32) NOT NULL,
          paymentStatus VARCHAR(64) NOT NULL DEFAULT 'RECORDED',
          lifecycleStage VARCHAR(128) NOT NULL DEFAULT 'Recorded',
          balanceBefore DECIMAL(28, 8) NULL,
          balanceAfter DECIMAL(28, 8) NULL,
          balanceDelta VARCHAR(160) NULL,
          txHash VARCHAR(255) NULL,
          paymentMethod VARCHAR(64) NULL,
          edgeCaseFlag VARCHAR(32) NOT NULL DEFAULT 'NONE',
          summary TEXT NOT NULL,
          metadata LONGTEXT NULL,
          createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX idx_ate_created (createdAt),
          INDEX idx_ate_ref (referenceCode),
          INDEX idx_ate_user (userId),
          INDEX idx_ate_status (status),
          INDEX idx_ate_cat_act (category, action),
          INDEX idx_ate_asset (asset),
          INDEX idx_ate_edge (edgeCaseFlag)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      this.schemaReady = true;
    } catch (err: any) {
      console.warn('[AdminActivityStream] ensureSchema warning:', err?.message || err);
    }
  }

  private safeDecimalStr(val: string | number | null | undefined, dp = 8): string | null {
    if (val === null || val === undefined || val === '') return null;
    try {
      const d = new Decimal(String(val));
      if (!d.isFinite()) return null;
      return d.toFixed(dp);
    } catch {
      return null;
    }
  }

  private deriveEdgeCase(status: ActivityStatus, explicit?: ActivityEdgeCaseFlag | null): ActivityEdgeCaseFlag {
    if (explicit && explicit !== 'NONE') return explicit;
    if (status === 'FAILED') return 'FAILED';
    if (status === 'REJECTED') return 'REJECTED';
    if (status === 'CANCELLED') return 'CANCELLED';
    if (status === 'PARTIAL') return 'PARTIAL';
    if (status === 'DUPLICATE') return 'DUPLICATE';
    if (status === 'PENDING') return 'PENDING';
    return 'NONE';
  }

  private async estimateUsdValue(asset: string, amount: string | number): Promise<string> {
    try {
      const cur = String(asset || 'USD').toUpperCase();
      const dec = new Decimal(String(amount || 0));
      if (!dec.isFinite() || dec.isZero()) return '0.00';
      if (cur === 'USD' || cur === 'USDT' || cur === 'USDC') {
        return dec.abs().toFixed(2);
      }
      const live = await rateService.getLiveRates().catch(() => null);
      const perUsd = live?.rates?.[cur];
      if (perUsd && Number(perUsd) > 0) {
        return dec.abs().dividedBy(new Decimal(String(perUsd))).toFixed(2);
      }
      return '0.00';
    } catch {
      return '0.00';
    }
  }

  /**
   * Authoritatively record a backend transaction lifecycle event to DB and broadcast to all live Admin SSE clients.
   * Never invoked directly by client endpoints; only called from verified backend services/controllers.
   */
  async recordEvent(input: RecordAdminTxEventInput): Promise<AdminTxEventPayload | null> {
    try {
      await this.ensureSchema();

      let userEmail = (input.userEmail || '').trim();
      let userName = (input.userName || '').trim();
      const userId = input.userId ? String(input.userId) : null;

      if (userId && (!userEmail || !userName)) {
        const u = await prisma.user
          .findUnique({
            where: { id: userId },
            select: { email: true, firstName: true, lastName: true, displayName: true },
          })
          .catch(() => null);
        if (u) {
          userEmail = userEmail || u.email || 'Unknown';
          const full = `${u.firstName || ''} ${u.lastName || ''}`.trim();
          userName = userName || full || u.displayName || u.email || 'Platform User';
        }
      }
      if (!userEmail) userEmail = 'system@avorabank.com';
      if (!userName) userName = userEmail;

      const asset = String(input.asset || 'USD').toUpperCase().slice(0, 24);
      const amountFixed = this.safeDecimalStr(input.amount, 8) || '0.00000000';
      const counterAsset = input.counterAsset ? String(input.counterAsset).toUpperCase().slice(0, 24) : null;
      const counterAmountFixed = this.safeDecimalStr(input.counterAmount, 8);
      const fiatValueUsd =
        input.fiatValueUsd !== undefined && input.fiatValueUsd !== null && input.fiatValueUsd !== ''
          ? this.safeDecimalStr(input.fiatValueUsd, 2) || '0.00'
          : await this.estimateUsdValue(asset, amountFixed);
      const feeAmountFixed = this.safeDecimalStr(input.feeAmount, 8);
      const feeCurrency = input.feeCurrency ? String(input.feeCurrency).toUpperCase().slice(0, 24) : null;
      const balanceBeforeFixed = this.safeDecimalStr(input.balanceBefore, 8);
      const balanceAfterFixed = this.safeDecimalStr(input.balanceAfter, 8);
      const status = input.status;
      const edgeCaseFlag = this.deriveEdgeCase(status, input.edgeCaseFlag);
      const paymentStatus = String(input.paymentStatus || status).slice(0, 64);
      const lifecycleStage = String(input.lifecycleStage || status).slice(0, 128);
      const txHash = input.txHash ? String(input.txHash).trim().slice(0, 255) : null;
      const paymentMethod = input.paymentMethod ? String(input.paymentMethod).trim().slice(0, 64) : null;
      const balanceDelta = input.balanceDelta ? String(input.balanceDelta).slice(0, 160) : null;
      const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const now = new Date();
      const metadataStr = input.metadata ? JSON.stringify(input.metadata) : null;

      await prisma.$executeRawUnsafe(
        `INSERT INTO diw_admin_tx_events (
          id, referenceCode, userId, userEmail, userName,
          category, action, asset, amount, counterAsset, counterAmount,
          fiatValueUsd, feeAmount, feeCurrency, status, paymentStatus,
          lifecycleStage, balanceBefore, balanceAfter, balanceDelta,
          txHash, paymentMethod, edgeCaseFlag, summary, metadata, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        String(input.referenceCode || id).slice(0, 128),
        userId,
        userEmail.slice(0, 191),
        userName.slice(0, 191),
        input.category,
        input.action,
        asset,
        amountFixed,
        counterAsset,
        counterAmountFixed,
        fiatValueUsd,
        feeAmountFixed,
        feeCurrency,
        status,
        paymentStatus,
        lifecycleStage,
        balanceBeforeFixed,
        balanceAfterFixed,
        balanceDelta,
        txHash,
        paymentMethod,
        edgeCaseFlag,
        String(input.summary || '').slice(0, 2000),
        metadataStr,
        now
      );

      const payload: AdminTxEventPayload = {
        id,
        referenceCode: String(input.referenceCode || id),
        userId,
        userEmail,
        userName,
        category: input.category,
        action: input.action,
        asset,
        amount: amountFixed,
        counterAsset,
        counterAmount: counterAmountFixed,
        fiatValueUsd,
        feeAmount: feeAmountFixed,
        feeCurrency,
        status,
        paymentStatus,
        lifecycleStage,
        balanceBefore: balanceBeforeFixed,
        balanceAfter: balanceAfterFixed,
        balanceDelta,
        txHash,
        paymentMethod,
        edgeCaseFlag,
        summary: String(input.summary || ''),
        metadata: input.metadata || null,
        createdAt: now.toISOString(),
      };

      this.emitter.emit('tx_event', payload);
      return payload;
    } catch (err: any) {
      console.warn('[AdminActivityStream] recordEvent non-fatal error:', err?.message || err);
      return null;
    }
  }

  /**
   * One-time seed of recent authoritative ledger Transactions/Deposits/Withdrawals into diw_admin_tx_events
   * if the events table is empty so Admin immediately sees rich historical data alongside live events.
   */
  private async backfillIfEmpty(): Promise<void> {
    if (this.backfilled) return;
    await this.ensureSchema();
    try {
      const cntRows = (await prisma.$queryRawUnsafe(`SELECT COUNT(*) as cnt FROM diw_admin_tx_events`)) as any[];
      if (Number(cntRows?.[0]?.cnt || 0) > 0) {
        this.backfilled = true;
        return;
      }

      const [recentTxs, recentDeps, recentWths] = await Promise.all([
        prisma.transaction
          .findMany({
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
            orderBy: { createdAt: 'desc' },
            take: 40,
          })
          .catch(() => []),
        prisma.depositRequest
          .findMany({
            where: { status: { in: ['PENDING', 'REJECTED'] } },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
            orderBy: { createdAt: 'desc' },
            take: 20,
          })
          .catch(() => []),
        prisma.withdrawalRequest
          .findMany({
            where: { status: { in: ['APPROVED', 'SETTLED', 'REJECTED'] } },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
            orderBy: { createdAt: 'desc' },
            take: 20,
          })
          .catch(() => []),
      ]);

      for (const tx of recentTxs) {
        const typeStr = String(tx.type);
        // Never seed unapproved pending withdrawal requests into Live Transactions
        if (typeStr === 'WITHDRAWAL_REQUEST' && tx.status === 'PENDING') {
          continue;
        }
        const cur = String(tx.currency || 'USD').toUpperCase();
        let category: ActivityCategory = 'SYSTEM';
        let action: ActivityAction = 'SYSTEM';
        if (typeStr.includes('SWAP')) {
          category = VOLATILE_CRYPTO.has(cur) ? 'CRYPTO_BUY' : 'EXCHANGE_SWAP';
          action = 'SWAP';
        } else if (typeStr.includes('DEPOSIT')) {
          category = 'DEPOSIT';
          action = 'DEPOSIT';
        } else if (typeStr.includes('WITHDRAWAL')) {
          category = 'WITHDRAWAL';
          action = 'WITHDRAWAL';
        } else if (typeStr.includes('P2P')) {
          category = 'P2P';
          action = 'TRANSFER';
        } else if (typeStr.includes('INVESTMENT')) {
          category = 'STARTUP_INVESTMENT';
          action = 'INVEST';
        } else if (typeStr.includes('PACKAGE') || typeStr.includes('RETURN') || typeStr.includes('PRINCIPAL')) {
          category = 'FIXED_DEPOSIT';
          action = typeStr.includes('PURCHASE') ? 'INVEST' : 'REDEMPTION';
        } else if (typeStr.includes('FEE')) {
          category = 'FEE';
          action = 'FEE';
        }

        const st: ActivityStatus =
          tx.status === 'COMPLETED' ? 'COMPLETED' : tx.status === 'FAILED' ? 'FAILED' : 'PENDING';
        const fullName = `${tx.user?.firstName || ''} ${tx.user?.lastName || ''}`.trim() || tx.user?.email || 'User';
        const id = `evt_seed_tx_${tx.id.slice(0, 20)}`;
        const usdVal = await this.estimateUsdValue(cur, tx.amount.toString());

        await prisma
          .$executeRawUnsafe(
            `INSERT IGNORE INTO diw_admin_tx_events (
              id, referenceCode, userId, userEmail, userName,
              category, action, asset, amount, fiatValueUsd,
              status, paymentStatus, lifecycleStage, balanceBefore, balanceAfter,
              txHash, paymentMethod, edgeCaseFlag, summary, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            id,
            tx.settlementReference || tx.transactionCode,
            tx.userId,
            tx.user?.email || 'user@avorabank.com',
            fullName,
            category,
            action,
            cur,
            new Decimal(tx.amount.toString()).toFixed(8),
            usdVal,
            st,
            st,
            st === 'COMPLETED' ? 'Ledger Settled' : st,
            new Decimal(tx.balanceBefore.toString()).toFixed(8),
            new Decimal(tx.balanceAfter.toString()).toFixed(8),
            tx.settlementReference || null,
            typeStr,
            st === 'FAILED' ? 'FAILED' : 'NONE',
            tx.notes || `${typeStr} ${tx.amount.toString()} ${cur}`,
            tx.createdAt
          )
          .catch(() => {});
      }

      for (const dep of recentDeps) {
        const fullName = `${dep.user?.firstName || ''} ${dep.user?.lastName || ''}`.trim() || dep.user?.email || 'User';
        const st: ActivityStatus = dep.status === 'REJECTED' ? 'REJECTED' : 'PENDING';
        const usdVal = await this.estimateUsdValue(dep.currency, dep.amount.toString());
        await prisma
          .$executeRawUnsafe(
            `INSERT IGNORE INTO diw_admin_tx_events (
              id, referenceCode, userId, userEmail, userName,
              category, action, asset, amount, fiatValueUsd,
              status, paymentStatus, lifecycleStage, txHash, paymentMethod,
              edgeCaseFlag, summary, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            `evt_seed_dep_${dep.id.slice(0, 19)}`,
            dep.depositCode,
            dep.userId,
            dep.user?.email || 'user@avorabank.com',
            fullName,
            'DEPOSIT',
            'DEPOSIT',
            dep.currency,
            new Decimal(dep.amount.toString()).toFixed(8),
            usdVal,
            st,
            dep.trackingStatus || dep.status,
            st === 'REJECTED' ? 'Deposit Rejected' : 'Awaiting Payment / Admin Review',
            dep.txHashOrRef || null,
            dep.depositMethod,
            st === 'REJECTED' ? 'REJECTED' : 'PENDING',
            `${dep.depositMethod} deposit ${dep.depositCode}: ${dep.amount.toString()} ${dep.currency} (${dep.trackingStatus || dep.status})`,
            dep.createdAt
          )
          .catch(() => {});
      }

      for (const wth of recentWths) {
        const fullName = `${wth.user?.firstName || ''} ${wth.user?.lastName || ''}`.trim() || wth.user?.email || 'User';
        const st: ActivityStatus =
          wth.status === 'SETTLED'
            ? 'COMPLETED'
            : wth.status === 'REJECTED'
            ? 'REJECTED'
            : 'PROCESSING';
        const usdVal = await this.estimateUsdValue(wth.currency, wth.amount.toString());
        const stageLabel =
          wth.status === 'SETTLED'
            ? '3/3 Settled & Payout Dispatched'
            : wth.status === 'REJECTED'
            ? 'Withdrawal Rejected & Refunded'
            : '2/3 Approved by Admin — Queued for Payout Dispatch';
        await prisma
          .$executeRawUnsafe(
            `INSERT IGNORE INTO diw_admin_tx_events (
              id, referenceCode, userId, userEmail, userName,
              category, action, asset, amount, fiatValueUsd,
              status, paymentStatus, lifecycleStage, txHash, paymentMethod,
              edgeCaseFlag, summary, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            `evt_seed_wth_${wth.id.slice(0, 19)}`,
            wth.requestCode,
            wth.userId,
            wth.user?.email || 'user@avorabank.com',
            fullName,
            'WITHDRAWAL',
            'WITHDRAWAL',
            wth.currency,
            new Decimal(wth.amount.toString()).toFixed(8),
            usdVal,
            st,
            wth.status,
            stageLabel,
            wth.settlementReference || null,
            wth.payoutMethod,
            st === 'REJECTED' ? 'REJECTED' : 'NONE',
            `${wth.payoutMethod} withdrawal ${wth.requestCode}: ${wth.amount.toString()} ${wth.currency} (${wth.status})`,
            wth.createdAt
          )
          .catch(() => {});
      }

      this.backfilled = true;
    } catch {
      this.backfilled = true;
    }
  }

  private formatRow(r: any): AdminTxEventPayload {
    let parsedMeta: Record<string, any> | null = null;
    if (r.metadata) {
      try {
        parsedMeta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
      } catch {
        parsedMeta = null;
      }
    }
    return {
      id: String(r.id),
      referenceCode: String(r.referenceCode || ''),
      userId: r.userId ? String(r.userId) : null,
      userEmail: String(r.userEmail || 'system@avorabank.com'),
      userName: String(r.userName || r.userEmail || 'User'),
      category: r.category as ActivityCategory,
      action: r.action as ActivityAction,
      asset: String(r.asset || 'USD'),
      amount: r.amount !== null && r.amount !== undefined ? String(r.amount) : '0',
      counterAsset: r.counterAsset ? String(r.counterAsset) : null,
      counterAmount: r.counterAmount !== null && r.counterAmount !== undefined ? String(r.counterAmount) : null,
      fiatValueUsd: r.fiatValueUsd !== null && r.fiatValueUsd !== undefined ? String(r.fiatValueUsd) : '0.00',
      feeAmount: r.feeAmount !== null && r.feeAmount !== undefined ? String(r.feeAmount) : null,
      feeCurrency: r.feeCurrency ? String(r.feeCurrency) : null,
      status: r.status as ActivityStatus,
      paymentStatus: String(r.paymentStatus || r.status),
      lifecycleStage: String(r.lifecycleStage || r.status),
      balanceBefore: r.balanceBefore !== null && r.balanceBefore !== undefined ? String(r.balanceBefore) : null,
      balanceAfter: r.balanceAfter !== null && r.balanceAfter !== undefined ? String(r.balanceAfter) : null,
      balanceDelta: r.balanceDelta ? String(r.balanceDelta) : null,
      txHash: r.txHash ? String(r.txHash) : null,
      paymentMethod: r.paymentMethod ? String(r.paymentMethod) : null,
      edgeCaseFlag: (r.edgeCaseFlag || 'NONE') as ActivityEdgeCaseFlag,
      summary: String(r.summary || ''),
      metadata: parsedMeta,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : new Date(r.createdAt).toISOString(),
    };
  }

  /**
   * Server-side paginated & filtered authoritative transaction activity feed for Admin Panel
   */
  async listEvents(params?: {
    page?: number | string;
    limit?: number | string;
    status?: string;
    category?: string;
    action?: string;
    asset?: string;
    edgeCasesOnly?: boolean;
    search?: string;
    since?: string;
  }) {
    await this.ensureSchema();
    await this.backfillIfEmpty();

    const conditions: string[] = [EXCLUDE_UNAPPROVED_WITHDRAWALS_SQL];
    const values: any[] = [];

    if (params?.status && params.status !== 'ALL') {
      conditions.push('status = ?');
      values.push(String(params.status).toUpperCase());
    }
    if (params?.category && params.category !== 'ALL') {
      conditions.push('category = ?');
      values.push(String(params.category).toUpperCase());
    }
    if (params?.action && params.action !== 'ALL') {
      conditions.push('action = ?');
      values.push(String(params.action).toUpperCase());
    }
    if (params?.asset && params.asset !== 'ALL') {
      const a = String(params.asset).toUpperCase();
      conditions.push('(asset = ? OR counterAsset = ?)');
      values.push(a, a);
    }
    if (params?.edgeCasesOnly) {
      conditions.push(`(edgeCaseFlag <> 'NONE' OR status IN ('FAILED', 'REJECTED', 'CANCELLED', 'PARTIAL', 'DUPLICATE', 'PENDING', 'EXPIRED'))`);
    }
    if (params?.since) {
      const sinceDate = new Date(params.since);
      if (!isNaN(sinceDate.getTime())) {
        conditions.push('createdAt > ?');
        values.push(sinceDate);
      }
    }
    if (params?.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(
        '(referenceCode LIKE ? OR userEmail LIKE ? OR userName LIKE ? OR asset LIKE ? OR COALESCE(counterAsset, \'\') LIKE ? OR COALESCE(txHash, \'\') LIKE ? OR summary LIKE ?)'
      );
      values.push(q, q, q, q, q, q, q);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rawLimit = Number(params?.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 25;
    const rawPage = Number(params?.page);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

    const [countRows, rows, summaryRows] = await Promise.all([
      prisma.$queryRawUnsafe(`SELECT COUNT(*) as total FROM diw_admin_tx_events ${whereClause}`, ...values) as Promise<any[]>,
      prisma.$queryRawUnsafe(
        `SELECT * FROM diw_admin_tx_events ${whereClause} ORDER BY createdAt DESC LIMIT ? OFFSET ?`,
        ...values,
        limit,
        (page - 1) * limit
      ) as Promise<any[]>,
      prisma.$queryRawUnsafe(`
        SELECT
          COUNT(*) as totalAll,
          SUM(CASE WHEN createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) as last24hCount,
          SUM(CASE WHEN createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR) AND status = 'COMPLETED' THEN fiatValueUsd ELSE 0 END) as volumeUsd24h,
          SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pendingCount,
          SUM(CASE WHEN status = 'PROCESSING' THEN 1 ELSE 0 END) as processingCount,
          SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completedCount,
          SUM(CASE WHEN status IN ('FAILED', 'REJECTED', 'CANCELLED', 'PARTIAL', 'DUPLICATE', 'EXPIRED') THEN 1 ELSE 0 END) as flaggedCount
        FROM diw_admin_tx_events
        WHERE ${EXCLUDE_UNAPPROVED_WITHDRAWALS_SQL}
      `) as Promise<any[]>,
    ]);

    const total = Number(countRows?.[0]?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const s = summaryRows?.[0] || {};

    return {
      items: (rows || []).map((r) => this.formatRow(r)),
      total,
      page: Math.min(page, totalPages),
      limit,
      totalPages,
      summary: {
        totalAll: Number(s.totalAll || 0),
        last24hCount: Number(s.last24hCount || 0),
        volumeUsd24h: Number(s.volumeUsd24h || 0).toFixed(2),
        pendingCount: Number(s.pendingCount || 0),
        processingCount: Number(s.processingCount || 0),
        completedCount: Number(s.completedCount || 0),
        flaggedCount: Number(s.flaggedCount || 0),
      },
    };
  }

  /**
   * Fetch all lifecycle milestones for a specific transaction reference code
   */
  async getReferenceTimeline(referenceCode: string) {
    await this.ensureSchema();
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM diw_admin_tx_events WHERE referenceCode = ? OR txHash = ? ORDER BY createdAt ASC LIMIT 100`,
      referenceCode,
      referenceCode
    )) as any[];
    return (rows || []).map((r) => this.formatRow(r));
  }

  /**
   * Poll DB for events created after a given timestamp (used by SSE tail sync for multi-worker resilience)
   */
  async getEventsSince(sinceIso: string, limit = 50): Promise<AdminTxEventPayload[]> {
    await this.ensureSchema();
    const d = new Date(sinceIso);
    if (isNaN(d.getTime())) return [];
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM diw_admin_tx_events WHERE createdAt > ? AND ${EXCLUDE_UNAPPROVED_WITHDRAWALS_SQL} ORDER BY createdAt ASC LIMIT ?`,
      d,
      limit
    )) as any[];
    return (rows || []).map((r) => this.formatRow(r));
  }
}

export const adminActivityStreamService = new AdminActivityStreamService();
