/** Budget Officer: expense coding of endorsed PRs. */
IP.page('budget-officer', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const submit = $('boSubmitBtn');
  const fields = ['boExpenseCode', 'boChargeTo', 'boBudgetLimit', 'boCertConfirmed'].map($);
  // Fund source comes from the APP and the purpose from the End-User.
  $('boCobTrust').readOnly = true;
  $('boOfficialPurpose').readOnly = true;
  $('boOfficialPurpose').required = false;
  $('boOfficialPurpose').placeholder = 'No purpose entered by the End-User';

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn-danger';
  back.style.cssText = 'width:100%;margin-top:10px;';
  back.textContent = 'Return PR to End-User with Remarks';
  const note = document.createElement('textarea');
  note.className = 'form-input';
  note.rows = 2;
  note.placeholder = 'Remarks (required only when returning the PR)';
  note.setAttribute('aria-label', 'Return remarks');
  note.style.marginTop = '12px';
  submit.insertAdjacentElement('afterend', note);
  note.insertAdjacentElement('afterend', back);
  let shown = null;

  function checkLimit(pr) {
    const limit = parseFloat($('boBudgetLimit').value) || 0;
    const short = pr ? pr.lines.filter((l) => Number(l.amount) > Number(l.appRemaining)) : [];
    const text = $('boLimitCheckText');
    if (!pr) { text.textContent = 'No case selected'; text.style.color = 'var(--color-text-muted)'; return; }
    if (short.length) {
      text.textContent = short.map((l) => `${l.description}: ${money(l.amount)} exceeds remaining ${money(l.appRemaining)}`).join('; ');
      text.style.color = 'var(--color-danger)';
    } else if (limit && Number(pr.total) > limit) {
      text.textContent = `PR total exceeds the entered budget limit by ${money(Number(pr.total) - limit)}`;
      text.style.color = 'var(--color-danger)';
    } else {
      text.textContent = `Every line is within its APP remaining budget (${pr.lines.map((l) => money(l.appRemaining)).join(', ')})`;
      text.style.color = 'var(--color-brand-green)';
    }
  }

  function show(pr) {
    const changed = !pr || pr.id !== shown;
    shown = pr ? pr.id : null;
    const set = (id, value) => { $(id).textContent = value || '—'; };
    set('sumCaseId', pr && IP.ref(pr));
    set('sumPrDate', pr && IP.date(pr.submittedAt));
    set('sumAppCode', pr && pr.lines.map((l) => l.projectTitle).filter(Boolean).join(', '));
    set('sumOffice', pr && pr.department.name);
    set('sumDivision', pr && pr.division);
    set('sumMethod', pr && pr.mode);
    $('sumItemCountPill').textContent = `${pr ? pr.lines.length : 0} Items`;
    $('sumItemsTableBody').innerHTML = pr ? IP.itemRows(pr) : IP.emptyRow(6, 'No case selected.');
    $('sumAbc').textContent = money(pr ? pr.total : 0);
    const high = pr && pr.route === 'GTE200K';
    set('sumRouting', pr && (high ? '₱200,000.00 and above: RVP gives final approval' : 'Below ₱200,000.00: Division Chief gives final approval'));
    set('sumSigPrepared', pr && pr.createdBy);
    set('sumSigRecommending', pr && (high ? 'Florencio R. Luyao Jr.' : 'Pilar T. Aizon'));
    set('sumSigApproved', pr && (high ? 'Paolo Johann C. Perez' : 'Florencio R. Luyao Jr.'));
    $('sumDocsCountPill').textContent = `${pr ? pr.attachments.length : 0} / 6 Attached`;
    IP.attachmentGrid($('sumAttachmentsGrid'), pr);
    $('boSignatoryRulePill').textContent = pr ? (high ? '₱200,000.00 Above' : 'Below ₱200,000.00') : '₱200k Rule';
    $('boFormStateBadge').textContent = pr ? 'Ready for Coding' : 'No case waiting';
    if (changed) {
      $('budgetCodingForm').reset();
      note.value = '';
    }
    $('boCobTrust').value = pr ? pr.cobTrust || '' : '';
    $('boOfficialPurpose').value = pr ? pr.purpose || '' : '';
    [...fields, note, submit, back].forEach((el) => { el.disabled = !pr; });
    submit.textContent = high ? 'Save Budget Coding & Endorse to RVP' : 'Save Budget Coding & Endorse to Division Chief';
    checkLimit(pr);
  }

  const desk = IP.desk({
    statuses: ['PENDING_BUDGET'], body: $('boQueueTableBody'), columns: IP.queueCells, columnCount: 6,
    empty: 'No endorsed Purchase Requests are waiting for budget coding.', show
  });

  $('boBudgetLimit').addEventListener('input', () => checkLimit(desk.current()));

  $('budgetCodingForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = desk.current();
    if (!pr) return;
    IP.busy([submit, back], async () => {
      const result = await IP.act(pr, 'encode-budget', {
        expense_code: $('boExpenseCode').value.trim(),
        charge_to: $('boChargeTo').value.trim() || null,
        budget_limit: $('boBudgetLimit').value || null
      });
      IP.toast(`${IP.ref(result)}: ${result.statusLabel}.`);
    }).then(desk.draw);
  });

  back.addEventListener('click', () => {
    const pr = desk.current();
    if (!pr) return;
    if (!note.value.trim()) { note.focus(); IP.toast('Enter your remarks to return this PR.', true); return; }
    IP.busy([submit, back], async () => {
      const result = await IP.act(pr, 'return', { remarks: note.value.trim() });
      IP.toast(`${IP.ref(result)} returned to the End-User.`);
    }).then(desk.draw);
  });
});

