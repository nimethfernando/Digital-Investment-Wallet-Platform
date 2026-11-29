import { prisma } from '../src/lib/prisma';
import { ventureMatchmakingService } from '../src/services/ventureMatchmaking.service';

async function runDealflowMatchmakingTest() {
  console.log('==================================================================');
  console.log('🚀 Running Bidirectional Startup–Investor / Lender Mediation E2E Test');
  console.log('==================================================================');

  const createdOppIds: string[] = [];
  const createdMatchIds: string[] = [];
  const createdListingIds: string[] = [];

  try {
    // 1. Ensure Schema (diw_venture_opportunities, diw_opportunity_applications, diw_venture_matches)
    await ventureMatchmakingService.ensureSchema();
    console.log('✅ 1. Database tables verified (opportunities, applications, mediated matches)');

    // 2. Pick 2 distinct users + an admin user
    const adminUser =
      (await prisma.user.findFirst({ where: { role: 'ADMIN' } })) ||
      (await prisma.user.findFirst());
    const founderUser = await prisma.user.findFirst({
      where: { id: { not: adminUser?.id } },
    });
    if (!adminUser || !founderUser) {
      throw new Error('Need at least 2 users in DB to test bidirectional matchmaking lifecycle');
    }
    console.log(`✅ 2. Test Actors: Investor/Admin [${adminUser.email}] & Startup Founder [${founderUser.email}]`);

    // =========================================================================
    // FLOW A: Investor submits Equity mandate -> Startup Listing -> Admin Match -> Contact -> Meeting -> SUCCESSFUL
    // =========================================================================
    const invOpp = await ventureMatchmakingService.createOpportunity(adminUser.id, {
      title: '[E2E] Fintech & AI Seed Equity Mandate',
      description: 'Private family office deploying $50k–$250k equity checks into revenue-stage fintech startups globally.',
      intent: 'OFFERING_CAPITAL',
      dealType: 'EQUITY_INVESTMENT',
      targetAmount: 200000,
      minAmount: 50000,
      maxAmount: 250000,
      currency: 'USD',
      preferredTerms: 'SAFE or Priced Seed Equity',
      tenureMonths: 36,
      industry: 'Fintech & Payments',
      stage: 'Seed',
      locationCountry: 'Global',
      contactEmail: adminUser.email,
      contactPhone: '+1-555-0199',
      status: 'PUBLISHED',
      isAdminCreated: true,
    });
    createdOppIds.push(invOpp.id);
    console.log(`✅ 3. [Flow A] Investor Mandate Created: ${invOpp.opportunityCode}`);

    // Verify contact details are masked for non-admin public viewers
    const publicList = await ventureMatchmakingService.listOpportunities({
      search: invOpp.opportunityCode,
      viewerUserId: founderUser.id,
      isAdmin: false,
    });
    const pubView = publicList.find((o) => o.id === invOpp.id);
    if (!pubView || pubView.contactEmail !== null || pubView.contactPhone !== null) {
      throw new Error('Privacy check failed: contactEmail/contactPhone leaked to non-admin viewer!');
    }
    console.log('✅ 4. Privacy Check Passed: Creator contactEmail/contactPhone hidden on public browse');

    // Create a full StartupListing profile for Flow A
    const stSlug = `e2e-fintech-venture-${Date.now()}`;
    const stListing = await prisma.startupListing.create({
      data: {
        slug: stSlug,
        companyName: '[E2E] NovaPay Cross-Border Rails',
        tagline: 'Instant SME treasury & invoice settlement',
        country: 'India',
        countryCode: 'IN',
        city: 'Bengaluru',
        industry: 'Fintech & Payments',
        stage: 'SEED',
        instrument: 'SAFE',
        valuation: '4000000.00',
        fundingTarget: '150000.00',
        minInvestment: '10000.00',
        deadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        lockInMonths: 24,
        pitchOverview: 'Growing cross-border B2B payments platform with $45k MRR.',
        pitchDeckUrl: 'https://avorabank.com/docs/novapay-deck.pdf',
        status: 'PUBLISHED',
        dueDiligenceStatus: 'VERIFIED',
        fundSeekerUserId: founderUser.id,
      },
    });
    createdListingIds.push(stListing.id);
    console.log(`✅ 5. [Flow A] Startup Profile Created: ${stListing.companyName} (${stListing.id})`);

    // Admin Smart Match Finder identifies Investor <-> Startup pair automatically
    const sugA = await ventureMatchmakingService.getAdminMatchSuggestions({
      investorOpportunityId: invOpp.id,
      startupListingId: stListing.id,
    });
    const matchedSug = sugA.suggestions.find(
      (s) => s.investor.opportunityId === invOpp.id && s.startup.startupListingId === stListing.id
    );
    if (!matchedSug || matchedSug.score < 60) {
      throw new Error(`Expected strong compatibility match suggestion, got score=${matchedSug?.score}`);
    }
    console.log(`✅ 6. [Flow A] Smart Match Finder Detected Pair: ${matchedSug.score}% Fit (${matchedSug.reasons.join(' | ')})`);

    // Admin Creates Mediated Match
    const matchA = await ventureMatchmakingService.adminCreateMatch(adminUser.id, {
      investorOpportunityId: invOpp.id,
      startupListingId: stListing.id,
      initiatorDirection: 'INVESTOR_TO_STARTUP',
      proposedAmount: 150000,
      internalNotes: 'Confidential admin screening note: both KYC verified.',
      sharedSummary: 'Strong Fintech Seed alignment. Avora Desk is coordinating intro call.',
      notifyPartiesNow: false,
    });
    createdMatchIds.push(matchA.id);
    if (matchA.status !== 'PENDING') throw new Error(`Expected PENDING, got ${matchA.status}`);
    console.log(`✅ 7. [Flow A] Mediated Match Created: ${matchA.matchCode} (Status: ${matchA.status}, Docs: ${matchA.startup.documents.length})`);

    // Verify Duplicate Match Guard
    let dupBlocked = false;
    try {
      await ventureMatchmakingService.adminCreateMatch(adminUser.id, {
        investorOpportunityId: invOpp.id,
        startupListingId: stListing.id,
      });
    } catch {
      dupBlocked = true;
    }
    if (!dupBlocked) throw new Error('Duplicate active match should have been blocked!');
    console.log('✅ 8. Duplicate Active Match Blocked Properly');

    // Admin Contacts Both Parties -> advances PENDING -> CONTACTED + creates in-app UserNotifications
    const contactRes = await ventureMatchmakingService.adminContactMatchParties(matchA.id, adminUser.id, {
      recipients: 'BOTH',
      subject: `Avora Intro: ${stListing.companyName}`,
      message: 'Please share your availability for a 30-minute Avora-facilitated intro call.',
      includeMeetingDetails: false,
    });
    if (contactRes.data.status !== 'CONTACTED') {
      throw new Error(`Expected CONTACTED after outreach, got ${contactRes.data.status}`);
    }
    console.log(`✅ 9. [Flow A] Both Parties Contacted: Status -> ${contactRes.data.status}`);

    // Admin Schedules Meeting -> auto-advances to MEETING_SCHEDULED
    const meetTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const scheduledMatch = await ventureMatchmakingService.adminUpdateMatch(matchA.id, adminUser.id, {
      meetingScheduledAt: meetTime,
      meetingMode: 'VIDEO_CALL',
      meetingLink: 'https://meet.google.com/avr-fintech-sync',
      meetingAgenda: 'Founder pitch, 2025 financials walkthrough, SAFE term alignment',
      notifyParties: true,
    });
    if (scheduledMatch.status !== 'MEETING_SCHEDULED' || !scheduledMatch.meetingLink) {
      throw new Error(`Expected MEETING_SCHEDULED with link, got ${scheduledMatch.status}`);
    }
    console.log(`✅ 10. [Flow A] Meeting Scheduled: ${scheduledMatch.meetingMode} @ ${scheduledMatch.meetingScheduledAt}`);

    // Verify Both Sides See Match & Meeting via getMyMatches — AND internalNotes is strictly hidden!
    const [invMyMatches, founderMyMatches] = await Promise.all([
      ventureMatchmakingService.getMyMatches(adminUser.id),
      ventureMatchmakingService.getMyMatches(founderUser.id),
    ]);
    const invView = invMyMatches.find((m) => m.id === matchA.id);
    const founderView = founderMyMatches.find((m) => m.id === matchA.id);
    if (!invView || !founderView) {
      throw new Error('Both Investor and Startup Founder must see their mediated match in getMyMatches!');
    }
    if (invView.internalNotes !== null || founderView.internalNotes !== null) {
      throw new Error('Security leak: Admin internalNotes exposed in user getMyMatches!');
    }
    console.log('✅ 11. [Flow A] Both Parties View Match & Meeting Link (Admin internalNotes strictly hidden)');

    // Mark Match SUCCESSFUL with meeting outcome notes
    const closedSuccess = await ventureMatchmakingService.adminUpdateMatch(matchA.id, adminUser.id, {
      status: 'SUCCESSFUL',
      meetingNotes: 'Both parties aligned on $150k SAFE tranche; legal documentation initiated.',
    });
    if (closedSuccess.status !== 'SUCCESSFUL') throw new Error('Expected SUCCESSFUL status');
    console.log(`✅ 12. [Flow A] Match Finalized -> ${closedSuccess.status}`);

    // =========================================================================
    // FLOW B: Startup submits Loan Requirement -> Lender Mandate -> Admin Match -> Meeting -> CLOSED
    // =========================================================================
    const stLoanOpp = await ventureMatchmakingService.createOpportunity(founderUser.id, {
      title: '[E2E] Healthcare Logistics Working Capital Loan',
      description: 'Profitable medical supply chain company requesting a 12-month working capital loan facility.',
      intent: 'SEEKING_CAPITAL',
      dealType: 'DEBT_LOAN',
      targetAmount: 100000,
      currency: 'USD',
      expectedInterestRate: 10.0,
      tenureMonths: 12,
      industry: 'Healthcare & BioTech',
      stage: 'Growth SME',
      locationCountry: 'India',
      documentUrl: 'https://avorabank.com/docs/medlog-financials.pdf',
      externalUrl: 'https://medlog.example.com',
    });
    createdOppIds.push(stLoanOpp.id);

    const lenderOpp = await ventureMatchmakingService.createOpportunity(adminUser.id, {
      title: '[E2E] Private Credit SME Loan Facility',
      description: 'Institutional private lender offering 6–18 month debt facilities for profitable healthcare & logistics SMEs.',
      intent: 'OFFERING_CAPITAL',
      dealType: 'DEBT_LOAN',
      targetAmount: 250000,
      minAmount: 50000,
      maxAmount: 250000,
      currency: 'USD',
      expectedInterestRate: 10.5,
      tenureMonths: 12,
      industry: 'Healthcare & BioTech',
      stage: 'Growth SME',
      locationCountry: 'India',
      status: 'PUBLISHED',
      isAdminCreated: true,
    });
    createdOppIds.push(lenderOpp.id);

    const sugB = await ventureMatchmakingService.getAdminMatchSuggestions({
      dealType: 'DEBT_LOAN',
      startupOpportunityId: stLoanOpp.id,
    });
    const matchedLoanSug = sugB.suggestions.find(
      (s) => s.investor.opportunityId === lenderOpp.id && s.startup.startupOpportunityId === stLoanOpp.id
    );
    if (!matchedLoanSug) {
      throw new Error('Flow B: Smart Match Finder failed to identify Startup Loan <-> Lender pair!');
    }
    console.log(`✅ 13. [Flow B] Reverse Loan Match Suggested: ${matchedLoanSug.score}% Fit`);

    const matchB = await ventureMatchmakingService.adminCreateMatch(adminUser.id, {
      investorOpportunityId: lenderOpp.id,
      startupOpportunityId: stLoanOpp.id,
      initiatorDirection: 'STARTUP_TO_INVESTOR',
      dealType: 'DEBT_LOAN',
      proposedAmount: 100000,
      meetingScheduledAt: meetTime,
      meetingMode: 'AVORA_DESK',
      meetingAgenda: 'Loan collateral & 12-month repayment schedule review',
      notifyPartiesNow: true,
    });
    createdMatchIds.push(matchB.id);
    if (matchB.status !== 'MEETING_SCHEDULED') {
      throw new Error(`Flow B expected MEETING_SCHEDULED, got ${matchB.status}`);
    }

    const matchBClosed = await ventureMatchmakingService.adminUpdateMatch(matchB.id, adminUser.id, {
      status: 'CLOSED',
      meetingNotes: 'Term sheet completed and archived.',
    });
    if (matchBClosed.status !== 'CLOSED') throw new Error('Flow B expected CLOSED');
    console.log(`✅ 14. [Flow B] Startup-to-Lender Loan Mediation Completed -> ${matchBClosed.status}`);

    // Admin List Matches & Counts verification
    const adminListing = await ventureMatchmakingService.adminListMatches({ search: matchA.matchCode });
    if (adminListing.matches.length !== 1 || adminListing.counts.TOTAL < 2) {
      throw new Error('Admin list matches search/count check failed');
    }
    console.log(`✅ 15. Admin Pipeline Search & KPI Counts Verified (Total in DB: ${adminListing.counts.TOTAL})`);

    console.log('------------------------------------------------------------------');
    console.log('🎉 ALL 15 BIDIRECTIONAL MATCHMAKING & MEDIATION CHECKS PASSED!');
    console.log('------------------------------------------------------------------');
  } finally {
    // Cleanup synthetic E2E test rows so DB stays completely clean
    for (const mid of createdMatchIds) {
      await prisma.$executeRawUnsafe(`DELETE FROM diw_venture_matches WHERE id = ?`, mid).catch(() => {});
    }
    for (const oid of createdOppIds) {
      await prisma.$executeRawUnsafe(`DELETE FROM diw_opportunity_applications WHERE opportunityId = ?`, oid).catch(() => {});
      await prisma.$executeRawUnsafe(`DELETE FROM diw_venture_opportunities WHERE id = ?`, oid).catch(() => {});
    }
    for (const lid of createdListingIds) {
      await prisma.startupListing.delete({ where: { id: lid } }).catch(() => {});
    }
    await prisma.userNotification
      .deleteMany({ where: { type: 'DEALFLOW_MATCH_OUTREACH', title: { contains: 'E2E' } } })
      .catch(() => {});
    console.log('🧹 Cleaned up synthetic E2E test records.');
  }
}

runDealflowMatchmakingTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Dealflow Matchmaking E2E Test Failed:', err);
    process.exit(1);
  });
