import { Request, Response, NextFunction } from 'express';
import { TransactionType } from '@prisma/client';
import Decimal from 'decimal.js';
import { prisma } from '../lib/prisma';
import { ledgerService } from '../services/ledger.service';
import { depositService } from '../services/deposit.service';
import { bscDepositMonitorService } from '../services/bscDepositMonitor.service';
import { cardService } from '../services/card.service';
import { computePackageYieldSchedule } from '../services/package.service';
import { p2pService } from '../services/p2p.service';
import { otcService } from '../services/otc.service';
import { liquidityRiskService } from '../services/liquidityRisk.service';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

async function ensureVirtualCardsEnabled(res: Response): Promise<boolean> {
  const flag = await prisma.cmsSetting.findUnique({ where: { key: 'enable_virtual_cards' } });
  if (flag?.value === 'true') return true;
  res.status(403).json({
    success: false,
    code: 'VIRTUAL_CARDS_COMING_SOON',
    message: 'Virtual Cards are coming soon while Avora Bank finalizes integration with our regulated card-issuing partner.',
  });
  return false;
}

export interface CustomerNotificationItem {
  id: string;
  category: 'SUPPORT' | 'FD_PACKAGE' | 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSACTION' | 'ACCOUNT' | 'OTC' | 'P2P' | 'SWAP';
  type: string;
  severity: 'SUCCESS' | 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  referenceCode?: string | null;
  amount?: string | null;
  currency?: string | null;
  status?: string | null;
  actionUrl: string;
  actionLabel: string;
  createdAt: string;
  isRead: boolean;
}

function fmtAmountDisplay(value: any, currency = 'USD'): string {
  const num = Number(value || 0);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'USD' ? `$${formatted} USD` : `${formatted} ${currency}`;
}

