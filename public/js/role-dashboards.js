/**
 * IntelliProc Role-Specific Dashboard Engine
 * Renders a tailored dashboard (header, quick actions, role KPIs,
 * My Action Queue, and section visibility) for every authorized user role.
 * Cards follow the dashboard table of the process document; figures come from
 * the server.
 */
(function () {

  function buildRoleConfig(roleId, records, budget) {
    const at = (...statuses) => records.filter(r => statuses.includes(r.status));
    const acted = (step, ...decisions) => records.filter(r => r.approvals.some(a => a.step === step && decisions.includes(a.decision)));
    const count = list => String(list.length);
    const money = value => formatCurrency(value);
    const card = (cardClass, title, value, sub, trendClass = '') => ({ cardClass, title, value, sub, trendClass });
    const tracker = { href: '#workflowTrackerSection', label: 'Workflow Tracker', primary: false };
    const desk = (href, label) => ({ href, label, primary: true });
    const todo = records.filter(r => r.actions.length > 0);

    switch (roleId) {
      case 'ADMIN_OFFICER_III':
        return {
          subtitle: 'Review Purchase Requests below ₱200,000.00, verify supporting documents, and endorse them to the Budget Officer.',
          showAppSection: false,
          actions: [tracker, desk('pages/admin-officer.html', 'Open Recommending Desk →')],
          kpis: [
            card('card-app', 'PRs Pending Review', count(at('PENDING_ADMIN_REC')), 'Below ₱200,000.00', 'trend-info'),
            card('card-budget', 'Endorsed to Budget Officer', count(acted('PENDING_ADMIN_REC', 'ENDORSED')), 'Recommended and forwarded', 'trend-up'),
            card('card-requested', 'Returned with Remarks', count(acted('PENDING_ADMIN_REC', 'RETURNED')), 'Sent back to End-Users')
          ],
          queueTitle: 'My Action Queue: PRs Awaiting Recommending Approval',
          queue: todo
        };
      case 'BUDGET_OFFICER':
        return {
          subtitle: 'Encode expense coding for endorsed Purchase Requests and monitor remaining budget.',
          showAppSection: true,
          actions: [tracker, desk('pages/budget-officer.html', 'Open Budget Desk →')],
          kpis: [
            card('card-app', 'Pending Expense Coding', count(at('PENDING_BUDGET')), 'Endorsed PRs awaiting coding', 'trend-info'),
            card('card-requested', 'Pending 2C Reconciliations', count(at('APPROVED_PENDING_RECON')), 'Actual spend and proof to enter'),
            card('card-budget', 'Pending PO Fund Sign-Offs', count(at('PO_PENDING_FUND_VERIFY')), 'Purchase Orders awaiting verification'),
            card('card-remaining', 'Regional Remaining COB', money(budget.remaining), `of ${money(budget.allocated)} allocated`, 'trend-up')
          ],
          queueTitle: 'My Action Queue: Expense Coding & PO Fund Sign-Offs',
          queue: todo
        };
      case 'DIVISION_CHIEF':
        return {
          subtitle: 'Recommend Purchase Requests of ₱200,000.00 and above, and give final approval to budget-coded requests below ₱200,000.00.',
          showAppSection: false,
          actions: [tracker, desk('pages/head-officer.html', 'Open Approval Desk →')],
          kpis: [
            card('card-app', 'Recommending Review', count(at('PENDING_DIVCHIEF_REC')), '₱200,000.00 and above', 'trend-info'),
            card('card-requested', 'Final Approval', count(at('PENDING_FINAL_DIVCHIEF')), 'Below ₱200,000.00, budget coded'),
            card('card-budget', 'Approved / Cleared PRs', count(acted('PENDING_FINAL_DIVCHIEF', 'APPROVED')), 'Given final approval', 'trend-up')
          ],
          queueTitle: 'My Action Queue: PRs Awaiting Division Chief Action',
          queue: todo
        };
      case 'ORVP':
        return {
          subtitle: 'Final approval of budget-coded Purchase Requests of ₱200,000.00 and above, and NOA, PO and NTP signature confirmations.',
          showAppSection: false,
          actions: [tracker, desk('pages/orvp-pr-approval.html', 'Open PR Approval →')],
          kpis: [
            card('card-app', 'High-Value PRs Pending', count(at('PENDING_FINAL_RVP')), '₱200,000.00 and above', 'trend-info'),
            card('card-requested', 'NOA / PO / NTP Awaiting Signature', count(at('NOA_AWAITING_RVP_SIGN', 'PO_PENDING_RVP', 'NTP_PENDING_RVP')), 'PO signature deducts the budget'),
            card('card-budget', 'Total Regional Budget Obligated', money(Number(budget.allocated) - Number(budget.remaining)), `of ${money(budget.allocated)} allocated`, 'trend-up')
          ],
          queueTitle: 'Executive Sign-Off Queue: PR Approvals and Awarding Sign-Offs',
          queue: todo
        };
      case 'GSU': {
        const gsu = at('RFQ_PENDING_GSU', 'CANVASSING', 'THREE_DAY_CHECK', 'BID_OPENING', 'AWARDED_PENDING_ENDORSE');
        return {
          subtitle: 'Approve RFQs, encode returned quotations, conduct bid opening, and prepare the Abstract of Quotation.',
          showAppSection: false,
          actions: [tracker, desk('pages/gsu-desk.html', 'Open GSU Desk →')],
          kpis: [
            card('card-app', 'RFQs Pending Approval', count(at('RFQ_PENDING_GSU')), 'Approve and print 3 copies', 'trend-info'),
            card('card-requested', 'Bid Opening Queue (3-Day Check)', count(at('CANVASSING', 'THREE_DAY_CHECK', 'BID_OPENING')), 'Canvassing to bid opening'),
            card('card-budget', 'Ready for BAC Sec Endorsement', count(at('AWARDED_PENDING_ENDORSE')), 'Awarded by the BAC Chairperson'),
            card('card-remaining', 'Total GSU Queue', count(gsu), 'Cases at GSU', 'trend-up')
          ],
          queueTitle: 'My Action Queue: GSU Pending Tasks',
          queue: todo
        };
      }
      case 'PRO_IX_BAC': {
        const awarded = records.filter(r => r.award && r.award.selectedQuotationId);
        // In centavos, so the sum stays exact.
        const savings = awarded.reduce((sum, r) => {
          const winner = (r.rfq.quotations || []).find(q => q.id === r.award.selectedQuotationId);
          return winner ? sum + Math.round(Number(r.total) * 100) - Math.round(Number(winner.price) * 100) : sum;
        }, 0) / 100;
        return {
          subtitle: 'Review valid Abstracts of Quotation from GSU and select the winning supplier.',
          showAppSection: false,
          actions: [tracker, desk('pages/bac-review.html', 'Open Bid Awarding Desk →')],
          kpis: [
            card('card-app', 'AOQs Ready for Bid Awarding', count(at('AOQ_PENDING_BAC')), 'Received from GSU', 'trend-info'),
            card('card-requested', 'Awarded Contracts', count(awarded), 'Winning bidder selected'),
            card('card-budget', 'Total Budget Variance / Savings', money(savings), 'ABC less awarded price', 'trend-up')
          ],
          queueTitle: 'AOQs Awaiting the BAC Chairperson',
          queue: at('AOQ_PENDING_BAC')
        };
      }
      case 'BAC_SEC':
        return {
          subtitle: 'Prepare the NOA, PO and NTP, record offline sign-offs, and keep the APP registry.',
          showAppSection: true,
          actions: [tracker, desk('pages/bac-sec.html', 'Open Award Desk →'), desk('upload-app.html', 'Upload APP Excel →')],
          kpis: [
            card('card-app', 'Pending NOA / PO / NTP', count(todo), 'Phases 2A and 2B', 'trend-info'),
            card('card-requested', 'Ongoing Public Bidding', count(at('ONGOING_PUBLIC_BIDDING', 'AWARDED_EXTERNAL')), 'Phase 2D (external)'),
            card('card-budget', 'APP Line Items', String(budget.lines), money(budget.allocated), 'trend-up')
          ],
          queueTitle: 'BAC Secretariat: Cases Received',
          queue: records.filter(r => r.actions.length > 0 || ['ONGOING_PUBLIC_BIDDING', 'AWARDED_EXTERNAL', 'FAILED_BIDDING'].includes(r.status))
        };
      default:
        return {
          subtitle: 'Your unit’s budget, Purchase Requests and next actions.',
          showAppSection: true,
          actions: [tracker, desk('pages/procurement-request.html', '+ Create PR')],
          kpis: [
            card('card-app', 'My Unit’s Allocated Budget', money(budget.allocated), `${budget.lines} APP line items`, 'trend-info'),
            card('card-remaining', 'My Unit’s Remaining Balance', money(budget.remaining), 'Available for requests', 'trend-up'),
            card('card-budget', 'My Active PRs', count(records.filter(r => !['FAILED_BIDDING', 'COMPLETED'].includes(r.status))), 'Draft and in progress'),
            card('card-requested', 'Action Needed', count(todo), 'Drafts, returned, or approved for RFQ', todo.length ? 'trend-info' : '')
          ],
          queueTitle: 'My Action Queue: Pending End-User Tasks',
          queue: todo
        };
    }
  }

  function renderRoleDashboard(activeRole, records, budget) {
    const cfg = buildRoleConfig(activeRole.id, records, budget);

    // 1. Update page title & header
    document.title = 'IntelliProc – Dashboard';
    const badgeEl = document.getElementById('dashRoleBadge');
    const titleEl = document.getElementById('dashPageTitle');
    const subtitleEl = document.getElementById('dashPageSubtitle');
    const actionsEl = document.getElementById('dashHeaderActions');

    if (badgeEl) badgeEl.textContent = `${activeRole.title} • ${activeRole.name}`;
    if (titleEl) titleEl.textContent = 'Dashboard';
    if (subtitleEl) subtitleEl.textContent = cfg.subtitle;
    if (actionsEl) {
      actionsEl.innerHTML = cfg.actions.map(a => `
        <a href="${a.href}" class="btn ${a.primary ? 'btn-primary' : 'btn-secondary'}">${a.label}</a>
      `).join('');
    }

    // 2. Render Role-Specific KPI Cards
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
    if (queueSubtitleEl) queueSubtitleEl.textContent = 'Cases currently at your desk.';
    if (queueBadgeEl) {
      queueBadgeEl.textContent = `${cfg.queue.length} Pending`;
      queueBadgeEl.className = cfg.queue.length > 0 ? 'badge badge-warning' : 'badge badge-success';
    }
    if (queueBodyEl) {
      queueBodyEl.innerHTML = cfg.queue.length === 0
        ? IP.emptyRow(6, 'Nothing is waiting for you right now.')
        : cfg.queue.map(r => {
          const page = IP.workPage(r);
          return `
            <tr>
              <td>
                <span class="code-pill">${IP.esc(IP.ref(r))}</span>
                <div style="font-size: 0.72rem; color: var(--color-text-muted); margin-top: 2px;">${IP.esc(IP.date(r.createdAt))}</div>
              </td>
              <td>
                <div class="item-name">${IP.esc(IP.title(r))}</div>
                <div class="item-category">${IP.esc(r.department.name)}</div>
              </td>
              <td><span class="badge badge-neutral">${IP.esc(r.mode)}</span></td>
              <td class="amount-cell text-deep">${formatCurrency(r.total)}</td>
              <td>${IP.statusBadge(r)}</td>
              <td style="text-align: right; white-space: nowrap;">
                <a href="${page ? `pages/${page}` : `pages/${r.rfq && r.rfq.aoq ? 'bid-opening' : 'workflow-tracker'}.html?id=${r.id}`}" class="btn btn-sm btn-primary">${page ? 'Open →' : 'View →'}</a>
              </td>
            </tr>
          `;
        }).join('');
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