/** Budget Officer: fund verification of Purchase Orders. */
document.addEventListener('DOMContentLoaded', async () => {
  const data = await window.IntelliProcReady;
  if (!data) return;
  const { esc, money } = IP;
  const panel = document.createElement('div');
  panel.className = 'content-panel';
  panel.style.marginBottom = '24px';
  panel.innerHTML = `
    <div class="panel-header"><div class="panel-title-wrap">
      <h3>Pending PO Fund Sign-Offs</h3>
      <p>Confirm that funds are available for each Purchase Order before the BAC Head Secretariat logs the FMS Head sign-off.</p>
    </div><span class="badge badge-info" id="boPoCount"></span></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>PO / PR</th><th>Project &amp; Supplier</th><th>APP Remaining vs. PO</th><th>PO Amount</th><th style="text-align:right;">Action</th></tr></thead>
      <tbody id="boPoBody"></tbody>
    </table></div>`;
  const queue = document.getElementById('boQueueTableBody').closest('.content-panel');
  queue.insertAdjacentElement('afterend', panel);
  const body = panel.querySelector('#boPoBody');

  function draw() {
    const rows = IP.visibleRequests().filter((r) => IP.can(r, 'verify_funds'));
    panel.querySelector('#boPoCount').textContent = `${rows.length} Waiting`;
    body.innerHTML = rows.length ? rows.map((r) => `
      <tr><td><span class="code-pill">${esc(r.award.po.poNo)}</span><div class="item-category">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.award.noa.supplier.name)} • ${esc(r.department.name)}</div></td>
        <td style="font-size:0.76rem;">${r.award.po.items.map((item) => {
          const line = r.lines.find((l) => l.id === item.prLineId);
          const short = Number(item.total) > Number(line.appRemaining);
          return `<div style="color:${short ? 'var(--color-danger)' : 'inherit'};">${money(item.total)} of ${money(line.appRemaining)} remaining</div>`;
        }).join('')}</td>
        <td class="amount-cell text-deep">${money(r.award.po.amount)}</td>
        <td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-sm btn-secondary" data-view="${r.id}">View PO</button>
          <button type="button" class="btn btn-sm btn-primary" data-verify="${r.id}">Confirm Fund Verification</button></td></tr>
      <tr data-preview="${r.id}" style="display:none;"><td colspan="5">${IP.docs.card(r, 'po')}</td></tr>`).join('') : IP.emptyRow(5, 'No Purchase Order is waiting for fund verification.');
  }

  body.addEventListener('click', (e) => {
    const view = e.target.closest('[data-view]');
    if (view) {
      const row = body.querySelector(`[data-preview="${view.dataset.view}"]`);
      row.style.display = row.style.display === 'none' ? '' : 'none';
    }
    const verify = e.target.closest('[data-verify]');
    if (!verify) return;
    const pr = IP.data.purchaseRequests.find((r) => String(r.id) === verify.dataset.verify);
    if (!window.confirm(`Confirm fund verification for ${pr.award.po.poNo} (${money(pr.award.po.amount)})?`)) return;
    IP.busy(verify, async () => {
      await IP.act(pr, 'po/verify-funds');
      IP.toast(`${pr.prNo}: funds verified.`);
      draw();
    });
  });

  const filter = document.getElementById('ipDepartmentFilter');
  if (filter) filter.addEventListener('change', draw);
  draw();
});

