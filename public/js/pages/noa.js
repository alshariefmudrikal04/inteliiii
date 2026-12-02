/** BAC Head Secretariat: prepare, print and endorse the Notice of Award to the RVP. */
IP.page('bac-sec', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const modal = $('prepareNoaModal');
  const form = $('noaForm');
  const submit = $('btnSubmitNoaForm');
  const confirmBox = $('modalNoaOrvpApproved');
  const map = IP.fields({
    date: 'modalNoaDate', rfq_no: 'modalNoaRfqRef', bid_date: 'modalNoaBidDate', rep_name: 'modalNoaRepName',
    rep_position: 'modalNoaRepPos', salutation: 'modalNoaSalutation', address: 'modalNoaAddress',
    project_description: 'modalNoaProjectDesc', signatory: 'modalNoaSignatory', annex_h: 'modalNoaAnnexHReq',
    conforme_name: 'modalNoaConformeName', conforme_date: 'modalNoaConformeDate',
    endorse_to: 'modalNoaEndorseTo', endorse_remarks: 'modalNoaEndorseRemarks'
  });
  const defaults = { endorse_to: $('modalNoaEndorseTo').value, endorse_remarks: $('modalNoaEndorseRemarks').value };
  let open = null;
  let editing = false;

  IP.hideField('modalNoaSheetRef');
  ['modalNoaPriceNum', 'modalNoaPriceWords'].forEach((id) => { $(id).readOnly = true; });

  // Unit prices are entered here for Direct Contracting, which has no canvass.
  const prices = document.createElement('div');
  prices.className = 'form-group';
  prices.style.gridColumn = '1 / -1';
  $('modalNoaPriceNum').closest('.form-group').before(prices);

  const rfqLabel = $('modalNoaRfqRef').closest('.form-group');

  const unitPrices = () => [...prices.querySelectorAll('[data-line]')].map((i) => ({ pr_line_id: Number(i.dataset.line), unit_price: i.value.trim() }));

  // The document as it will be saved; the server recomputes every amount.
  function draft() {
    if (!editing) return IP.docs.saved(open, 'noa');
    const q = IP.winningQuotation(open);
    const amount = q ? Number(q.price) : unitPrices().reduce((sum, item) => {
      const line = open.lines.find((l) => l.id === item.pr_line_id);
      return sum + Math.round(Number(line.quantity) * Number(item.unit_price || 0) * 100) / 100;
    }, 0);
    return { noaNo: $('modalNoaNumber').value.trim(), amount, supplier: { name: $('modalNoaSupplier').value.trim() }, details: map.read() };
  }

  function refresh() {
    if (!open) return;
    const doc = draft();
    $('modalNoaPriceNum').value = Number(doc.amount || 0).toFixed(2);
    $('modalNoaPriceWords').value = doc.amountWords || IP.docs.words(doc.amount);
    IP.docs.fill($('noaLetterPreview'), open, 'noa', doc);
  }

  function openCase(pr) {
    open = pr;
    editing = IP.can(pr, 'generate_noa');
    const direct = IP.docs.isDirect(pr);
    const q = IP.winningQuotation(pr);
    const doc = pr.award && pr.award.noa;
    const values = doc ? doc.details : {
      date: IP.longDate(),
      rfq_no: pr.rfq && pr.rfq.details.rfq_no,
      bid_date: q && q.details.date_endorsed ? IP.date(q.details.date_endorsed) : '',
      rep_name: q && q.details.contact_person,
      address: q && q.supplierAddress,
      project_description: `Procurement of ${IP.title(pr)} for PhilHealth Regional Office IX`,
      signatory: 'PAOLO JOHANN C. PEREZ',
      ...defaults
    };
    map.fill(values);
    $('modalNoaRecordId').value = pr.id;
    $('modalNoaNumber').value = doc ? doc.noaNo : '';
    $('modalNoaNumber').placeholder = `e.g. NOA-${IP.today().slice(0, 4)}-001`;
    $('modalNoaSupplier').value = doc ? doc.supplier.name : (q ? q.supplier : '');
    rfqLabel.style.display = direct ? 'none' : '';
    $('modalNoaRfqRef').required = !direct;
    prices.innerHTML = direct && editing ? `<label class="form-label">Unit Price per Item (Php) *</label>${pr.lines.map((l) => `
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
        <span style="flex:1;font-size:0.78rem;">${esc(l.description)} — ${esc(Number(l.quantity))} ${esc(l.unit || '')} (ABC ${money(l.amount)})</span>
        <input type="number" class="form-input" style="max-width:150px;" min="0" step="0.01" required data-line="${l.id}" value="${esc(l.unitCost)}">
      </div>`).join('')}` : '';
    prices.style.display = prices.innerHTML ? '' : 'none';
    [...form.querySelectorAll('input, textarea, select')].forEach((i) => { i.disabled = !editing; });
    $('modalNoaSupplier').readOnly = !direct;
    confirmBox.checked = !editing;
    submit.style.display = editing ? '' : 'none';
    $('noaConfirmWrap').style.display = editing ? '' : 'none';
    $('noaReprintBanner').style.display = editing ? 'none' : 'block';
    $('noaPrintStatusBadge').textContent = editing ? 'Not Yet Printed' : 'Printed & Endorsed';
    $('noaPrintStatusBadge').className = `badge ${editing ? 'badge-warning' : 'badge-success'}`;
    refresh();
    modal.classList.add('active');
  }

  window.printBacDoc = () => {
    if (!open) return;
    IP.docs.print(IP.docs.card(open, 'noa', draft()));
    $('noaPrintStatusBadge').textContent = 'Printed';
    $('noaPrintStatusBadge').className = 'badge badge-success';
  };

  function draw() {
    const all = IP.visibleRequests();
    const pending = all.filter((r) => r.status === 'NOA_PENDING_GENERATE');
    const prepared = all.filter((r) => r.award && r.award.noa);
    const failed = all.filter((r) => r.status === 'FAILED_BIDDING');
    const signed = all.filter((r) => r.status === 'NOA_SIGNED');

    $('noaQueueBody').innerHTML = pending.length ? pending.map((r) => {
      const q = IP.winningQuotation(r);
      return `
      <tr><td><span class="code-pill">${esc(r.prNo)}</span></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)} • ${esc(r.mode)}</div></td>
        <td>${esc(q ? q.supplier : 'Direct Contracting supplier')}</td>
        <td class="amount-cell text-deep">${money(q ? q.price : r.total)}${q ? '' : '<div class="item-category">ABC</div>'}</td>
        <td style="text-align:right;white-space:nowrap;">
          ${r.award && r.award.apr ? `<button type="button" class="btn btn-sm btn-secondary" data-apr="${r.id}">APR</button> ` : ''}
          ${r.rfq && r.rfq.aoq ? `<a class="btn btn-sm btn-secondary" href="bid-opening.html?id=${r.id}">AOQ</a> ` : ''}
          <button type="button" class="btn btn-sm btn-primary" data-prepare="${r.id}">Prepare NOA →</button></td></tr>`;
    }).join('') : IP.emptyRow(5, 'No awards are waiting for a Notice of Award.');

    $('bacPrintedLogPanel').style.display = prepared.length ? 'block' : 'none';
    $('bacPrintedLogBody').innerHTML = prepared.map((r) => `
      <tr><td><span class="code-pill">${esc(r.award.noa.noaNo)}</span><div class="item-category">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.award.noa.supplier.name)}</div></td>
        <td>${esc(r.award.noa.details.endorse_to || 'RVP')}</td>
        <td>${IP.statusBadge(r)}<div class="item-category">${esc(IP.date(r.award.noa.preparedAt, true))}</div></td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm btn-secondary" data-prepare="${r.id}">Reprint NOA</button></td></tr>`).join('');

    $('failedBiddingQueueBody').innerHTML = failed.length ? failed.map((r) => `
      <tr><td><span class="code-pill">${esc(r.prNo)}</span><div class="item-category">${esc(r.rfq.details.rfq_no || 'RFQ')}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td><span class="badge badge-danger">No-Price AOQ</span><div class="item-category">${esc(IP.date(r.rfq.aoq.generatedAt))}</div></td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td style="text-align:right;"><a class="btn btn-sm btn-secondary" href="bid-opening.html?id=${r.id}">View AOQ</a></td></tr>`).join('') : IP.emptyRow(5, 'No failed bidding.');

    $('bacSignedNoaAlertBanner').style.display = signed.length ? 'flex' : 'none';
    $('bacSignedNoaAlertText').textContent = `${signed.length} signed NOA(s) are ready to deliver to the supplier.`;
    const link = $('bacSignedNoaAlertBanner').querySelector('a');
    link.href = 'noa-delivery.html';
    link.textContent = 'Record Supplier Conforme →';
  }

  const find = (id) => IP.data.purchaseRequests.find((r) => String(r.id) === String(id));
  document.querySelector('.page-container').addEventListener('click', (e) => {
    const prepare = e.target.closest('[data-prepare]');
    if (prepare) openCase(find(prepare.dataset.prepare));
    const apr = e.target.closest('[data-apr]');
    if (apr) IP.preview(find(apr.dataset.apr).award.apr);
  });
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = open;
    if (!editing) return;
    const details = map.read();
    const body = { noa_no: $('modalNoaNumber').value.trim(), details };
    if (IP.docs.isDirect(pr)) {
      details.rfq_no = null;
      body.supplier = { name: $('modalNoaSupplier').value.trim() };
      body.items = unitPrices();
    }
    IP.busy(submit, async () => {
      await IP.act(pr, 'noa', body);
      modal.classList.remove('active');
      IP.toast(`${pr.prNo}: Notice of Award endorsed to the RVP for wet-ink signature.`);
      draw();
    });
  });

  IP.departmentFilter(document.querySelector('.header-action-group') || document.querySelector('.page-header-row'), draw);
  draw();
  const wanted = find(IP.queryId());
  if (wanted && (IP.can(wanted, 'generate_noa') || (wanted.award && wanted.award.noa))) openCase(wanted);
});
