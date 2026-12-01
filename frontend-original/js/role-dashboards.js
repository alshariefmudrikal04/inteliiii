/**
 * IntelliProc Role-Specific Dashboard Engine
 * Renders a tailored dashboard (header, quick actions, 4 role KPIs,
 * My Action Queue, and section visibility) for every authorized user role.
 */
(function () {
  const TOTAL_APP_BUDGET = 12192824.04;

  function isFinished(r) {
    return r && (r.status === 'Completed' || !!(r.step14Data && r.step14Data.ntpIssued));
  }

  function isReturned(r) {
    return r && !!(r.disapproved || r.returnedByOrvp);
  }

  function getRefLabel(r) {
    return (r.prNumber && r.prNumber !== 'Pending Assignment') ? r.prNumber : r.id;
  }

  function sumAbc(list) {
    return list.reduce((acc, r) => acc + (parseFloat(r.abc) || 0), 0);
  }

  function buildRoleConfig(roleId, records) {
    const activeCases = records.filter(r => !isFinished(r));
    const finishedCases = records.filter(isFinished);
    const signedPoRecords = records.filter(r =>
      window.workflowStore && window.workflowStore.isPoSigned
        ? window.workflowStore.isPoSigned(r)
        : (!r.disapproved && (r.poApprovedByOrvp || (r.step13Data && r.step13Data.poApproved)))
    );
    const totalDeducted = signedPoRecords.reduce((acc, r) => {
      const amt = (window.workflowStore && window.workflowStore.getSignedPoAmount)
        ? window.workflowStore.getSignedPoAmount(r)
        : (parseFloat(r.step13Data?.totalAmount || r.step11Data?.contractPrice || r.step9Data?.winningPrice || r.abc) || 0);
      return acc + amt;
    }, 0);
    const remainingBudget = Math.max(0, TOTAL_APP_BUDGET - totalDeducted);
    const uncommPct = TOTAL_APP_BUDGET > 0 ? ((remainingBudget / TOTAL_APP_BUDGET) * 100).toFixed(1) : '100.0';

    switch (roleId) {
      case 'ADMIN_OFFICER_III': {
        const pending = records.filter(r => !r.disapproved && Number(r.currentStep) === 2.5);
        const recommended = records.filter(r => r.adminOfficerApproval?.action === 'Recommended Approval');
        const returned = records.filter(r => r.adminOfficerApproval?.action === 'Returned to End-User');
        return {
          badge: 'Admin Officer III Dashboard',
          title: 'Admin Officer III — Recommending Approval Dashboard',
          subtitle: 'Review Purchase Requests below ₱200,000.00, verify supporting documents, and endorse recommending approvals to the Budget Officer.',
          showAppSection: false,
          showReturnedAlert: false,
          actions: [
            { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false },
            { href: 'pages/admin-officer.html', label: 'Open Recommending Desk →', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Pending Recommending', value: String(pending.length), sub: 'PRs below ₱200,000 awaiting action', trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Recommended & Endorsed', value: String(recommended.length), sub: 'Forwarded to Budget Officer', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Returned for Revision', value: String(returned.length), sub: 'Sent back to End-Users', trendClass: '' },
            { cardClass: 'card-remaining', title: 'Value Under Review', value: formatCurrency(sumAbc(pending)), sub: 'Combined ABC in queue', trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: PRs Awaiting Recommending Approval',
          queueSubtitle: 'Purchase Requests below ₱200,000.00 endorsed by End-Users for your review.',
          queueEmpty: 'All caught up! No PRs are currently awaiting Admin Officer III recommending approval.',
          queueItems: pending.map(r => ({
            record: r,
            stageBadge: 'Below ₱200,000.00',
            stageClass: 'badge-success',
            ctaLabel: 'Review & Recommend →',
            ctaHref: `pages/admin-officer.html?id=${r.id}`
          }))
        };
      }

      case 'BUDGET_OFFICER': {
        const pending = records.filter(r => !r.disapproved && Number(r.currentStep) === 3);
        const coded = records.filter(r => !!r.step3Data);
        return {
          badge: 'Budget Officer Dashboard',
          title: 'Budget & Finance — Budget Coding Dashboard',
          subtitle: 'Review endorsed Purchase Requests, encode C.O.B/Trust & Expense Codes, verify FY 2026 APP availability, and endorse for approval.',
          showAppSection: true,
          showReturnedAlert: false,
          actions: [
            { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false },
            { href: 'pages/budget-officer.html', label: 'Open Budget Coding Desk →', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Pending Budget Coding', value: String(pending.length), sub: 'PRs awaiting fund certification', trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Certified & Coded PRs', value: String(coded.length), sub: 'CY 2026 COB / APP certified', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Deducted (Signed POs)', value: formatCurrency(totalDeducted), sub: `Across ${signedPoRecords.length} ORVP-signed PO${signedPoRecords.length === 1 ? '' : 's'}`, trendClass: '' },
            { cardClass: 'card-remaining', title: 'Remaining FY 2026 Balance', value: formatCurrency(remainingBudget), sub: `${uncommPct}% remaining`, trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: PRs Awaiting Budget Coding & Purpose',
          queueSubtitle: 'Endorsed by Admin Officer III (< ₱200k) or Division Chief (≥ ₱200k).',
          queueEmpty: 'No endorsed PRs are currently awaiting Budget Coding & Purpose.',
          queueItems: pending.map(r => {
            const isAbove = (parseFloat(r.abc) || 0) >= 200000;
            return {
              record: r,
              stageBadge: isAbove ? '≥ ₱200k → Next: ORVP' : '< ₱200k → Next: Division Chief',
              stageClass: isAbove ? 'badge-warning' : 'badge-success',
              ctaLabel: 'Review PR & Code Budget →',
              ctaHref: `pages/budget-officer.html?id=${r.id}`
            };
          })
        };
      }

      case 'DIVISION_CHIEF': {
        const pendingRec = records.filter(r => !r.disapproved && Number(r.currentStep) === 2.75);
        const pendingApp = records.filter(r => !r.disapproved && Number(r.currentStep) === 3.5);
        const pendingAll = [...pendingRec, ...pendingApp];
        const processed = records.filter(r => !!r.divisionChiefRecommending || r.divisionChiefApproval?.action === 'Approved');
        return {
          badge: 'Division Chief Dashboard',
          title: 'Division Chief (MSD) — Approval Dashboard',
          subtitle: 'Record recommending approval for PRs ₱200,000 and above (to Budget Officer) and approve budget-coded PRs below ₱200,000 (to ORVP).',
          showAppSection: false,
          showReturnedAlert: false,
          actions: [
            { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false },
            { href: 'pages/head-officer.html', label: 'Open Division Chief Desk →', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Pending Recommending (≥ ₱200k)', value: String(pendingRec.length), sub: 'Endorse to Budget Officer', trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Pending Approval (< ₱200k)', value: String(pendingApp.length), sub: 'Budget-coded PRs → ORVP', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Endorsed / Approved', value: String(processed.length), sub: 'Actioned by Division Chief', trendClass: '' },
            { cardClass: 'card-remaining', title: 'Value Pending Action', value: formatCurrency(sumAbc(pendingAll)), sub: `${pendingAll.length} total cases in queue`, trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: PRs Awaiting Division Chief Action',
          queueSubtitle: 'Includes PRs ≥ ₱200,000 for Recommending Approval and budget-coded PRs below ₱200,000 for Approval.',
          queueEmpty: 'No PRs are currently awaiting Division Chief action.',
          queueItems: pendingAll.map(r => {
            const isRec = Number(r.currentStep) === 2.75;
            return {
              record: r,
              stageBadge: isRec ? 'Recommending Approval (≥ ₱200k)' : 'PR & Budget Approval (< ₱200k)',
              stageClass: isRec ? 'badge-warning' : 'badge-success',
              ctaLabel: isRec ? 'Recommend Approval →' : 'Review & Approve →',
              ctaHref: `pages/head-officer.html?id=${r.id}`
            };
          })
        };
      }

      case 'GSU': {
        const pendingRfq = records.filter(r => !r.disapproved && Number(r.currentStep) === 7.5);
        const pendingPrintEndorse = records.filter(r => !r.disapproved && Number(r.currentStep) === 8);
        const pendingEncodeRfq = records.filter(r => !r.disapproved && Number(r.currentStep) === 8.5);
        const pendingAoq = records.filter(r => !r.disapproved && Number(r.currentStep) === 9);
        const pendingPrDesk = records.filter(r => !r.disapproved && (Number(r.currentStep) === 4 || Number(r.currentStep) === 6));
        const failedCases = records.filter(r => !!(r.failedBidding || r.failedBiddingFlag));
        const pendingAll = [...pendingPrDesk, ...pendingRfq, ...pendingPrintEndorse, ...pendingEncodeRfq, ...pendingAoq];
        return {
          badge: 'GSU Procurement Dashboard',
          title: 'General Services Unit (GSU) Dashboard',
          subtitle: 'Approve RFQs, print & physically endorse RFQs to the Canvasser (3-day supplier compliance), encode filled-out RFQs returned by suppliers, and conduct Bid Opening & AOQ.',
          showAppSection: false,
          showReturnedAlert: false,
          actions: [
            { href: 'pages/gsu-desk.html', label: 'GSU PR & RFQ Desk', primary: false },
            { href: 'pages/encode-rfq.html', label: `Encode Filled-Out RFQ (${pendingEncodeRfq.length})`, primary: false },
            { href: 'pages/bid-opening.html', label: 'Bid Opening & AOQ →', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'RFQ Approval & Endorsement', value: String(pendingRfq.length + pendingPrintEndorse.length), sub: `${pendingRfq.length} to approve • ${pendingPrintEndorse.length} to print & endorse`, trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Encode Filled-Out RFQs', value: String(pendingEncodeRfq.length), sub: 'Returned by suppliers (3-day window)', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Pending Bid Opening & AOQ', value: String(pendingAoq.length), sub: `${pendingPrDesk.length} PR Desk tasks queued`, trendClass: '' },
            { cardClass: 'card-remaining', title: 'Failed Bidding Cases', value: String(failedCases.length), sub: 'No-price AOQ declarations', trendClass: '' }
          ],
          queueTitle: 'My Action Queue: GSU Pending Tasks',
          queueSubtitle: 'RFQs to approve/print/endorse physically, filled-out RFQs returned by suppliers to encode, and cases ready for Bid Opening & AOQ.',
          queueEmpty: 'No pending RFQ approvals, physical endorsements, filled-out RFQ encodings, or Bid Opening evaluations at the GSU Desk.',
          queueItems: pendingAll.map(r => {
            const step = Number(r.currentStep);
            if (step === 9) {
              return {
                record: r,
                stageBadge: r.failedBiddingFlag ? 'Failed Bidding AOQ' : 'Bid Opening & AOQ',
                stageClass: r.failedBiddingFlag ? 'badge-danger' : 'badge-warning',
                ctaLabel: 'Open Bid Opening & AOQ →',
                ctaHref: `pages/bid-opening.html?id=${r.id}`
              };
            }
            if (step === 8.5) {
              const qCount = (r.step8Data && r.step8Data.quotesReceived) ? r.step8Data.quotesReceived.length : 0;
              const maxS = r.procurementMethod === 'Direct Contracting' ? 1 : 3;
              return {
                record: r,
                stageBadge: `Encode Filled-Out RFQ (${qCount}/${maxS} Encoded)`,
                stageClass: 'badge-info',
                ctaLabel: 'Encode Filled-Out RFQ →',
                ctaHref: `pages/encode-rfq.html?id=${r.id}`
              };
            }
            if (step === 8) {
              return {
                record: r,
                stageBadge: r.step8Data?.reCanvassing ? 'Re-Canvassing: Print & Endorse' : 'Print RFQ & Endorse Physically',
                stageClass: 'badge-success',
                ctaLabel: 'Print & Endorse to Canvasser →',
                ctaHref: `pages/gsu-desk.html?id=${r.id}`
              };
            }
            return {
              record: r,
              stageBadge: step === 7.5 ? 'RFQ Approval' : 'GSU PR Desk',
              stageClass: 'badge-info',
              ctaLabel: step === 7.5 ? 'Review & Approve RFQ →' : 'Open GSU Desk →',
              ctaHref: `pages/gsu-desk.html?id=${r.id}`
            };
          })
        };
      }

      case 'ORVP': {
        const pendingPr = records.filter(r => !r.disapproved && Number(r.currentStep) === 5);
        const pendingNoa = records.filter(r => !r.disapproved && Number(r.currentStep) === 11.5);
        const pendingPo = records.filter(r => !r.disapproved && Number(r.currentStep) === 13.5);
        const pendingNtp = records.filter(r => !r.disapproved && Number(r.currentStep) === 14.5);
        const pendingAll = [...pendingPr, ...pendingNoa, ...pendingPo, ...pendingNtp];
        const totalApproved = records.filter(r => r.approvedByOrvp || r.step5Data?.action === 'Approved').length
          + records.filter(r => r.noaApprovedByOrvp || r.step11Data?.noaApproved).length
          + records.filter(r => r.poApprovedByOrvp || r.step13Data?.poApproved).length
          + records.filter(r => r.ntpApprovedByOrvp || r.step14Data?.ntpApproved).length;
        return {
          badge: 'ORVP Executive Dashboard',
          title: 'Office of the Regional Vice President (ORVP) Dashboard',
          subtitle: 'Executive oversight and signature acknowledgement desk for Purchase Requests, Notices of Award (NOA), Purchase Orders (PO), and Notices to Proceed (NTP).',
          showAppSection: false,
          showReturnedAlert: false,
          actions: [
            { href: 'pages/orvp-pr-approval.html', label: `PR Approval (${pendingPr.length})`, primary: true },
            { href: 'pages/orvp-noa-approval.html', label: `NOA Approval (${pendingNoa.length})`, primary: false },
            { href: 'pages/orvp-po-approval.html', label: `PO Approval (${pendingPo.length})`, primary: false },
            { href: 'pages/orvp-ntp-approval.html', label: `NTP Approval (${pendingNtp.length})`, primary: false }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Pending PR Approvals', value: String(pendingPr.length), sub: 'Endorse approved PRs to End-User', trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Pending NOA & PO Sign-off', value: String(pendingNoa.length + pendingPo.length), sub: `${pendingNoa.length} NOA • ${pendingPo.length} PO`, trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Pending NTP Sign-off', value: String(pendingNtp.length), sub: 'Acknowledge & endorse back to BAC Sec', trendClass: '' },
            { cardClass: 'card-remaining', title: 'Executive Sign-offs Issued', value: String(totalApproved), sub: 'PR, NOA, PO & NTP sign-offs', trendClass: 'trend-up' }
          ],
          queueTitle: 'Executive Action Queue: PR, NOA, PO & NTP Sign-offs',
          queueSubtitle: 'All procurement documents currently awaiting Office of the Regional Vice President approval or signature acknowledgement.',
          queueEmpty: 'No PRs, NOAs, POs, or NTPs are currently awaiting ORVP action.',
          queueItems: pendingAll.map(r => {
            const step = Number(r.currentStep);
            if (step === 5) {
              return { record: r, stageBadge: 'Purchase Request (PR)', stageClass: 'badge-warning', ctaLabel: 'Approve PR →', ctaHref: `pages/orvp-pr-approval.html?id=${r.id}` };
            }
            if (step === 11.5) {
              return { record: r, stageBadge: 'Notice of Award (NOA)', stageClass: 'badge-info', ctaLabel: 'Acknowledge NOA →', ctaHref: `pages/orvp-noa-approval.html?id=${r.id}` };
            }
            if (step === 13.5) {
              return { record: r, stageBadge: 'Purchase Order (PO)', stageClass: 'badge-success', ctaLabel: 'Acknowledge PO →', ctaHref: `pages/orvp-po-approval.html?id=${r.id}` };
            }
            return { record: r, stageBadge: 'Notice to Proceed (NTP)', stageClass: 'badge-success', ctaLabel: 'Acknowledge NTP →', ctaHref: `pages/orvp-ntp-approval.html?id=${r.id}` };
          })
        };
      }

      case 'PRO_IX_BAC': {
        const pending = records.filter(r => !r.disapproved && Number(r.currentStep) === 10);
        const reviewed = records.filter(r => !!r.step10Data);
        const directBypass = records.filter(r => r.procurementMethod === 'Direct Contracting' && Number(r.currentStep) >= 11);
        return {
          badge: 'PRO IX BAC Dashboard',
          title: 'Bids and Awards Committee (PRO IX BAC) Dashboard',
          subtitle: 'Review Abstracts of Quotation (AOQ) opened by GSU, select the Winning Bidder, and endorse award recommendations to the BAC Secretariat.',
          showAppSection: false,
          showReturnedAlert: false,
          actions: [
            { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false },
            { href: 'pages/bac-review.html', label: 'Open BAC Review Desk →', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Pending AOQ Reviews', value: String(pending.length), sub: 'Awaiting winning bidder selection', trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Recommended for NOA', value: String(reviewed.length), sub: 'Endorsed to BAC Secretariat', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Direct Contracting Bypassed', value: String(directBypass.length), sub: '1 Sole Supplier straight to NOA', trendClass: '' },
            { cardClass: 'card-remaining', title: 'Value Pending BAC', value: formatCurrency(sumAbc(pending)), sub: 'Combined ABC for deliberation', trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: AOQs Awaiting PRO IX BAC Review & Winning Bidder Selection',
          queueSubtitle: 'Review GSU Abstracts of Quotation, select the Winning Bidder, and endorse exclusively to the BAC Secretariat.',
          queueEmpty: 'No Abstracts of Quotation are currently awaiting PRO IX BAC review.',
          queueItems: pending.map(r => ({
            record: r,
            stageBadge: 'Select Winning Bidder',
            stageClass: 'badge-warning',
            ctaLabel: 'Review AOQ & Select Winner →',
            ctaHref: `pages/bac-review.html?id=${r.id}`
          }))
        };
      }

      case 'BAC_SEC': {
        const pendingNoa = records.filter(r => !r.disapproved && Number(r.currentStep) === 11 && !r.failedBidding);
        const pendingFb = records.filter(r => !r.disapproved && Number(r.currentStep) === 11 && !!r.failedBidding);
        const signedNoasReady = records.filter(r =>
          !r.disapproved &&
          !r.failedBidding &&
          (r.noaApprovedByOrvp || r.step11Data?.noaApproved) &&
          !r.step11Data?.physicallyEndorsedToSupplier
        );
        const pendingPo = records.filter(r =>
          !r.disapproved &&
          (Number(r.currentStep) === 13 || (Number(r.currentStep) === 12 && (r.noaApprovedByOrvp || r.step11Data?.noaApproved)))
        );
        const signedPosReady = records.filter(r =>
          !r.disapproved &&
          !r.failedBidding &&
          (r.poApprovedByOrvp || r.step13Data?.poApproved) &&
          !r.step13Data?.physicallyEndorsedToSupplier
        );
        const signedNtpsReady = records.filter(r =>
          !r.disapproved &&
          !r.failedBidding &&
          (Number(r.currentStep) === 14.75 || ((r.ntpApprovedByOrvp || r.step14Data?.ntpApproved) && !r.step14Data?.ntpIssued))
        );
        const totalSignedToPrint = signedNoasReady.length + signedPosReady.length + signedNtpsReady.length;
        const pendingNtp = records.filter(r => !r.disapproved && (Number(r.currentStep) === 14 || Number(r.currentStep) === 14.75) && !isFinished(r));
        const seenIds = new Set();
        const pendingAll = [...pendingNoa, ...pendingFb, ...pendingPo, ...signedNoasReady, ...pendingNtp, ...signedPosReady, ...signedNtpsReady].filter(r => {
          if (seenIds.has(r.id)) return false;
          seenIds.add(r.id);
          return true;
        });
        return {
          badge: 'BAC Secretariat Dashboard',
          title: 'BAC Secretariat — NOA, PO & NTP Dashboard',
          subtitle: 'Prepare and endorse official NOAs, POs, and NTPs, and use the unified Signed Docs (Print) hub to print ORVP-signed NOAs, POs, and NTPs for supplier release.',
          showAppSection: true,
          showReturnedAlert: false,
          actions: [
            { href: 'pages/bac-signed-docs.html', label: `Signed Docs to Print (${totalSignedToPrint})`, primary: totalSignedToPrint > 0 },
            { href: 'pages/bac-sec.html', label: `Prepare NOA (${pendingNoa.length})`, primary: totalSignedToPrint === 0 && pendingNoa.length > 0 },
            { href: 'pages/bac-po.html', label: `Prepare PO (${pendingPo.length})`, primary: totalSignedToPrint === 0 && pendingNoa.length === 0 },
            { href: 'pages/notice-to-proceed.html', label: `Prepare NTP (${records.filter(r => !r.disapproved && Number(r.currentStep) === 14 && !isFinished(r)).length})`, primary: false }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'NOA Prep & Signed Print', value: String(signedNoasReady.length + pendingNoa.length + pendingFb.length), sub: signedNoasReady.length > 0 ? `${signedNoasReady.length} ORVP-signed NOA ready to print` : (pendingFb.length > 0 ? `${pendingFb.length} Failed Bidding AOQ` : 'Ready for NOA drafting'), trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Pending PO Generation', value: String(pendingPo.length), sub: 'ORVP-signed NOAs ready for PO', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Pending Notice to Proceed', value: String(pendingNtp.length), sub: 'ORVP-approved POs ready for NTP', trendClass: '' },
            { cardClass: 'card-remaining', title: 'Finished Procurements', value: String(finishedCases.length), sub: 'Completed (NTP Issued)', trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: BAC Secretariat Tasks',
          queueSubtitle: 'ORVP-signed NOAs ready to print & prepare PO, NOA preparation, Failed Bidding AOQs, and NTP issuance.',
          queueEmpty: 'No NOAs, POs, or NTPs are currently pending at the BAC Secretariat Desk.',
          queueItems: pendingAll.map(r => {
            const step = Number(r.currentStep);
            const isPoReady = step === 13 || (step === 12 && (r.noaApprovedByOrvp || r.step11Data?.noaApproved));
            const needsSignedPrint = (r.noaApprovedByOrvp || r.step11Data?.noaApproved) && !r.step11Data?.physicallyEndorsedToSupplier;
            if (step === 11 && r.failedBidding) {
              return { record: r, stageBadge: 'Failed Bidding AOQ', stageClass: 'badge-danger', ctaLabel: 'Review Failed Bidding →', ctaHref: `pages/bac-sec.html?id=${r.id}` };
            }
            if (step === 11) {
              return { record: r, stageBadge: r.procurementMethod === 'Direct Contracting' ? 'NOA (Direct Contracting)' : 'Prepare NOA', stageClass: 'badge-info', ctaLabel: 'Prepare NOA →', ctaHref: `pages/bac-sec.html?id=${r.id}` };
            }
            if (isPoReady) {
              return {
                record: r,
                stageBadge: needsSignedPrint ? 'NOA Signed • Print NOA & Prepare PO' : 'Prepare Purchase Order (PO)',
                stageClass: needsSignedPrint ? 'badge-success' : 'badge-warning',
                ctaLabel: 'Prepare PO →',
                ctaHref: `pages/bac-po.html?id=${r.id}`
              };
            }
            const needsSignedPoPrint = (r.poApprovedByOrvp || r.step13Data?.poApproved) && !r.step13Data?.physicallyEndorsedToSupplier;
            if (needsSignedPrint) {
              return { record: r, stageBadge: 'NOA Signed by ORVP • Ready to Print', stageClass: 'badge-success', ctaLabel: 'Print Signed NOA →', ctaHref: `pages/bac-signed-docs.html?tab=noa&id=${r.id}` };
            }
            if (step === 14.75) {
              return { record: r, stageBadge: 'NTP Signed by ORVP • Ready to Print', stageClass: 'badge-success', ctaLabel: 'Print & Complete NTP →', ctaHref: `pages/bac-signed-docs.html?tab=ntp&id=${r.id}` };
            }
            if (needsSignedPoPrint) {
              return { record: r, stageBadge: 'PO Signed by ORVP • Ready to Print', stageClass: 'badge-success', ctaLabel: 'Print Signed PO →', ctaHref: `pages/bac-signed-docs.html?tab=po&id=${r.id}` };
            }
            return { record: r, stageBadge: 'Issue Notice to Proceed (NTP)', stageClass: 'badge-success', ctaLabel: 'Prepare NTP →', ctaHref: `pages/notice-to-proceed.html?id=${r.id}` };
          })
        };
      }

      case 'END_USER':
      default: {
        const pendingEu = records.filter(r => !r.disapproved && [2, 7, 12].includes(Number(r.currentStep)));
        return {
          badge: 'End-User Workspace Dashboard',
          title: 'End-User Procurement Dashboard',
          subtitle: 'Initiate APP-aligned procurements, prepare Purchase Requests and RFQs, deliver NOAs, and monitor department APP balances.',
          showAppSection: true,
          showReturnedAlert: true,
          actions: [
            { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false },
            { href: 'pages/procurement-request.html', label: 'Prepare PR', primary: false },
            { href: 'pages/market-study.html', label: '+ Initiate Procurement Planning', primary: true }
          ],
          kpis: [
            { cardClass: 'card-app', title: 'Active Workflows', value: String(activeCases.length), sub: `${finishedCases.length} Finished • ${records.length} Total`, trendClass: 'trend-info' },
            { cardClass: 'card-budget', title: 'Total Allocated Budget', value: formatCurrency(TOTAL_APP_BUDGET), sub: '100% Approved • COB FY 2026', trendClass: 'trend-up' },
            { cardClass: 'card-requested', title: 'Deducted (Signed POs)', value: formatCurrency(totalDeducted), sub: `Across ${signedPoRecords.length} ORVP-signed PO${signedPoRecords.length === 1 ? '' : 's'}`, trendClass: '' },
            { cardClass: 'card-remaining', title: 'Available Balance', value: formatCurrency(remainingBudget), sub: `${uncommPct}% remaining`, trendClass: 'trend-up' }
          ],
          queueTitle: 'My Action Queue: Pending End-User Tasks',
          queueSubtitle: 'Purchase Requests to finalize/revise, ORVP-approved PRs ready for RFQ, and approved NOAs for supplier delivery.',
          queueEmpty: 'No pending End-User actions right now. Click "+ Initiate Procurement Planning" or "Prepare PR" to start a new request.',
          queueItems: pendingEu.map(r => {
            const step = Number(r.currentStep);
            if (step === 2) {
              return {
                record: r,
                stageBadge: isReturned(r) ? 'Returned for Revision' : 'PR Preparation',
                stageClass: isReturned(r) ? 'badge-danger' : 'badge-warning',
                ctaLabel: isReturned(r) ? 'Review & Revise PR →' : 'Complete PR →',
                ctaHref: `pages/procurement-request.html?id=${r.id}`
              };
            }
            if (step === 7) {
              return {
                record: r,
                stageBadge: 'Approved by ORVP • Ready for RFQ',
                stageClass: 'badge-success',
                ctaLabel: 'Prepare RFQ →',
                ctaHref: `pages/rfq.html?id=${r.id}`
              };
            }
            return {
              record: r,
              stageBadge: 'NOA Approved • Deliver & Post',
              stageClass: 'badge-info',
              ctaLabel: 'Deliver NOA →',
              ctaHref: `pages/noa-delivery.html?id=${r.id}`
            };
          })
        };
      }
    }
  }

  function renderRoleDashboard(activeRole, records) {
    const cfg = buildRoleConfig(activeRole.id, records);

    // 1. Update page title & header
    document.title = 'IntelliProc – DASHBOARD';
    const badgeEl = document.getElementById('dashRoleBadge');
    const titleEl = document.getElementById('dashPageTitle');
    const subtitleEl = document.getElementById('dashPageSubtitle');
    const actionsEl = document.getElementById('dashHeaderActions');

    if (badgeEl) badgeEl.textContent = `${activeRole.title} • ${activeRole.name}`;
    if (titleEl) titleEl.textContent = 'DASHBOARD';
    if (subtitleEl) subtitleEl.textContent = cfg.subtitle;
    if (actionsEl) {
      actionsEl.innerHTML = cfg.actions.map(a => `
        <a href="${a.href}" class="btn ${a.primary ? 'btn-primary' : 'btn-secondary'}">${a.label}</a>
      `).join('');
    }

    // 2. Render Role-Specific 4 KPI Cards
    const metricsEl = document.getElementById('dashMetricsGrid');
    if (metricsEl) {
      const icons = [
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />',
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />',
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />',
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />'
      ];
      metricsEl.innerHTML = cfg.kpis.map((k, idx) => `
        <div class="metric-card ${k.cardClass}">
          <div class="metric-header">
            <span class="metric-title">${k.title}</span>
            <div class="metric-icon-wrap">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                ${icons[idx % icons.length]}
              </svg>
            </div>
          </div>
          <div class="metric-value">${k.value}</div>
          <div class="metric-subtext">
            <span class="${k.trendClass}">${k.sub}</span>
          </div>
        </div>
      `).join('');
    }

    // 3. Render Role-Specific "My Action Queue" Panel
    const queueTitleEl = document.getElementById('roleQueueTitle');
    const queueSubtitleEl = document.getElementById('roleQueueSubtitle');
    const queueBadgeEl = document.getElementById('roleQueueCountBadge');
    const queueBodyEl = document.getElementById('roleActionQueueBody');

    if (queueTitleEl) queueTitleEl.textContent = cfg.queueTitle;
    if (queueSubtitleEl) queueSubtitleEl.textContent = cfg.queueSubtitle;
    if (queueBadgeEl) {
      queueBadgeEl.textContent = `${cfg.queueItems.length} Pending`;
      queueBadgeEl.className = cfg.queueItems.length > 0 ? 'badge badge-warning' : 'badge badge-success';
    }
    if (queueBodyEl) {
      if (cfg.queueItems.length === 0) {
        queueBodyEl.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-muted); padding: 24px;">${cfg.queueEmpty}</td></tr>`;
      } else {
        queueBodyEl.innerHTML = cfg.queueItems.map(item => {
          const r = item.record;
          return `
            <tr>
              <td>
                <span class="code-pill">${getRefLabel(r)}</span>
                <div style="font-size: 0.72rem; color: var(--color-text-muted); margin-top: 2px;">${r.createdAt || ''}</div>
              </td>
              <td>
                <div class="item-name">${r.title}</div>
                <div class="item-category">${r.requestingOffice || 'PRO IX'}</div>
              </td>
              <td><span class="badge badge-neutral">${r.procurementMethod || '—'}</span></td>
              <td class="amount-cell text-deep">${formatCurrency(r.abc)}</td>
              <td><span class="badge ${item.stageClass}">${item.stageBadge}</span></td>
              <td style="text-align: right; white-space: nowrap;">
                <a href="${item.ctaHref}" class="btn btn-sm btn-primary">${item.ctaLabel}</a>
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    // 4. Toggle APP Baseline Panel Visibility per Role
    const appPanel = document.getElementById('dashAppBaselinePanel');
    if (appPanel) {
      appPanel.style.display = cfg.showAppSection ? 'block' : 'none';
    }

    return cfg;
  }

  window.renderRoleDashboard = renderRoleDashboard;
})();
