/** BAC Head Secretariat: Phase 2D, public bidding run outside IntelliProc. */
document.addEventListener('DOMContentLoaded', async () => {
  const data = await window.IntelliProcReady;
  if (!data) return;
  const { esc, money } = IP;
  const cents = (value) => Math.round(Number(String(value).replace(/,/g, '')) * 100);
  const panel = document.createElement('div');
  panel.className = 'content-panel';
  panel.style.marginBottom = '32px';
  panel.innerHTML = `
    <div class="panel-header"><div class="panel-title-wrap">
      <h3>Phase 2D External Public Bidding</h3>
      <p>Approved Public Bidding requests are bid outside IntelliProc. Record the award, then enter the actual budget used. Only then is it deducted from the unit's remaining budget.</p>
    </div><span class="badge badge-info" id="pbCount"></span></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>PR</th><th>Project &amp; Unit</th><th>Approved ABC</th><th>Status</th><th style="text-align:right;">Action</th></tr></thead>
      <tbody id="pbBody"></tbody>
    </table></div>
    <div class="panel-header" style="margin-top:20px;"><div class="panel-title-wrap"><h3>Completed Public Biddings</h3></div></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>PR</th><th>Project &amp; Unit</th><th>Approved ABC</th><th>Actual Budget Used</th></tr></thead>
      <tbody id="pbLog"></tbody>
    </table></div>`;
  const anchor = document.getElementById('noaQueueBody').closest('.content-panel');
  anchor.insertAdjacentElement('afterend', panel);
  const body = panel.querySelector('#pbBody');
  const log = panel.querySelector('#pbLog');

  function form(r) {
    return `
      <tr data-form="${r.id}" style="display:none;"><td colspan="5">
        <div style="padding:12px 4px;display:grid;gap:10px;">
          ${r.lines.map((l) => `
            <div style="display:grid;grid-template-columns:1fr 170px;gap:10px;align-items:center;">
              <div><div class="item-name">${esc(l.description)}</div><div class="item-category">Approved ${esc(money(l.amount))} • APP remaining ${esc(money(l.appRemaining))}</div></div>
              <input type="text" inputmode="decimal" class="form-control" placeholder="Actual budget used" data-actual="${l.id}" data-est="${esc(l.amount)}" aria-label="Actual budget used for ${esc(l.description)}">
            </div>`).join('')}
          <div><label class="form-label">Remarks</label><textarea class="form-control" rows="2" data-remarks></textarea></div>
          <div style="text-align:right;"><button type="button" class="btn btn-sm btn-primary" data-complete="${r.id}">Mark Completed &amp; Deduct Budget</button></div>
        </div></td></tr>`;
  }

  function action(r) {
    if (IP.can(r, 'set_awarded')) return `<button type="button" class="btn btn-sm btn-primary" data-award="${r.id}">Mark as Awarded</button>`;
    if (IP.can(r, 'complete_external')) return `<button type="button" class="btn btn-sm btn-primary" data-open="${r.id}">Enter Actual Budget Used</button>`;
    return '';
  }

  function draw() {
    const rows = IP.visibleRequests().filter((r) => ['ONGOING_PUBLIC_BIDDING', 'AWARDED_EXTERNAL'].includes(r.status));
    panel.querySelector('#pbCount').textContent = `${rows.length} Ongoing`;
    body.innerHTML = rows.length ? rows.map((r) => `
      <tr><td><span class="code-pill">${esc(r.prNo)}</span></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td>${IP.statusBadge(r)}</td>
        <td style="text-align:right;white-space:nowrap;">${action(r)}</td></tr>${IP.can(r, 'complete_external') ? form(r) : ''}`).join('') : IP.emptyRow(5, 'No Public Bidding request is ongoing.');

    const done = IP.visibleRequests().filter((r) => r.closeout?.kind === 'PUBLIC_BIDDING' && r.closeout.actualBudgetUsed !== null);
    log.innerHTML = done.length ? done.map((r) => `
      <tr><td><span class="code-pill">${esc(r.prNo)}</span></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td class="amount-cell">${money(r.total)}</td><td class="amount-cell text-deep">${money(r.closeout.actualBudgetUsed)}</td></tr>`).join('') : IP.emptyRow(4, 'No Public Bidding has been completed yet.');
  }

  body.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) {
      const row = body.querySelector(`[data-form="${open.dataset.open}"]`);
      row.style.display = row.style.display === 'none' ? '' : 'none';
      return;
    }
    const award = e.target.closest('[data-award]');
    if (award) {
      const pr = IP.data.purchaseRequests.find((r) => String(r.id) === award.dataset.award);
      if (!window.confirm(`Record that ${pr.prNo} was awarded? No budget is deducted until you enter the actual budget used.`)) return;
      IP.busy(award, async () => {
        await IP.act(pr, 'external/award', {});
        IP.toast(`${pr.prNo}: marked as awarded.`);
        draw();
      });
      return;
    }
    const complete = e.target.closest('[data-complete]');
    if (!complete) return;
    const pr = IP.data.purchaseRequests.find((r) => String(r.id) === complete.dataset.complete);
    const row = complete.closest('tr');
    const inputs = [...row.querySelectorAll('[data-actual]')];
    if (inputs.some((i) => !/^\d{1,13}(\.\d{1,2})?$/.test(i.value.trim()))) return IP.toast('Enter the actual budget used for every item, in pesos (for example 1250.50).', true);
    if (inputs.some((i) => cents(i.value) <= 0 || cents(i.value) > cents(i.dataset.est))) return IP.toast('The actual budget used must be more than zero and not above the approved amount.', true);
    const total = inputs.reduce((sum, i) => sum + cents(i.value), 0);
    if (!window.confirm(`Complete ${pr.prNo} and deduct ${money((total / 100).toFixed(2))} from the remaining budget? This cannot be undone.`)) return;
    IP.busy(complete, async () => {
      await IP.act(pr, 'external/complete', {
        actuals: inputs.map((i) => ({ pr_line_id: i.dataset.actual, amount: i.value.trim() })),
        remarks: row.querySelector('[data-remarks]').value.trim(),
      });
      IP.toast(`${pr.prNo}: completed and budget deducted.`);
      draw();
    });
  });

  const filter = document.getElementById('ipDepartmentFilter');
  if (filter) filter.addEventListener('change', draw);
  draw();
});