/** Budget Officer: Phase 2C post-purchase reconciliation (actual amount spent, with proof). */
document.addEventListener('DOMContentLoaded', async () => {
  const data = await window.IntelliProcReady;
  if (!data) return;
  const { esc, money } = IP;
  const cents = (value) => Math.round(Number(String(value).replace(/,/g, '')) * 100);
  const panel = document.createElement('div');
  panel.className = 'content-panel';
  panel.style.marginBottom = '24px';
  panel.innerHTML = `
    <div class="panel-header"><div class="panel-title-wrap">
      <h3>Phase 2C Post-Purchase Reconciliation</h3>
      <p>The estimate stays reserved until you enter the actual amount spent and attach the receipts. The unused amount returns to the unit's remaining budget and the PR is marked Completed.</p>
    </div><span class="badge badge-info" id="boReconCount"></span></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>PR</th><th>Project &amp; Unit</th><th>Reserved</th><th style="text-align:right;">Action</th></tr></thead>
      <tbody id="boReconBody"></tbody>
    </table></div>
    <div class="panel-header" style="margin-top:20px;"><div class="panel-title-wrap"><h3>Reconciled Purchases</h3></div></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>PR</th><th>Project &amp; Unit</th><th>Reserved</th><th>Actual Spent</th><th>Savings Restored</th><th>Proof</th></tr></thead>
      <tbody id="boReconLog"></tbody>
    </table></div>`;
  const after = document.getElementById('boPoBody')?.closest('.content-panel') || document.getElementById('boQueueTableBody').closest('.content-panel');
  after.insertAdjacentElement('afterend', panel);
  const body = panel.querySelector('#boReconBody');
  const log = panel.querySelector('#boReconLog');

  function form(r) {
    return `
      <tr data-form="${r.id}" style="display:none;"><td colspan="4">
        <div style="padding:12px 4px;display:grid;gap:10px;">
          ${r.lines.map((l) => `
            <div style="display:grid;grid-template-columns:1fr 150px 130px;gap:10px;align-items:center;">
              <div><div class="item-name">${esc(l.description)}</div><div class="item-category">Reserved ${esc(money(l.amount))}</div></div>
              <input type="text" inputmode="decimal" class="form-control" placeholder="Actual amount" data-actual="${l.id}" data-est="${esc(l.amount)}" aria-label="Actual amount spent for ${esc(l.description)}">
              <div class="item-category" data-save="${l.id}">Savings: –</div>
            </div>`).join('')}
          <div><label class="form-label">Receipts or proof of purchase * (PDF, image, Word or Excel, up to 5 files)</label>
            <input type="file" class="form-control" data-proofs multiple accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"></div>
          <div><label class="form-label">Remarks</label><textarea class="form-control" rows="2" data-remarks></textarea></div>
          <div style="text-align:right;"><button type="button" class="btn btn-sm btn-primary" data-confirm="${r.id}">Confirm Reconciliation</button></div>
        </div></td></tr>`;
  }

  function draw() {
    const rows = IP.visibleRequests().filter((r) => IP.can(r, 'reconcile'));
    panel.querySelector('#boReconCount').textContent = `${rows.length} Waiting`;
    body.innerHTML = rows.length ? rows.map((r) => `
      <tr><td><span class="code-pill">${esc(r.prNo)}</span></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-sm btn-primary" data-open="${r.id}">Enter Actual Amount</button></td></tr>${form(r)}`).join('') : IP.emptyRow(4, 'No purchase is waiting for reconciliation.');

    const done = IP.visibleRequests().filter((r) => r.closeout?.kind === 'RECONCILIATION' && r.closeout.reconciliation);
    log.innerHTML = done.length ? done.map((r) => {
      const c = r.closeout.reconciliation;
      return `<tr><td><span class="code-pill">${esc(r.prNo)}</span></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td class="amount-cell">${money(c.estimated)}</td><td class="amount-cell text-deep">${money(c.actual)}</td><td class="amount-cell">${money(c.savings)}</td>
        <td>${c.proofs.map((p, i) => `<button type="button" class="btn btn-sm btn-secondary" data-proof="${r.id}:${i}">${esc(p.name)}</button>`).join(' ')}</td></tr>`;
    }).join('') : IP.emptyRow(6, 'Nothing has been reconciled yet.');
  }

  body.addEventListener('input', (e) => {
    const input = e.target.closest('[data-actual]');
    if (!input) return;
    const label = input.closest('tr').querySelector(`[data-save="${input.dataset.actual}"]`);
    const value = input.value.trim();
    label.textContent = /^\d{1,13}(\.\d{1,2})?$/.test(value) ? `Savings: ${money(((cents(input.dataset.est) - cents(value)) / 100).toFixed(2))}` : 'Savings: –';
  });

  body.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) {
      const row = body.querySelector(`[data-form="${open.dataset.open}"]`);
      row.style.display = row.style.display === 'none' ? '' : 'none';
      return;
    }
    const confirm = e.target.closest('[data-confirm]');
    if (!confirm) return;
    const pr = IP.data.purchaseRequests.find((r) => String(r.id) === confirm.dataset.confirm);
    const row = confirm.closest('tr');
    const inputs = [...row.querySelectorAll('[data-actual]')];
    const files = row.querySelector('[data-proofs]').files;
    if (inputs.some((i) => !/^\d{1,13}(\.\d{1,2})?$/.test(i.value.trim()))) return IP.toast('Enter the actual amount for every item, in pesos (for example 1250.50).', true);
    if (inputs.some((i) => cents(i.value) <= 0 || cents(i.value) > cents(i.dataset.est))) return IP.toast('The actual amount must be more than zero and not above the reserved amount.', true);
    if (!files.length) return IP.toast('Attach the receipts or other proof of the purchase.', true);
    if (files.length > 5) return IP.toast('Attach at most 5 files.', true);
    if (!window.confirm(`Reconcile ${pr.prNo}? The unused amount will be returned to the unit's remaining budget and the PR will be marked Completed.`)) return;
    const payload = new FormData();
    inputs.forEach((input, i) => {
      payload.append(`actuals[${i}][pr_line_id]`, input.dataset.actual);
      payload.append(`actuals[${i}][amount]`, input.value.trim());
    });
    [...files].forEach((file) => payload.append('proofs[]', file));
    payload.append('remarks', row.querySelector('[data-remarks]').value.trim());
    IP.busy(confirm, async () => {
      await IP.act(pr, 'reconcile', payload);
      IP.toast(`${pr.prNo}: reconciled and marked Completed.`);
      draw();
    });
  });

  log.addEventListener('click', (e) => {
    const button = e.target.closest('[data-proof]');
    if (!button) return;
    const [id, index] = button.dataset.proof.split(':');
    const pr = IP.data.purchaseRequests.find((r) => String(r.id) === id);
    IP.preview(pr.closeout.reconciliation.proofs[Number(index)]);
  });

  const filter = document.getElementById('ipDepartmentFilter');
  if (filter) filter.addEventListener('change', draw);
  draw();
});
