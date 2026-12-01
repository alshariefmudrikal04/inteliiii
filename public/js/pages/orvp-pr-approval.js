/** RVP: final approval of budget-coded PRs of ₱200,000 and above. */
IP.page('drvp-approval', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const remarks = $('drvpRemarks');
  const approve = $('btnApprovePr');
  const back = $('btnDisapprovePr');
  const tabs = [$('btnPrTabPending'), $('btnPrTabAll')];
  $('drvpActionForm').querySelector('input[readonly]').value = `${data.user.name} (Office of the Regional Vice President)`;
  let showAll = false;
  let shown = null;
  let desk = null;

  function counts() {
    const rows = IP.visibleRequests();
    $('orvpPrPendingCount').textContent = rows.filter((r) => r.status === 'PENDING_FINAL_RVP').length;
    $('orvpPrAllCount').textContent = rows.length;
  }

  function show(pr) {
    counts();
    if (!pr || pr.id !== shown) remarks.value = '';
    shown = pr ? pr.id : null;
    const mine = IP.can(pr, 'approve');
    $('orvpPrActivePill').textContent = pr ? IP.ref(pr) : 'No PR Selected';
    $('orvpActionSubtitle').textContent = !pr ? 'Select a Purchase Request from the list.' : (mine ? 'This PR is waiting for your final approval.' : `View only: ${pr.statusLabel}.`);
    [approve, back, remarks].forEach((el) => { el.disabled = !mine; });
    const host = $('dossierContent');
    if (!pr) { host.innerHTML = '<div style="padding:20px;text-align:center;color:var(--color-text-muted);">No Purchase Request selected.</div>'; return; }
    const coding = pr.expenseCoding || {};
    const cell = (label, value) => `<div><div style="font-size:0.7rem;font-weight:700;text-transform:uppercase;color:var(--color-text-muted);">${label}</div><div style="font-weight:700;color:var(--color-deep-green);">${esc(value || '—')}</div></div>`;
    host.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-bottom:14px;">
        ${cell('Requesting Office', pr.department.name)}${cell('Division', pr.division)}${cell('Prepared by', pr.createdBy)}
        ${cell('Mode of Procurement', pr.mode)}${cell('C.O.B / Trust', pr.cobTrust)}${cell('Expense Code', coding.expenseCode)}
        ${cell('Charge To', coding.chargeTo)}${cell('Budget Limit', coding.budgetLimit && money(coding.budgetLimit))}${cell('Status', pr.statusLabel)}
      </div>
      <div style="font-size:0.84rem;margin-bottom:12px;"><strong>Purpose:</strong> ${esc(pr.purpose || '—')}</div>
      <div class="table-responsive"><table class="custom-table"><thead><tr><th>No.</th><th>Unit</th><th>Item Description</th><th>Qty</th><th>Unit Cost</th><th>Total</th></tr></thead>
        <tbody>${IP.itemRows(pr)}<tr><td colspan="5" style="text-align:right;font-weight:800;">Grand Total</td><td class="amount-cell text-deep" style="text-align:right;">${money(pr.total)}</td></tr></tbody></table></div>
      <div id="orvpDossierDocs" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin:14px 0;"></div>
      ${IP.history(pr)}`;
    IP.attachmentGrid($('orvpDossierDocs'), pr);
  }

  desk = IP.desk({
    statuses: ['PENDING_FINAL_RVP'], body: $('orvpPrQueueBody'), columnCount: 6, all: () => showAll,
    empty: 'No Purchase Requests to show.', show,
    columns: (r) => `
      <td><span class="code-pill">${esc(IP.ref(r))}</span></td>
      <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.mode)}</div></td>
      <td>${esc(r.department.name)}</td>
      <td class="amount-cell text-deep">${money(r.total)}</td>
      <td>${IP.statusBadge(r)}<div style="font-size:0.72rem;color:var(--color-text-muted);">${r.route === 'GTE200K' ? '≥ ₱200k' : '&lt; ₱200k'}</div></td>`
  });

  tabs.forEach((tab, i) => tab.addEventListener('click', () => {
    showAll = i === 1;
    tabs.forEach((t, j) => { t.classList.toggle('btn-primary', i === j); t.classList.toggle('btn-secondary', i !== j); });
    desk.draw();
  }));

  function decide(path) {
    const pr = desk.current();
    if (!IP.can(pr, path)) return;
    if (!remarks.value.trim()) { remarks.focus(); IP.toast('Enter your remarks first.', true); return; }
    IP.busy([approve, back], async () => {
      const result = await IP.act(pr, path, { remarks: remarks.value.trim() });
      IP.toast(`${IP.ref(result)}: ${result.statusLabel}.`);
    }).then(desk.draw);
  }

  $('drvpActionForm').addEventListener('submit', (e) => e.preventDefault());
  approve.addEventListener('click', () => decide('approve'));
  back.addEventListener('click', () => decide('return'));
});
