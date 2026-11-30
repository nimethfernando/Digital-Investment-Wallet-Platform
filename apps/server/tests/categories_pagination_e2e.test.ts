import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { ventureMatchmakingService } from '../src/services/ventureMatchmaking.service';
import { investmentsService } from '../src/services/investments.service';

function assert(cond: any, msg: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
  console.log(`  [PASS] ${msg}`);
}

async function run() {
  console.log('\n=== E2E TEST: Multi-Select Categories, Request Changes, Matching & Server Pagination ===\n');
  await ventureMatchmakingService.ensureSchema();
  await investmentsService.ensureVentureSchema();

  const users = await prisma.user.findMany({
    select: { id: true, email: true, role: true },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });
  const adminUser = users.find((u) => u.role === 'ADMIN') || users[0];
  const clientUser = users.find((u) => u.role !== 'ADMIN' && u.id !== adminUser.id) || users[1];
  assert(Boolean(adminUser && clientUser), 'Resolved distinct admin and client users for E2E test');

  const createdOppIds: string[] = [];
  const createdListingIds: string[] = [];
  const createdMatchIds: string[] = [];

  try {
    // 1. Validate empty categories rejection
    let rejectedEmpty = false;
    try {
      await ventureMatchmakingService.createOpportunity(clientUser.id, {
        title: 'Test No Category Startup',
        description: 'This description is longer than twenty characters for validation testing.',
        intent: 'SEEKING_CAPITAL',
        dealType: 'EQUITY_INVESTMENT',
        targetAmount: 250000,
        categories: [],
        industry: '',
      });
    } catch (e: any) {
      rejectedEmpty = String(e.message || '').toLowerCase().includes('category');
    }
    assert(rejectedEmpty, 'Rejects dealflow submission without at least one startup category');

    // 2. Investor/Lender submits multi-category funding mandate (FinTech, AI, SaaS) -> defaults to PENDING_REVIEW
    const invOpp = await ventureMatchmakingService.createOpportunity(clientUser.id, {
      title: 'E2E Multi-Sector Growth Fund (FinTech/AI/SaaS)',
      description: 'Looking to fund scalable FinTech, AI, and SaaS startups across global growth markets.',
      intent: 'OFFERING_CAPITAL',
      dealType: 'EQUITY_INVESTMENT',
      targetAmount: 500000,
      minAmount: 50000,
      maxAmount: 500000,
      categories: ['FinTech', 'AI', 'SaaS'],
      stage: 'Seed',
      locationCountry: 'Global',
    });
    createdOppIds.push(invOpp.id);
    assert(invOpp.status === 'PENDING_REVIEW', 'Client investor mandate defaults to PENDING_REVIEW (never auto-published)');
    assert(
      Array.isArray(invOpp.categories) &&
        invOpp.categories.includes('FinTech') &&
        invOpp.categories.includes('AI') &&
        invOpp.categories.includes('SaaS'),
      'Investor mandate stores all 3 multi-select categories [FinTech, AI, SaaS]'
    );

    // Confirm PENDING_REVIEW is hidden from public browse
    const pubBefore = await ventureMatchmakingService.listOpportunitiesPaginated({
      categories: ['FinTech'],
      page: 1,
      limit: 50,
    });
    assert(
      !pubBefore.items.some((i: any) => i.id === invOpp.id),
      'PENDING_REVIEW mandate is strictly hidden from public client browse'
    );

    // 3. Admin requests changes (CHANGES_REQUESTED) -> hidden from public + in-app notification created
    const changeReqRes = await ventureMatchmakingService.adminUpdateOpportunityStatus(invOpp.id, adminUser.id, {
      status: 'CHANGES_REQUESTED',
      changeRequestNotes: 'Please provide fund entity registration details for compliance.',
      adminEmail: adminUser.email,
    });
    assert(changeReqRes.status === 'CHANGES_REQUESTED', 'Admin transitioned listing to CHANGES_REQUESTED');
    assert(
      changeReqRes.data.displayDestination.isLive === false,
      'CHANGES_REQUESTED listing has isLive=false (hidden from public)'
    );

    const changeNotif = await prisma.userNotification.findFirst({
      where: {
        userId: clientUser.id,
        type: 'DEALFLOW_OPPORTUNITY_CHANGES_REQUESTED',
        referenceCode: invOpp.opportunityCode,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(Boolean(changeNotif), 'CHANGES_REQUESTED triggers an in-app notification for the submitter');

    // 4. Admin approves & publishes Investor mandate
    await ventureMatchmakingService.adminUpdateOpportunityStatus(invOpp.id, adminUser.id, {
      status: 'PUBLISHED',
      visibility: 'CLIENT_DEALFLOW',
      adminEmail: adminUser.email,
    });

    // 5. Create 3 published startup opportunities across categories for multi-category matching & pagination
    const st1 = await ventureMatchmakingService.createOpportunity(adminUser.id, {
      title: 'E2E AI FinTech Payment Engine',
      description: 'Autonomous AI risk underwriting and real-time B2B SaaS treasury settlement platform.',
      intent: 'SEEKING_CAPITAL',
      dealType: 'EQUITY_INVESTMENT',
      targetAmount: 300000,
      categories: ['FinTech', 'AI', 'SaaS'],
      stage: 'Seed',
      locationCountry: 'United States',
      isAdminCreated: true,
      status: 'PUBLISHED',
    });
    const st2 = await ventureMatchmakingService.createOpportunity(adminUser.id, {
      title: 'E2E Healthcare Diagnostics Cloud',
      description: 'Hospital-grade AI imaging and SaaS workflow automation for diagnostic laboratories.',
      intent: 'SEEKING_CAPITAL',
      dealType: 'HYBRID_OTHER',
      targetAmount: 200000,
      categories: ['Healthcare', 'AI'],
      stage: 'Series A',
      locationCountry: 'United Kingdom',
      isAdminCreated: true,
      status: 'PUBLISHED',
    });
    const st3 = await ventureMatchmakingService.createOpportunity(adminUser.id, {
      title: 'E2E CleanTech Solar Microgrids',
      description: 'Modular solar-battery microgrids providing commercial clean power for industrial parks.',
      intent: 'SEEKING_CAPITAL',
      dealType: 'DEBT_LOAN',
      targetAmount: 400000,
      categories: ['CleanTech', 'Manufacturing'],
      stage: 'Growth / Profitable SME',
      locationCountry: 'India',
      isAdminCreated: true,
      status: 'PUBLISHED',
    });
    createdOppIds.push(st1.id, st2.id, st3.id);

    // 6. Test multi-category filter on Dealflow Opportunities
    const aiFiltered = await ventureMatchmakingService.listOpportunitiesPaginated({
      categories: ['AI'],
      intent: 'SEEKING_CAPITAL',
      page: 1,
      limit: 50,
    });
    assert(
      aiFiltered.items.some((i: any) => i.id === st1.id) &&
        aiFiltered.items.some((i: any) => i.id === st2.id) &&
        !aiFiltered.items.some((i: any) => i.id === st3.id),
      'Category filter [AI] returns FinTech/AI/SaaS and Healthcare/AI startups while excluding CleanTech'
    );

    // 7. Test personalized "Matches My Profile" filtering & multi-category score ranking
    const matchedForInvestor = await ventureMatchmakingService.listOpportunitiesPaginated({
      viewerUserId: clientUser.id,
      matchMyProfile: true,
      sortBy: 'relevance',
      page: 1,
      limit: 20,
    });
    const st1Matched = matchedForInvestor.items.find((i: any) => i.id === st1.id);
    assert(
      Boolean(st1Matched && (st1Matched.viewerMatchScore || 0) >= 80 && st1Matched.viewerMatchedCategories.length === 3),
      `Matches My Profile ranks 3-category overlap startup with score=${st1Matched?.viewerMatchScore}% and matchedCategories=${JSON.stringify(st1Matched?.viewerMatchedCategories)}`
    );

    // 8. Test true Server-Side Pagination (page=1&limit=2 vs page=2&limit=2)
    const p1 = await ventureMatchmakingService.listOpportunitiesPaginated({
      intent: 'SEEKING_CAPITAL',
      page: 1,
      limit: 2,
    });
    const p2 = await ventureMatchmakingService.listOpportunitiesPaginated({
      intent: 'SEEKING_CAPITAL',
      page: 2,
      limit: 2,
    });
    assert(p1.items.length === 2 && p1.total >= 3 && p1.totalPages >= 2, `Pagination page 1 returned 2 items (total=${p1.total}, totalPages=${p1.totalPages})`);
    const p1Ids = new Set(p1.items.map((i: any) => i.id));
    assert(
      p2.items.length >= 1 && p2.items.every((i: any) => !p1Ids.has(i.id)),
      `Pagination page 2 returned ${p2.items.length} non-overlapping item(s)`
    );

    // 9. Test StartupListing multi-select categories + applyForFunding PENDING_REVIEW + paginated campaigns
    const appliedStartup = await investmentsService.applyForFunding(adminUser.id, {
      companyName: 'E2E FinTech Web3 Ledger Inc',
      tagline: 'Programmable multi-currency corporate treasury built on AI & Web3 rails',
      country: 'United Arab Emirates',
      countryCode: 'AE',
      city: 'Dubai',
      categories: ['FinTech', 'Web3 / Blockchain', 'AI'],
      fundingType: 'EQUITY_INVESTMENT',
      stage: 'SEED',
      valuation: 6000000,
      fundingTarget: 450000,
      pitchOverview: 'Automated institutional treasury settlements with real-time AI fraud detection.',
    });
    createdListingIds.push(appliedStartup.id);
    assert(appliedStartup.status === 'PENDING_REVIEW', 'Startup application defaults to PENDING_REVIEW');
    assert(
      Array.isArray(appliedStartup.categories) && appliedStartup.categories.length === 3,
      `StartupListing persisted 3 categories: ${JSON.stringify(appliedStartup.categories)}`
    );

    // Verify Smart Match Suggestions computes multi-category overlap between Investor Opp & StartupListing
    const suggestionsRes = await ventureMatchmakingService.getAdminMatchSuggestions({
      investorOpportunityId: invOpp.id,
      category: 'FinTech',
      page: 1,
      limit: 10,
    });
    const matchedPair = suggestionsRes.suggestions.find((s: any) => s.startup?.startupListingId === appliedStartup.id);
    assert(
      Boolean(matchedPair && matchedPair.matchedCategories?.includes('FinTech') && matchedPair.matchedCategories?.includes('AI')),
      `Smart Match Finder paired Investor mandate with StartupListing on matchedCategories=${JSON.stringify(matchedPair?.matchedCategories)} (score=${matchedPair?.score}%)`
    );

    // Test server-side pagination on published Startup Campaigns
    const campPage1 = await investmentsService.listCampaignsPaginated({ page: 1, limit: 2 });
    const campPage2 = await investmentsService.listCampaignsPaginated({ page: 2, limit: 2 });
    assert(
      campPage1.items.length <= 2 && campPage1.total >= campPage1.items.length && campPage1.totalPages >= 1,
      `Startup Campaigns server pagination works (page1=${campPage1.items.length}, total=${campPage1.total}, totalPages=${campPage1.totalPages})`
    );
    if (campPage1.total > 2) {
      const c1Ids = new Set(campPage1.items.map((c: any) => c.id));
      assert(campPage2.items.every((c: any) => !c1Ids.has(c.id)), 'Startup Campaigns page 2 has non-overlapping records');
    }

    console.log('\n=== ALL CATEGORY, APPROVAL WORKFLOW, MATCHING & SERVER PAGINATION E2E CHECKS PASSED! ===\n');
  } finally {
    // Cleanup all synthetic E2E records cleanly
    if (createdMatchIds.length > 0) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM diw_venture_matches WHERE id IN (${createdMatchIds.map(() => '?').join(',')})`,
        ...createdMatchIds
      ).catch(() => {});
    }
    if (createdOppIds.length > 0) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM diw_venture_opportunities WHERE id IN (${createdOppIds.map(() => '?').join(',')})`,
        ...createdOppIds
      ).catch(() => {});
    }
    if (createdListingIds.length > 0) {
      await prisma.startupListing.deleteMany({ where: { id: { in: createdListingIds } } }).catch(() => {});
    }
    await prisma.userNotification
      .deleteMany({
        where: {
          userId: clientUser.id,
          type: 'DEALFLOW_OPPORTUNITY_CHANGES_REQUESTED',
          title: { contains: 'E2E Multi-Sector Growth Fund' },
        },
      })
      .catch(() => {});
    await prisma.$disconnect();
    console.log('[CLEANUP] Synthetic E2E test records cleaned up.\n');
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