export class WalletController {
  /**
   * Get authenticated user's wallet overview
   */
  async getWalletOverview(req: Request, res: Response, next: NextFunction) {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.set('Pragma', 'no-cache');
      const userId = (req as any).user.id;
      const role = (req as any).user.role;
      const summary = await ledgerService.getUserWalletSummary(userId);
      const adminRevenueSummary =
        role === 'ADMIN' ? await ledgerService.getPlatformRevenueVaultSummary().catch(() => null) : null;
      const payload = adminRevenueSummary ? { ...summary, adminRevenueSummary } : summary;
      res.json({ success: true, data: payload, wallet: payload });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get authenticated user's comprehensive earnings & commission summary
   */
  async getUserEarnings(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const summary = await ledgerService.getUserWalletSummary(userId);
      res.json({ success: true, data: (summary as any).earningsSummary || null });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get user's transaction history with filtering and pagination
   */
  async getTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const skip = (page - 1) * limit;

      const type = req.query.type as TransactionType | undefined;
      const currency = req.query.currency as string | undefined;
      const format = req.query.format as string | undefined;

      const where: any = { userId };
      if (type) where.type = type;
      if (currency) where.currency = currency;

      if (req.query.startDate && req.query.endDate) {
        where.createdAt = {
          gte: new Date(req.query.startDate as string),
          lte: new Date(req.query.endDate as string),
        };
      }

      // If format is CSV, export all matching records
      if (format === 'csv') {
        const txs = await prisma.transaction.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 5000,
        });

        let csv = 'Transaction Code,Date,Type,Amount,Currency,Status,Balance Before,Balance After,Reference,Notes\n';
        for (const t of txs) {
          const dp = ['BTC', 'ETH'].includes((t.currency || '').toUpperCase()) ? 8 : 2;
          csv += `"${t.transactionCode}","${t.createdAt.toISOString()}","${t.type}","${new Decimal(t.amount.toString()).toFixed(dp)}","${t.currency}","${t.status}","${new Decimal(t.balanceBefore.toString()).toFixed(dp)}","${new Decimal(t.balanceAfter.toString()).toFixed(dp)}","${t.settlementReference || ''}","${(t.notes || '').replace(/"/g, '""')}"\n`;
        }

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="transactions_${Date.now()}.csv"`);
        return res.send(csv);
      }

      const [transactions, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          include: {
            package: { select: { packageCode: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.transaction.count({ where }),
      ]);

      const formattedTransactions = transactions.map((t) => {
        const dp = ['BTC', 'ETH'].includes((t.currency || '').toUpperCase()) ? 8 : 2;
        return {
          id: t.id,
          transactionCode: t.transactionCode,
          type: t.type,
          amount: new Decimal(t.amount.toString()).toFixed(dp),
          currency: t.currency,
          status: t.status,
          balanceBefore: new Decimal(t.balanceBefore.toString()).toFixed(dp),
          balanceAfter: new Decimal(t.balanceAfter.toString()).toFixed(dp),
          settlementReference: t.settlementReference,
          packageCode: t.package?.packageCode || null,
          notes: t.notes,
          createdAt: t.createdAt,
        };
      });

      res.json({
        success: true,
        transactions: formattedTransactions,
        data: {
          transactions: formattedTransactions,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get deposit receiving addresses, networks, and instructions
   */
  async getDepositInstructions(req: Request, res: Response, next: NextFunction) {
    try {
      const instructions = await depositService.getDepositInstructions();
      // Never cache deposit instructions so disabled UPI options disappear immediately
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.json({ success: true, data: instructions });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Create a QR Crypto Deposit Session (USDT on BSC / BEP-20) with 15-minute server countdown
   * and automatic blockchain monitoring
   */
  async createCryptoDepositSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const { amount, currency, network, intendedPackageCode, senderAddress } = req.body;

      if (!amount || isNaN(parseFloat(String(amount))) || parseFloat(String(amount)) <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid positive deposit amount is required',
        });
      }

      const session = await bscDepositMonitorService.createCryptoDepositSession(userId, {
        amount,
        currency: currency || 'USDT',
        network: network || 'BSC_BEP20',
        intendedPackageCode,
        senderAddress,
      });

      res.status(201).json({
        success: true,
        message: 'Crypto QR payment session created. Monitoring BNB Smart Chain for incoming transfer.',
        data: session,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Poll live blockchain status & server-controlled countdown for a Crypto Deposit Session
   */
  async getCryptoDepositSessionStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const role = (req as any).user.role;
      const sessionId = String(req.params.id);

      const session = await bscDepositMonitorService.getDepositSessionStatus(
        userId,
        sessionId,
        role === 'ADMIN' || role === 'STAFF'
      );

      res.json({
        success: true,
        data: session,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Server-side on-chain verification of a specific BSC transaction hash for a deposit session
   * (Never trusts frontend status — queries BSC RPC eth_getTransactionReceipt directly)
   */
  async verifyCryptoDepositTransaction(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const role = (req as any).user.role;
      const sessionId = String(req.params.id);
      const { txHash } = req.body;

      if (!txHash || typeof txHash !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'A valid BSC transaction hash is required for on-chain lookup',
        });
      }

      const session = await bscDepositMonitorService.verifySpecificTransactionOnBsc(
        sessionId,
        txHash,
        userId,
        role === 'ADMIN' || role === 'STAFF'
      );

      res.json({
        success: true,
        message: 'Transaction verified directly on BNB Smart Chain.',
        data: session,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Submit a deposit request
   */
  async submitDeposit(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const {
        amount,
        currency,
        depositMethod,
        proofUrl,
        txHashOrRef,
        upiMethodId,
        bankAccountId,
        fiatAmount,
        fiatCurrency,
        intendedPackageCode,
      } = req.body;

      if (!amount || !depositMethod) {
        return res.status(400).json({ success: false, message: 'Amount and deposit method are required' });
      }

      const deposit = await depositService.createDeposit(userId, {
        amount,
        currency,
        depositMethod,
        proofUrl,
        txHashOrRef,
        upiMethodId,
        bankAccountId,
        fiatAmount,
        fiatCurrency,
        intendedPackageCode,
      });

      res.status(201).json({
        success: true,
        message: 'Deposit request submitted successfully. Awaiting verification.',
        data: deposit,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Get user's deposit requests
   */
  async getDeposits(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const deposits = await depositService.getUserDeposits(userId);
      res.json({ success: true, data: deposits });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Create a Razorpay payment order with 5% total platform commission breakdown
   */
  async createRazorpayOrder(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const { amount, currency, creditAmount, checkoutCurrency, feeMode, purpose } = req.body;

      if (!amount || isNaN(parseFloat(String(amount))) || parseFloat(String(amount)) <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid positive payment amount is required',
        });
      }

      const orderResult = await depositService.createRazorpayOrder(userId, {
        amount,
        currency,
        creditAmount,
        checkoutCurrency,
        feeMode,
        purpose,
      });

      res.status(201).json({
        success: true,
        message: 'Razorpay payment order initialized',
        data: orderResult,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Verify a Razorpay payment and credit the net amount (after 5% commission) to user's wallet
   */
  async verifyRazorpayPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const { depositId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

      if (!depositId || !razorpay_payment_id) {
        return res.status(400).json({
          success: false,
          message: 'depositId and razorpay_payment_id are required',
        });
      }

      const result = await depositService.verifyRazorpayPayment(userId, {
        depositId,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      });

      res.json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Public Razorpay Webhook endpoint (POST /api/v1/wallet/razorpay/webhook)
   * Safely isolates Avora Bank orders from Avora Library orders on the shared merchant account
   */
  async handleRazorpayWebhook(req: Request, res: Response) {
    try {
      const signature = req.headers['x-razorpay-signature'] as string | undefined;
      const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
      const result = await depositService.handleRazorpayWebhook(req.body, rawBody, signature);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err: any) {
      console.error('[WalletController] Razorpay webhook processing notice:', err);
      // Always return 200 to prevent Razorpay from disabling shared merchant webhooks
      res.status(200).json({
        success: false,
        received: true,
        message: err.message || 'Webhook logged',
      });
    }
  }

  /**
   * Execute an instant real multi-currency swap between wallet balances
   */
  async executeSwap(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const { fromCurrency, toCurrency, fromAmount } = req.body;

      if (!fromCurrency || !toCurrency || !fromAmount) {
        return res.status(400).json({
          success: false,
          message: 'fromCurrency, toCurrency, and fromAmount are required',
        });
      }

      const result = await liquidityRiskService.evaluateAndExecuteOrQueueSwap({
        userId,
        fromCurrency,
        toCurrency,
        fromAmount,
      });

      res.json({
        success: true,
        message: result.queued
          ? result.message
          : `Successfully swapped ${result.fromAmount} ${result.fromCurrency} for ${result.toAmount} ${result.toCurrency}!`,
        data: result,
      });
    } catch (err: any) {
      next(err);
    }
  }

  /**
   * Get user's VirtualCard
   */
  async getCard(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const card = await cardService.getOrCreateCard(userId);
      res.json({ success: true, data: card });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Freeze/Unfreeze card
   */
  async toggleCardFreeze(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const result = await cardService.toggleFreeze(userId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Update card limits
   */
  async updateCardLimits(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const { dailyLimit, monthlyLimit } = req.body;
      const result = await cardService.updateLimits(userId, dailyLimit, monthlyLimit);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Update card security settings
   */
  async updateCardSettings(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const result = await cardService.updateSettings(userId, req.body);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get card transaction feed
   */
  async getCardTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const transactions = await cardService.getCardTransactions(userId);
      res.json({ success: true, data: transactions });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Request a PCI-compliant ephemeral key / iframe reveal token from the Card Issuer
   */
  async createCardRevealSession(req: Request, res: Response, next: NextFunction) {
    try {
      if (!(await ensureVirtualCardsEnabled(res))) return;
      const userId = (req as any).user.id;
      const { nonce } = req.body || {};
      const session = await cardService.createRevealSession(userId, nonce);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Real-Time Authorization Webhook (`/api/v1/wallet/card/webhook/authorize`)
   * Verifies `CARD_WEBHOOK_SECRET` signature, extracts `external_card_id`, `amount`,
   * `currency`, and `merchant_details`, executes atomic MariaDB checks, and responds
   * immediately with HTTP 200 `{ "approved": true }` or
   * `{ "approved": false, "reject_reason": "INSUFFICIENT_FUNDS" | "CARD_FROZEN" | "LIMIT_EXCEEDED" }`.
   */
  async authorizeCardWebhook(req: Request, res: Response) {
    try {
      const signatureHeader =
        (req.headers['stripe-signature'] as string) ||
        (req.headers['x-webhook-signature'] as string) ||
        (req.headers['x-card-webhook-signature'] as string) ||
        '';

      const rawPayload =
        typeof (req as any).rawBody === 'string'
          ? (req as any).rawBody
          : JSON.stringify(req.body || {});

      if (!cardService.verifyWebhookSignature(rawPayload, signatureHeader)) {
        return res.status(401).json({
          approved: false,
          error: 'INVALID_WEBHOOK_SIGNATURE',
        });
      }

      const body = req.body || {};
      const stripeAuth = body?.data?.object;

      const externalCardId: string =
        body.external_card_id ||
        body.card_id ||
        stripeAuth?.card?.id ||
        (typeof stripeAuth?.card === 'string' ? stripeAuth.card : '') ||
        '';

      const rawAmount =
        body.amount !== undefined
          ? body.amount
          : stripeAuth?.amount !== undefined
          ? Number(stripeAuth.amount) / 100
          : 0;

      const currency: string =
        body.currency ||
        stripeAuth?.currency ||
        'USD';

      const merchantDetails = body.merchant_details || {
        name: stripeAuth?.merchant_data?.name || body.merchant_name || 'Card Merchant',
        category: stripeAuth?.merchant_data?.category || body.merchant_category || 'ONLINE_POS',
        country: stripeAuth?.merchant_data?.country || body.merchant_country,
        mcc: stripeAuth?.merchant_data?.mcc || body.mcc,
      };

      const result = await cardService.handleRealtimeWebhookAuthorization({
        external_card_id: externalCardId,
        amount: rawAmount,
        currency,
        authorization_id: body.authorization_id || stripeAuth?.id || body.id,
        is_online: body.is_online !== undefined ? Boolean(body.is_online) : true,
        is_international: Boolean(body.is_international),
        merchant_details: merchantDetails,
      });

      if (result.approved) {
        return res.status(200).json({ approved: true });
      }

      return res.status(200).json({
        approved: false,
        reject_reason: result.reject_reason || 'CARD_FROZEN',
      });
    } catch (err: any) {
      return res.status(200).json({
        approved: false,
        reject_reason: 'CARD_FROZEN',
      });
    }
  }

  /**
   * Build real-time event-driven notifications for an authenticated customer
   */
  async buildCustomerNotifications(userId: string) {
    const now = new Date();
    const settingKey = `notif_state_${userId}`;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        kycStatus: true,
        twoFactorEnabled: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    if (!user) {
      return {
        summary: {
          totalCount: 0,
          unreadCount: 0,
          p2pCount: 0,
          swapCount: 0,
          supportCount: 0,
          fdCount: 0,
          depositWithdrawalCount: 0,
          transactionCount: 0,
          accountCount: 0,
          otcCount: 0,
        },
        notifications: [] as CustomerNotificationItem[],
      };
    }

    await Promise.all([p2pService.ensureP2PReady(), otcService.ensureOtcSchema()]);

    const [
      kycDocuments,
      supportTickets,
      inquiries,
      investmentInquiries,
      packages,
      deposits,
      withdrawals,
      transactions,
      globalTransfers,
      p2pOrders,
      otcTrades,
      otcInquiries,
      persistedNotifications,
      notifSetting,
    ] = await Promise.all([
      prisma.kycDocument.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.supportTicket.findMany({
        where: { userId },
        include: {
          replies: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      }),
      prisma.inquiry.findMany({
        where: user.email
          ? { OR: [{ userId }, { email: user.email }] }
          : { userId },
        orderBy: { updatedAt: 'desc' },
        take: 15,
      }),
      prisma.investmentInquiry
        .findMany({
          where: { investorUserId: userId },
          include: {
            listing: { select: { companyName: true, slug: true } },
          },
          orderBy: { updatedAt: 'desc' },
          take: 15,
        })
        .catch(() => []),
      prisma.investmentPackage.findMany({
        where: { userId },
        include: {
          returns: { orderBy: { payoutDate: 'desc' } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 30,
      }),
      prisma.depositRequest.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 30,
      }),
      prisma.withdrawalRequest.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 30,
      }),
      prisma.transaction.findMany({
        where: { userId },
        include: {
          package: { select: { packageCode: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.globalTransfer.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      }),
      prisma.p2POrder.findMany({
        where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
        include: {
          offer: { select: { fiatCurrency: true, cryptoCurrency: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      }),
      prisma.otcTrade
        .findMany({
          where: { OR: [{ customerId: userId }, { operatorId: userId }] },
          include: {
            desk: { select: { deskName: true, deskCode: true } },
            customer: { select: { id: true, firstName: true, lastName: true, displayName: true } },
            operator: { select: { id: true, firstName: true, lastName: true, displayName: true } },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 6,
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: 25,
        })
        .catch(() => []),
      prisma.otcInquiry
        .findMany({
          where: { OR: [{ customerId: userId }, { operatorId: userId }] },
          include: {
            desk: { select: { deskName: true, deskCode: true } },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 5,
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: 20,
        })
        .catch(() => []),
      prisma.userNotification
        .findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
        .catch(() => []),
      prisma.cmsSetting.findUnique({
        where: { key: settingKey },
      }),
    ]);

    let lastReadAllAt: string | null = null;
    let readIds: string[] = [];
    if (notifSetting?.value) {
      try {
        const parsed = JSON.parse(notifSetting.value);
        if (parsed?.lastReadAllAt) lastReadAllAt = String(parsed.lastReadAllAt);
        if (Array.isArray(parsed?.readIds)) readIds = parsed.readIds.map(String);
      } catch {
        // Ignore malformed read state
      }
    }
    const readIdsSet = new Set<string>(readIds);
    const lastReadAllMs = lastReadAllAt ? new Date(lastReadAllAt).getTime() : 0;

    const rawItems: Omit<CustomerNotificationItem, 'isRead'>[] = [];

    // 1. SUPPORT TICKETS & INQUIRIES
    for (const ticket of supportTickets) {
      const adminReplies = (ticket.replies || []).filter(
        (r) => r.senderRole === 'ADMIN' || r.senderRole === 'STAFF'
      );

      for (const reply of adminReplies) {
        const snippet =
          reply.message.length > 140 ? `${reply.message.slice(0, 140)}...` : reply.message;
        rawItems.push({
          id: `tkt-reply-${reply.id}`,
          category: 'SUPPORT',
          type: 'TICKET_REPLY',
          severity: 'INFO',
          title: `Support Desk Replied: [${ticket.ticketNumber}]`,
          message: `${reply.senderName}: "${snippet}" — ${ticket.subject}`,
          referenceCode: ticket.ticketNumber,
          status: ticket.status,
          actionUrl: '/dashboard?tab=support',
          actionLabel: 'View Reply',
          createdAt: reply.createdAt.toISOString(),
        });
      }

      if (
        ticket.status === 'RESOLVED' ||
        ticket.status === 'CLOSED' ||
        ticket.status === 'IN_REVIEW' ||
        ticket.status === 'WAITING_USER' ||
        ticket.adminNotes
      ) {
        rawItems.push({
          id: `tkt-status-${ticket.id}-${ticket.status}`,
          category: 'SUPPORT',
          type: 'TICKET_STATUS',
          severity:
            ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
              ? 'SUCCESS'
              : 'INFO',
          title: `Ticket [${ticket.ticketNumber}] — ${ticket.status.replace(/_/g, ' ')}`,
          message: ticket.adminNotes
            ? `Desk Note: ${ticket.adminNotes}`
            : `Subject: ${ticket.subject}`,
          referenceCode: ticket.ticketNumber,
          status: ticket.status,
          actionUrl: '/dashboard?tab=support',
          actionLabel: 'Open Ticket',
          createdAt: ticket.updatedAt.toISOString(),
        });
      } else {
        rawItems.push({
          id: `tkt-open-${ticket.id}`,
          category: 'SUPPORT',
          type: 'TICKET_CREATED',
          severity: 'INFO',
          title: `Support Ticket Logged: [${ticket.ticketNumber}]`,
          message: `"${ticket.subject}" has been assigned to our support desk.`,
          referenceCode: ticket.ticketNumber,
          status: ticket.status,
          actionUrl: '/dashboard?tab=support',
          actionLabel: 'View Ticket',
          createdAt: ticket.createdAt.toISOString(),
        });
      }
    }

    for (const inq of inquiries) {
      if (inq.status !== 'NEW' || inq.adminNotes) {
        rawItems.push({
          id: `inq-${inq.id}-${inq.status}`,
          category: 'SUPPORT',
          type: 'INQUIRY_UPDATE',
          severity: inq.status === 'RESOLVED' || inq.status === 'CLOSED' ? 'SUCCESS' : 'INFO',
          title: `Inquiry Update: ${inq.subject}`,
          message: inq.adminNotes || `Your inquiry status is now ${inq.status}.`,
          status: inq.status,
          actionUrl: '/dashboard?tab=support',
          actionLabel: 'View Support',
          createdAt: inq.updatedAt.toISOString(),
        });
      }
    }

    for (const invInq of investmentInquiries) {
      if (invInq.response || invInq.status === 'RESPONDED' || invInq.status === 'CLOSED') {
        rawItems.push({
          id: `inv-inq-${invInq.id}-${invInq.status}`,
          category: 'SUPPORT',
          type: 'VENTURE_INQUIRY_REPLY',
          severity: 'INFO',
          title: `Venture Desk Response: ${invInq.listing.companyName}`,
          message: invInq.response || `Your venture inquiry status updated to ${invInq.status}.`,
          status: invInq.status,
          actionUrl: '/dashboard?tab=packages',
          actionLabel: 'View Portfolio',
          createdAt: invInq.updatedAt.toISOString(),
        });
      }
    }

    // 2. FD PACKAGES & MONTHLY RETURNS
    for (const pkg of packages) {
      const amtNum = Number(pkg.amount || 0);
      const amtStr = amtNum.toFixed(2);
      const schedule = computePackageYieldSchedule(pkg, now);
      const daysRemaining = pkg.lockInEnd
        ? Math.ceil((new Date(pkg.lockInEnd).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null;

      if (pkg.status === 'PENDING_PAYMENT') {
        rawItems.push({
          id: `pkg-pending-${pkg.id}`,
          category: 'FD_PACKAGE',
          type: 'FD_PENDING',
          severity: 'WARNING',
          title: `FD [${pkg.packageCode}] Awaiting Activation`,
          message: `${fmtAmountDisplay(amtNum, pkg.currency)} (${schedule.lockMonths} Months FD) submitted and pending institutional verification.`,
          referenceCode: pkg.packageCode,
          amount: amtStr,
          currency: pkg.currency,
          status: pkg.status,
          actionUrl: '/dashboard?tab=packages',
          actionLabel: 'View FD',
          createdAt: pkg.createdAt.toISOString(),
        });
      } else if (pkg.status === 'ACTIVE') {
        const startTs = (pkg.lockInStart || pkg.purchaseDate || pkg.createdAt).toISOString();
        rawItems.push({
          id: `pkg-active-${pkg.id}`,
          category: 'FD_PACKAGE',
          type: 'FD_ACTIVATED',
          severity: 'SUCCESS',
          title: `FD Package [${pkg.packageCode}] Active (${fmtAmountDisplay(amtNum, pkg.currency)})`,
          message: `Earning 1.0% monthly yield (+$${schedule.monthlyYield}/mo) over ${schedule.lockMonths} months.${
            schedule.nextYieldDueDate
              ? ` Next payout cycle: ${new Date(schedule.nextYieldDueDate).toLocaleDateString()}.`
              : ''
          }`,
          referenceCode: pkg.packageCode,
          amount: amtStr,
          currency: pkg.currency,
          status: pkg.status,
          actionUrl: '/dashboard?tab=packages',
          actionLabel: 'View FD',
          createdAt: startTs,
        });

        if (daysRemaining !== null && daysRemaining <= 0) {
          rawItems.push({
            id: `pkg-matured-${pkg.id}`,
            category: 'FD_PACKAGE',
            type: 'FD_MATURED',
            severity: 'SUCCESS',
            title: `FD Package [${pkg.packageCode}] Has Matured!`,
            message: `Your ${schedule.lockMonths}-month lock-in term is complete (${fmtAmountDisplay(amtNum, pkg.currency)}). Principal is ready for release or withdrawal.`,
            referenceCode: pkg.packageCode,
            amount: amtStr,
            currency: pkg.currency,
            status: 'MATURED',
            actionUrl: '/dashboard?tab=withdraw',
            actionLabel: 'Withdraw Principal',
            createdAt: (pkg.lockInEnd || pkg.updatedAt).toISOString(),
          });
        } else if (daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 15) {
          const maturingAt = new Date(now.getTime() - 1000).toISOString();
          rawItems.push({
            id: `pkg-maturing-${pkg.id}`,
            category: 'FD_PACKAGE',
            type: 'FD_MATURING_SOON',
            severity: 'WARNING',
            title: `FD [${pkg.packageCode}] Matures in ${daysRemaining} Day(s)`,
            message: `${fmtAmountDisplay(amtNum, pkg.currency)} FD reaches full maturity on ${new Date(pkg.lockInEnd!).toLocaleDateString()}.`,
            referenceCode: pkg.packageCode,
            amount: amtStr,
            currency: pkg.currency,
            status: pkg.status,
            actionUrl: '/dashboard?tab=packages',
            actionLabel: 'View FD',
            createdAt: maturingAt,
          });
        }
      } else if (pkg.status === 'MATURED') {
        rawItems.push({
          id: `pkg-matured-${pkg.id}`,
          category: 'FD_PACKAGE',
          type: 'FD_MATURED',
          severity: 'SUCCESS',
          title: `FD Package [${pkg.packageCode}] Has Matured!`,
          message: `Your ${schedule.lockMonths}-month term for ${fmtAmountDisplay(amtNum, pkg.currency)} is complete and ready for settlement or withdrawal.`,
          referenceCode: pkg.packageCode,
          amount: amtStr,
          currency: pkg.currency,
          status: pkg.status,
          actionUrl: '/dashboard?tab=withdraw',
          actionLabel: 'Withdraw Principal',
          createdAt: (pkg.lockInEnd || pkg.updatedAt).toISOString(),
        });
      } else if (pkg.status === 'SETTLED') {
        rawItems.push({
          id: `pkg-settled-${pkg.id}`,
          category: 'FD_PACKAGE',
          type: 'FD_SETTLED',
          severity: 'SUCCESS',
          title: `FD [${pkg.packageCode}] Settled & Principal Released`,
          message: `Principal and accumulated returns for ${fmtAmountDisplay(amtNum, pkg.currency)} have been settled to your wallet.`,
          referenceCode: pkg.packageCode,
          amount: amtStr,
          currency: pkg.currency,
          status: pkg.status,
          actionUrl: '/dashboard?tab=transactions',
          actionLabel: 'View Ledger',
          createdAt: pkg.updatedAt.toISOString(),
        });
      }

      for (const ret of pkg.returns || []) {
        const retAmt = Number(ret.returnAmount || 0);
        rawItems.push({
          id: `pkg-return-${ret.id}`,
          category: 'FD_PACKAGE',
          type: 'FD_YIELD_CREDITED',
          severity: 'SUCCESS',
          title: `Monthly FD Yield Credited: +${fmtAmountDisplay(retAmt, ret.currency)}`,
          message: `Cycle #${ret.periodIndex} monthly return from FD [${pkg.packageCode}] has been credited to your Available Wallet.`,
          referenceCode: pkg.packageCode,
          amount: retAmt.toFixed(2),
          currency: ret.currency,
          status: ret.status,
          actionUrl: '/dashboard?tab=packages',
          actionLabel: 'View Yield',
          createdAt: (ret.payoutDate || ret.createdAt).toISOString(),
        });
      }
    }

    // 3. DEPOSIT REQUESTS
    for (const dep of deposits) {
      const amtNum = Number(dep.amount || 0);
      const amtStr = amtNum.toFixed(2);
      if (dep.status === 'APPROVED') {
        rawItems.push({
          id: `dep-approved-${dep.id}`,
          category: 'DEPOSIT',
          type: 'DEPOSIT_APPROVED',
          severity: 'SUCCESS',
          title: `Deposit Credited: +${fmtAmountDisplay(amtNum, dep.currency)}`,
          message: `Deposit [${dep.depositCode}] via ${dep.depositMethod.replace(/_/g, ' ')} was approved and added to your available balance.${
            dep.adminNotes ? ` Note: ${dep.adminNotes}` : ''
          }`,
          referenceCode: dep.depositCode,
          amount: amtStr,
          currency: dep.currency,
          status: dep.status,
          actionUrl: '/dashboard?tab=transactions',
          actionLabel: 'View Balance',
          createdAt: (dep.reviewedAt || dep.updatedAt || dep.createdAt).toISOString(),
        });
      } else if (dep.status === 'PENDING') {
        rawItems.push({
          id: `dep-pending-${dep.id}`,
          category: 'DEPOSIT',
          type: 'DEPOSIT_PENDING',
          severity: 'INFO',
          title: `Deposit Submitted: ${fmtAmountDisplay(amtNum, dep.currency)} (In Review)`,
          message: `Deposit [${dep.depositCode}] via ${dep.depositMethod.replace(/_/g, ' ')} is awaiting treasury verification.`,
          referenceCode: dep.depositCode,
          amount: amtStr,
          currency: dep.currency,
          status: dep.status,
          actionUrl: '/dashboard?tab=overview',
          actionLabel: 'Track Status',
          createdAt: dep.createdAt.toISOString(),
        });
      } else if (dep.status === 'REJECTED') {
        rawItems.push({
          id: `dep-rejected-${dep.id}`,
          category: 'DEPOSIT',
          type: 'DEPOSIT_REJECTED',
          severity: 'CRITICAL',
          title: `Deposit Declined: [${dep.depositCode}]`,
          message: `Your ${fmtAmountDisplay(amtNum, dep.currency)} deposit request was declined.${
            dep.adminNotes ? ` Reason: ${dep.adminNotes}` : ''
          }`,
          referenceCode: dep.depositCode,
          amount: amtStr,
          currency: dep.currency,
          status: dep.status,
          actionUrl: '/dashboard?tab=support',
          actionLabel: 'Contact Support',
          createdAt: (dep.reviewedAt || dep.updatedAt || dep.createdAt).toISOString(),
        });
      }
    }

    // 4. WITHDRAWAL REQUESTS
    for (const wth of withdrawals) {
      const amtNum = Number(wth.amount || 0);
      const amtStr = amtNum.toFixed(2);
      const railLabel = wth.payoutMethod.replace(/_/g, ' ');
      if (wth.status === 'SETTLED') {
        rawItems.push({
          id: `wth-settled-${wth.id}`,
          category: 'WITHDRAWAL',
          type: 'WITHDRAWAL_SETTLED',
          severity: 'SUCCESS',
          title: `Withdrawal Settled: ${fmtAmountDisplay(amtNum, wth.currency)}`,
          message: `Request [${wth.requestCode}] via ${railLabel} has been settled.${
            wth.settlementReference ? ` Ref: ${wth.settlementReference}` : ''
          }`,
          referenceCode: wth.requestCode,
          amount: amtStr,
          currency: wth.currency,
          status: wth.status,
          actionUrl: '/dashboard?tab=withdrawals',
          actionLabel: 'View Receipt',
          createdAt: (wth.settledAt || wth.updatedAt).toISOString(),
        });
      } else if (wth.status === 'REJECTED') {
        rawItems.push({
          id: `wth-rejected-${wth.id}`,
          category: 'WITHDRAWAL',
          type: 'WITHDRAWAL_REJECTED',
          severity: 'CRITICAL',
          title: `Withdrawal Declined & Refunded: [${wth.requestCode}]`,
          message: `Your ${fmtAmountDisplay(amtNum, wth.currency)} withdrawal was declined and funds were restored to your wallet.${
            wth.adminNotes ? ` Note: ${wth.adminNotes}` : ''
          }`,
          referenceCode: wth.requestCode,
          amount: amtStr,
          currency: wth.currency,
          status: wth.status,
          actionUrl: '/dashboard?tab=withdrawals',
          actionLabel: 'View Details',
          createdAt: wth.updatedAt.toISOString(),
        });
      } else {
        rawItems.push({
          id: `wth-${wth.id}-${wth.status}`,
          category: 'WITHDRAWAL',
          type: 'WITHDRAWAL_STATUS',
          severity: wth.status === 'APPROVED' ? 'SUCCESS' : 'INFO',
          title: `Withdrawal [${wth.requestCode}] — ${wth.status.replace(/_/g, ' ')}`,
          message: `Your ${fmtAmountDisplay(amtNum, wth.currency)} payout via ${railLabel} is ${wth.status.replace(/_/g, ' ').toLowerCase()}.`,
          referenceCode: wth.requestCode,
          amount: amtStr,
          currency: wth.currency,
          status: wth.status,
          actionUrl: '/dashboard?tab=withdrawals',
          actionLabel: 'Track Withdrawal',
          createdAt: wth.updatedAt.toISOString(),
        });
      }
    }

    // 5. LEDGER TRANSACTIONS, GLOBAL TRANSFERS & P2P ORDERS
    const depositRefSet = new Set(
      deposits.flatMap((d) => [d.depositCode, d.txHashOrRef].filter(Boolean) as string[])
    );

    const standaloneTxTypes = new Set<TransactionType>([
      TransactionType.P2P_TRANSFER_IN,
      TransactionType.P2P_TRANSFER_OUT,
      TransactionType.EXCHANGE_BUY,
      TransactionType.EXCHANGE_SELL,
      TransactionType.CARD_PAYMENT,
      TransactionType.ADJUSTMENT,
      TransactionType.REVERSAL,
      TransactionType.PRINCIPAL_RELEASE,
      TransactionType.INVESTMENT_ALLOCATION,
      TransactionType.INVESTMENT_DISTRIBUTION,
    ]);

    for (const tx of transactions) {
      const isDirectAdminDeposit =
        tx.type === TransactionType.DEPOSIT &&
        (!tx.settlementReference || !depositRefSet.has(tx.settlementReference)) &&
        !deposits.some(
          (d) =>
            d.status === 'APPROVED' &&
            Math.abs(Number(d.amount) - Number(tx.amount)) < 0.01 &&
            Math.abs(
              new Date(d.reviewedAt || d.updatedAt).getTime() - new Date(tx.createdAt).getTime()
            ) < 120000
        );

      if (!standaloneTxTypes.has(tx.type) && !isDirectAdminDeposit) {
        continue;
      }

      const amtNum = Number(tx.amount || 0);
      const amtStr = amtNum.toFixed(2);
      const isCredit =
        tx.type === TransactionType.P2P_TRANSFER_IN ||
        tx.type === TransactionType.DEPOSIT ||
        tx.type === TransactionType.PRINCIPAL_RELEASE ||
        tx.type === TransactionType.INVESTMENT_DISTRIBUTION ||
        tx.type === TransactionType.EXCHANGE_BUY ||
        tx.type === TransactionType.REVERSAL ||
        tx.type === TransactionType.P2P_DEPOSIT_REFUND ||
        tx.type === TransactionType.OTC_DEPOSIT_REFUND;

      const isP2pReversal = tx.transactionCode?.includes('P2PR') || tx.settlementReference?.startsWith('OTC');
      const isSwapReversal = tx.transactionCode?.includes('SWPR') || tx.settlementReference?.startsWith('SWP');
      const isGmtReversal = tx.transactionCode?.includes('GMTR');

      const labelMap: Record<string, string> = {
        P2P_TRANSFER_IN: 'Incoming P2P Transfer Received',
        P2P_TRANSFER_OUT: 'P2P Transfer Sent',
        EXCHANGE_BUY: 'Instant Swap Credit',
        EXCHANGE_SELL: 'Instant Swap Conversion',
        CARD_PAYMENT: 'Virtual Card Charge',
        ADJUSTMENT: 'Treasury Balance Adjustment',
        REVERSAL: isP2pReversal
          ? 'P2P Escrow Refund Credited'
          : isSwapReversal
          ? 'Swap Refund Credited'
          : isGmtReversal
          ? 'Remittance Refund Credited'
          : 'Payment Refund / Escrow Reversal',
        P2P_DEPOSIT_REFUND: 'P2P Merchant Deposit Refund',
        OTC_DEPOSIT_REFUND: 'OTC Security Deposit Refund',
        PRINCIPAL_RELEASE: 'FD Principal Released to Wallet',
        INVESTMENT_ALLOCATION: 'Venture Allocation Executed',
        INVESTMENT_DISTRIBUTION: 'Venture Distribution Credited',
        DEPOSIT: 'Institutional Wallet Credit',
      };

      const isP2pTx =
        tx.type === TransactionType.P2P_TRANSFER_IN ||
        tx.type === TransactionType.P2P_TRANSFER_OUT ||
        tx.type === TransactionType.P2P_DEPOSIT_REFUND ||
        isP2pReversal;
      const isSwapTx =
        tx.type === TransactionType.EXCHANGE_BUY ||
        tx.type === TransactionType.EXCHANGE_SELL ||
        isSwapReversal;

      rawItems.push({
        id: `tx-${tx.id}`,
        category: isP2pTx ? 'P2P' : isSwapTx ? 'SWAP' : 'TRANSACTION',
        type: tx.type,
        severity: tx.status === 'FAILED' || tx.status === 'DECLINED' ? 'CRITICAL' : 'SUCCESS',
        title: `${labelMap[tx.type] || tx.type.replace(/_/g, ' ')}: ${isCredit ? '+' : ''}${fmtAmountDisplay(amtNum, tx.currency)}`,
        message: tx.notes || `Transaction [${tx.transactionCode}] completed (${tx.status}).`,
        referenceCode: tx.transactionCode,
        amount: amtStr,
        currency: tx.currency,
        status: tx.status,
        actionUrl: isP2pTx ? '/p2p?tab=orders' : isSwapTx ? '/dashboard?tab=swap' : '/dashboard?tab=transactions',
        actionLabel: isP2pTx ? 'Open P2P Desk' : isSwapTx ? 'Open Swap Desk' : 'View Ledger',
        createdAt: tx.createdAt.toISOString(),
      });
    }

    for (const gmt of globalTransfers) {
      const sendAmt = Number(gmt.sendingAmount || 0);
      const recAmt = Number(gmt.recipientAmount || 0);
      rawItems.push({
        id: `gmt-${gmt.id}-${gmt.status}`,
        category: 'TRANSACTION',
        type: 'GLOBAL_REMITTANCE',
        severity:
          gmt.status === 'COMPLETED'
            ? 'SUCCESS'
            : gmt.status === 'REJECTED'
            ? 'CRITICAL'
            : 'INFO',
        title: `Global Remittance [${gmt.transferCode}] — ${gmt.status.replace(/_/g, ' ')}`,
        message: `${fmtAmountDisplay(sendAmt, gmt.sendingCurrency)} to ${gmt.recipientName} (${fmtAmountDisplay(recAmt, gmt.recipientCurrency)}) is ${gmt.status.replace(/_/g, ' ').toLowerCase()}.${
          gmt.rejectionReason ? ` Reason: ${gmt.rejectionReason}` : ''
        }`,
        referenceCode: gmt.transferCode,
        amount: sendAmt.toFixed(2),
        currency: gmt.sendingCurrency,
        status: gmt.status,
        actionUrl: `/transfer/track?code=${encodeURIComponent(gmt.transferCode)}`,
        actionLabel: 'Track Transfer',
        createdAt: (gmt.completedAt || gmt.updatedAt || gmt.createdAt).toISOString(),
      });
    }

    for (const notif of persistedNotifications) {
      let resolvedCategory: CustomerNotificationItem['category'] = 'TRANSACTION';
      const rawCat = String(notif.category || '').toUpperCase();
      const rawType = String(notif.type || '').toUpperCase();
      const rawTitle = String(notif.title || '');
      const rawUrl = String(notif.actionUrl || '');

      if (rawCat === 'P2P' || rawType.startsWith('P2P') || rawTitle.includes('P2P') || rawUrl.includes('/p2p')) {
        resolvedCategory = 'P2P';
      } else if (rawCat === 'SWAP' || rawType.startsWith('SWAP') || rawType.includes('EXCHANGE') || rawTitle.toLowerCase().includes('swap') || rawUrl.includes('tab=swap')) {
        resolvedCategory = 'SWAP';
      } else if (rawCat === 'SUPPORT' || rawType.startsWith('TICKET') || rawType.startsWith('INQUIRY')) {
        resolvedCategory = 'SUPPORT';
      } else if (rawCat === 'FD_PACKAGE' || rawType.startsWith('FD_')) {
        resolvedCategory = 'FD_PACKAGE';
      } else if (rawCat === 'DEPOSIT') {
        resolvedCategory = 'DEPOSIT';
      } else if (rawCat === 'WITHDRAWAL') {
        resolvedCategory = 'WITHDRAWAL';
      } else if (rawCat === 'ACCOUNT' || rawType.startsWith('KYC')) {
        resolvedCategory = 'ACCOUNT';
      } else if (rawCat === 'OTC' || rawType.startsWith('OTC')) {
        resolvedCategory = 'OTC';
      }

      rawItems.push({
        id: `un-${notif.id}`,
        category: resolvedCategory,
        type: notif.type,
        severity: (notif.severity as any) || 'INFO',
        title: notif.title,
        message: notif.message,
        referenceCode: notif.referenceCode,
        amount: notif.amount,
        currency: notif.currency,
        status: notif.status,
        actionUrl: notif.actionUrl || (resolvedCategory === 'P2P' ? '/p2p?tab=orders' : resolvedCategory === 'SWAP' ? '/dashboard?tab=swap' : '/p2p'),
        actionLabel: notif.actionLabel || (resolvedCategory === 'P2P' ? 'Open P2P Desk' : resolvedCategory === 'SWAP' ? 'Open Swap Desk' : 'View Details'),
        createdAt: notif.createdAt.toISOString(),
      });
    }

    // 5b. OTC ESCROW TRADES & INCOMING OTC CHAT MESSAGES
    // Ensures both newly triggered and previously created OTC trades/messages appear immediately.
    for (const tr of otcTrades as any[]) {
      const isOperator = tr.operatorId === userId;
      const counterpartyName = isOperator
        ? `${tr.customer?.firstName || ''} ${tr.customer?.lastName || ''}`.trim() ||
          (tr.customer?.displayName ? `@${tr.customer.displayName}` : 'Client')
        : tr.desk?.deskName || 'OTC Desk';

      const hasStartedNotif = persistedNotifications.some(
        (n) => n.type === 'OTC_TRADE_STARTED' && n.referenceCode === tr.tradeCode
      );
      if (!(tr.status === 'IN_PROGRESS' && hasStartedNotif)) {
        rawItems.push({
          id: `otc-trade-${tr.id}-${tr.status}`,
          category: 'OTC',
          type: 'OTC_TRADE',
          severity:
            tr.status === 'COMPLETED'
              ? 'SUCCESS'
              : tr.status === 'DISPUTED' || tr.status === 'CANCELLED'
              ? 'CRITICAL'
              : 'INFO',
          title: `OTC Escrow [${tr.tradeCode}] — ${String(tr.status).replace(/_/g, ' ')}`,
          message: `${tr.desk?.deskName || 'OTC Desk'} (${isOperator ? 'Customer' : 'Operator'}: ${counterpartyName}) • ${Number(
            tr.cryptoAmount
          ).toFixed(2)} USDT ↔ ${fmtAmountDisplay(tr.fiatAmount, tr.fiatCurrency)}.`,
          referenceCode: tr.tradeCode,
          amount: Number(tr.cryptoAmount).toFixed(2),
          currency: 'USDT',
          status: tr.status,
          actionUrl: `/exchange?tradeId=${tr.id}`,
          actionLabel: 'Open OTC Chat',
          createdAt: (tr.completedAt || tr.disputedAt || tr.updatedAt || tr.createdAt).toISOString(),
        });
      }

      for (const msg of tr.messages || []) {
        if (msg.senderId === userId) continue;
        const msgText = String(msg.message || '');
        const snippet = msgText.length > 140 ? `${msgText.slice(0, 140)}...` : msgText;
        const alreadyPersisted = persistedNotifications.some(
          (n) =>
            n.type === 'OTC_NEW_MESSAGE' &&
            n.referenceCode === tr.tradeCode &&
            n.message.includes(msgText.slice(0, 80))
        );
        if (alreadyPersisted) continue;

        rawItems.push({
          id: `otc-msg-${msg.id}`,
          category: 'OTC',
          type: 'OTC_NEW_MESSAGE',
          severity: 'INFO',
          title: `New OTC Message on ${tr.tradeCode} (${tr.desk?.deskName || 'OTC Desk'})`,
          message: `${msg.senderName}: "${snippet}"`,
          referenceCode: tr.tradeCode,
          amount: Number(tr.cryptoAmount).toFixed(2),
          currency: 'USDT',
          status: tr.status,
          actionUrl: `/exchange?tradeId=${tr.id}`,
          actionLabel: 'Open OTC Chat',
          createdAt: new Date(msg.createdAt).toISOString(),
        });
      }
    }

    // 5c. PRE-TRADE OTC DESK INQUIRIES (ASK AVAILABILITY / CURRENCY)
    for (const inq of otcInquiries as any[]) {
      for (const msg of inq.messages || []) {
        if (msg.senderId === userId) continue;
        const msgText = String(msg.message || '');
        const snippet = msgText.length > 140 ? `${msgText.slice(0, 140)}...` : msgText;
        const alreadyPersisted = persistedNotifications.some(
          (n) =>
            n.type === 'OTC_INQUIRY_MESSAGE' &&
            n.referenceCode === inq.inquiryCode &&
            n.message.includes(msgText.slice(0, 80))
        );
        if (alreadyPersisted) continue;

        rawItems.push({
          id: `otc-inq-msg-${msg.id}`,
          category: 'OTC',
          type: 'OTC_INQUIRY_MESSAGE',
          severity: 'INFO',
          title: `OTC Desk Question (${inq.desk?.deskName || 'OTC Desk'}) [${inq.inquiryCode}]`,
          message: `${msg.senderName}: "${snippet}"`,
          referenceCode: inq.inquiryCode,
          status: inq.status,
          actionUrl: `/exchange?inquiryId=${inq.id}`,
          actionLabel: 'Open OTC Inquiry',
          createdAt: new Date(msg.createdAt).toISOString(),
        });
      }
    }

    for (const ord of p2pOrders) {
      const sideLabel = ord.buyerId === userId ? 'Buy' : 'Sell';
      const fiatCur = ord.fiatCurrency || ord.offer?.fiatCurrency || 'USD';
      const cryptoCur = ord.cryptoCurrency || ord.offer?.cryptoCurrency || 'USDT';
      rawItems.push({
        id: `p2p-${ord.id}-${ord.status}`,
        category: 'P2P',
        type: 'P2P_ORDER',
        severity:
          ord.status === 'COMPLETED'
            ? 'SUCCESS'
            : ['DISPUTED', 'CANCELLED', 'EXPIRED', 'DECLINED', 'FROZEN'].includes(ord.status)
            ? 'CRITICAL'
            : ord.status === 'PAYMENT_SENT'
            ? 'WARNING'
            : 'INFO',
        title: `P2P Escrow [${ord.orderCode}] — ${ord.status.replace(/_/g, ' ')}`,
        message: `${sideLabel} ${Number(ord.cryptoAmount).toFixed(2)} ${cryptoCur} (${fmtAmountDisplay(ord.fiatAmount, fiatCur)}) is ${ord.status.replace(/_/g, ' ').toLowerCase()}.`,
        referenceCode: ord.orderCode,
        amount: Number(ord.cryptoAmount).toFixed(2),
        currency: cryptoCur,
        status: ord.status,
        actionUrl: '/p2p?tab=orders',
        actionLabel: 'Open Trade Room',
        createdAt: ord.updatedAt.toISOString(),
      });
    }

    // 6. ACCOUNT & KYC UPDATES
    const latestKyc = kycDocuments[0] || null;
    if (user.kycStatus !== 'NOT_STARTED') {
      rawItems.push({
        id: `kyc-${user.kycStatus}-${latestKyc?.id || 'profile'}`,
        category: 'ACCOUNT',
        type: 'KYC_STATUS',
        severity:
          user.kycStatus === 'APPROVED'
            ? 'SUCCESS'
            : user.kycStatus === 'REJECTED'
            ? 'CRITICAL'
            : 'WARNING',
        title:
          user.kycStatus === 'APPROVED'
            ? 'KYC Identity Verification Approved'
            : user.kycStatus === 'REJECTED'
            ? 'KYC Verification Action Required'
            : 'KYC Documents Under Compliance Review',
        message:
          user.kycStatus === 'APPROVED'
            ? 'Your account identity is fully verified. Higher settlement and institutional transfer limits are unlocked.'
            : user.kycStatus === 'REJECTED'
            ? `Your verification document was declined.${latestKyc?.rejectionReason ? ` Reason: ${latestKyc.rejectionReason}` : ''}`
            : 'Your submitted verification document is currently queued for compliance review.',
        status: user.kycStatus,
        actionUrl: '/dashboard?tab=security',
        actionLabel: 'View Security',
        createdAt: (latestKyc?.verifiedAt || latestKyc?.createdAt || user.updatedAt).toISOString(),
      });
    }

    // Deduplicate, apply read status, sort newest first, cap at 80
    const seen = new Set<string>();
    const notifications: CustomerNotificationItem[] = rawItems
      .filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 80)
      .map((item) => {
        const itemMs = new Date(item.createdAt).getTime();
        const isRead =
          readIdsSet.has(item.id) || (lastReadAllMs > 0 && itemMs <= lastReadAllMs);
        return {
          ...item,
          isRead,
        };
      });

    const summary = {
      totalCount: notifications.length,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      p2pCount: notifications.filter((n) => n.category === 'P2P').length,
      swapCount: notifications.filter((n) => n.category === 'SWAP').length,
      supportCount: notifications.filter((n) => n.category === 'SUPPORT').length,
      fdCount: notifications.filter((n) => n.category === 'FD_PACKAGE').length,
      depositWithdrawalCount: notifications.filter(
        (n) => n.category === 'DEPOSIT' || n.category === 'WITHDRAWAL'
      ).length,
      transactionCount: notifications.filter((n) => n.category === 'TRANSACTION').length,
      accountCount: notifications.filter((n) => n.category === 'ACCOUNT').length,
      otcCount: notifications.filter((n) => n.category === 'OTC').length,
    };

    return { summary, notifications };
  }

  /**
   * GET /api/v1/wallet/notifications
   */
  async getNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const payload = await this.buildCustomerNotifications(userId);
      const total = payload.notifications.length;
      const rawPage = req.query.page ? parseInt(String(req.query.page), 10) : null;
      const rawLimit = req.query.limit ? parseInt(String(req.query.limit), 10) : null;
      let pagedNotifications = payload.notifications;
      let pageNum = 1;
      let limitNum = Math.max(1, total);
      let totalPages = 1;
      if (rawPage || rawLimit) {
        limitNum = rawLimit && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
        totalPages = Math.max(1, Math.ceil(total / limitNum));
        pageNum = rawPage && rawPage > 0 ? Math.min(rawPage, totalPages) : 1;
        pagedNotifications = payload.notifications.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      }
      res.json({
        success: true,
        data: { ...payload, notifications: pagedNotifications },
        summary: payload.summary,
        notifications: pagedNotifications,
        meta: { total, page: pageNum, limit: limitNum, totalPages },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/wallet/notifications/read
   */
  async markNotificationsRead(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.id;
      const { notificationIds, markAll } = req.body || {};
      const settingKey = `notif_state_${userId}`;

      const existing = await prisma.cmsSetting.findUnique({
        where: { key: settingKey },
      });

      let state: { lastReadAllAt?: string; readIds?: string[] } = { readIds: [] };
      if (existing?.value) {
        try {
          const parsed = JSON.parse(existing.value);
          state = {
            lastReadAllAt: parsed?.lastReadAllAt,
            readIds: Array.isArray(parsed?.readIds) ? parsed.readIds.map(String) : [],
          };
        } catch {
          state = { readIds: [] };
        }
      }

      if (markAll) {
        state.lastReadAllAt = new Date().toISOString();
        state.readIds = [];
        await prisma.userNotification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } }).catch(() => {});
      } else if (Array.isArray(notificationIds) && notificationIds.length > 0) {
        const merged = Array.from(
          new Set([...(state.readIds || []), ...notificationIds.map(String)])
        );
        state.readIds = merged.slice(-250);
        const dbNotifIds = notificationIds
          .map(String)
          .filter((nid) => nid.startsWith('un-'))
          .map((nid) => nid.slice(3));
        if (dbNotifIds.length > 0) {
          await prisma.userNotification
            .updateMany({ where: { id: { in: dbNotifIds }, userId }, data: { isRead: true } })
            .catch(() => {});
        }
      }

      await prisma.cmsSetting.upsert({
        where: { key: settingKey },
        update: {
          value: JSON.stringify(state),
        },
        create: {
          group: 'USER_NOTIFICATIONS',
          key: settingKey,
          value: JSON.stringify(state),
          description: `Notification read state for customer ${userId}`,
        },
      });

      res.json({
        success: true,
        data: state,
        lastReadAllAt: state.lastReadAllAt || null,
        readIds: state.readIds || [],
      });
    } catch (err) {
      next(err);
    }
  }
}

export const walletController = new WalletController();


