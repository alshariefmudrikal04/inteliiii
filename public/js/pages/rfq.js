/** Request for Quotation: prepared by the End-User, printed by GSU (3 copies). */
IP.page('step7', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const role = window.workflowStore.getCurrentRole().id;
  const form = $('rfqOfficialForm');
  const selector = $('rfqPrSelector');
  const buttons = [...document.querySelectorAll('button[type="submit"]')].filter((b) => b.form === form);
  const params = new URLSearchParams(window.location.search);
  const FIELDS = { rfq_no: 'rfqNumberInput', rfq_date: 'rfqDateInput', delivery_period: 'rfqDeliveryPeriod', canvasser: 'rfqCanvasserInput' };
  const defaults = Object.fromEntries(Object.entries(FIELDS).map(([key, id]) => [key, $(id).value]));
  let current = null;

  const cases = IP.data.purchaseRequests.filter((r) => r.status === 'APPROVED_FOR_RFQ' || r.rfq);

  // Carried attachments and optional extra files.
  const files = document.createElement('div');
  files.className = 'rfq-action-toolbar';
  files.innerHTML = `
    <label class="form-label" style="margin-top:14px;">Attachments carried from the Purchase Request</label>
    <div data-carried style="display:grid;grid-template-columns:1fr;gap:6px;"></div>
    <div class="form-group" style="margin-top:12px;">
      <label class="form-label" for="rfqExtraFiles">Additional files (optional, up to 5)</label>
      <input type="file" id="rfqExtraFiles" class="form-input" multiple accept=".pdf,.xlsx,.docx,.jpg,.jpeg,.png">
      <div data-extras style="display:flex;flex-direction:column;gap:6px;margin-top:6px;"></div>
    </div>`;
  const sideCard = $('rfqCanvasserInput').closest('.rfq-section-card');
  sideCard.insertBefore(files, buttons.find((b) => sideCard.contains(b)));

  function philgeps(total) {
    const badge = $('philgepsBadge');
    const mandatory = total > 50000;
    badge.className = `badge ${mandatory ? 'badge-danger' : 'badge-success'}`;
    badge.textContent = mandatory ? 'PhilGEPS Posting Mandatory (ABC > ₱50k)' : 'PhilGEPS Posting Optional (ABC ≤ ₱50k)';
  }

  function show(pr) {
    current = pr;
    const rfq = pr && pr.rfq;
    const canEndorse = IP.can(pr, 'endorse_rfq');
    const year = IP.today().slice(0, 4);
    Object.entries(FIELDS).forEach(([key, id]) => {
      const fallback = key === 'rfq_date' ? IP.today() : (key === 'rfq_no' ? `PRO IX GSU ${year}-` : defaults[key]);
      $(id).value = rfq ? rfq.details[key] || '' : fallback;
      $(id).readOnly = !canEndorse;
    });
    $('rfqSubmissionDeadline').readOnly = true;
    $('rfqSubmissionDeadline').value = rfq && rfq.canvassDeadline ? IP.date(rfq.canvassDeadline, true) : '3 Calendar Days from GSU approval';
    $('rfqPrRefInput').value = pr ? pr.prNo || '' : '';
    $('rfqModeInput').value = pr ? pr.mode : '';
    $('rfqStatusBadge').innerHTML = pr ? IP.statusBadge(pr) : '';
    $('annexADeliveryDisplay').textContent = $('rfqDeliveryPeriod').value;

    const banner = $('orvpApprovedPrBanner');
    const approval = pr && [...pr.approvals].reverse().find((a) => a.decision === 'APPROVED');
    banner.style.display = approval ? 'block' : 'none';
    $('orvpApprovedPrDetails').innerHTML = approval
      ? `<strong>${esc(pr.prNo)}</strong> approved by ${esc(approval.actor)} (${esc(approval.actorRole)}) on ${esc(IP.date(approval.at, true))}.` : '';

    const lines = pr ? pr.lines : [];
    $('rfqItemsTbody').innerHTML = lines.length ? lines.map((l, i) => `
      <tr style="background:#FAFDFB;">
        <td style="text-align:center;font-weight:700;color:var(--color-deep-green);">${i + 1}</td>
        <td style="text-align:center;font-weight:600;">${esc(Number(l.quantity))}</td>
        <td>${esc(l.unit || '')}</td>
        <td style="font-weight:600;color:var(--color-deep-green);">${esc(l.description)}</td>
        <td style="text-align:right;">${money(l.unitCost)}</td>
        <td class="amount-cell text-deep" style="text-align:right;">${money(l.amount)}</td>
      </tr>`).join('') : IP.emptyRow(6, 'No approved Purchase Request is waiting for an RFQ.');
    $('annexAItemsPreview').innerHTML = lines.map((l, i) => `
      <tr>
        <td style="text-align:center;font-weight:700;">${i + 1}</td>
        <td>${esc(Number(l.quantity))} ${esc(l.unit || '')}</td>
        <td>${money(l.unitCost)}<br><strong>${money(l.amount)}</strong></td>
        <td>${esc(l.description)}</td>
        <td><span class="badge badge-neutral">Comply / Not Comply</span></td>
        <td style="color:var(--color-text-muted);font-style:italic;">[Supplier Offer]</td>
      </tr>`).join('');
    $('rfqTotalAbcDisplay').textContent = money(pr ? pr.total : 0);
    philgeps(pr ? Number(pr.total) : 0);

    const carried = files.querySelector('[data-carried]');
    IP.attachmentGrid(carried, pr);
    $('rfqExtraFiles').value = '';
    $('rfqExtraFiles').style.display = canEndorse ? '' : 'none';
    const extras = files.querySelector('[data-extras]');
    extras.innerHTML = rfq ? rfq.extraFiles.map((f, i) => `<button type="button" class="btn btn-sm btn-secondary" data-extra="${i}">View ${esc(f.name)}</button>`).join('') : '';
    extras.onclick = (e) => { const b = e.target.closest('[data-extra]'); if (b) IP.preview(rfq.extraFiles[b.dataset.extra]); };

    buttons.forEach((b) => {
      b.style.display = role === 'END_USER' ? '' : 'none';
      b.disabled = !canEndorse;
      b.title = canEndorse ? '' : 'Only an approved PR without an RFQ can be endorsed.';
    });
  }

  // Prints the whole RFQ, with both annexes, three times.
  function printCopies(count) {
    form.querySelectorAll('input').forEach((i) => { if (i.type !== 'file') i.setAttribute('value', i.value); });
    const host = document.createElement('div');
    host.id = 'rfqPrintCopies';
    for (let n = 1; n <= count; n++) {
      const copy = form.cloneNode(true);
      copy.querySelectorAll('#annexAPanel, #annexBPanel').forEach((el) => { el.style.display = 'block'; });
      copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
      copy.removeAttribute('id');
      const label = document.createElement('div');
      label.style.cssText = 'text-align:right;font-weight:700;';
      label.textContent = `${$('rfqPrRefInput').value} • Copy ${n} of ${count}`;
      copy.prepend(label);
      if (n > 1) copy.style.breakBefore = 'page';
      host.appendChild(copy);
    }
    const style = document.createElement('style');
    style.textContent = `@media screen { #rfqPrintCopies { display: none; } }
      @media print {
        .page-container > :not(#rfqPrintCopies), .annex-tab-row { display: none !important; }
        #rfqPrintCopies .rfq-ui-grid { display: block !important; }
        #rfqPrintCopies * { min-width: 0 !important; max-height: none !important; }
        #rfqPrintCopies .table-responsive { overflow: visible !important; }
        #rfqPrintCopies table { width: 100% !important; font-size: 0.68rem; }
        #rfqPrintCopies th, #rfqPrintCopies td { padding: 4px 6px !important; white-space: normal !important; }
      }`;
    host.appendChild(style);
    document.querySelector('.page-container').appendChild(host);
    window.addEventListener('afterprint', () => host.remove(), { once: true });
    window.print();
  }

  if (role === 'GSU') {
    const copies = document.createElement('button');
    copies.type = 'button';
    copies.className = 'btn btn-primary';
    copies.textContent = 'Print 3 Copies';
    copies.addEventListener('click', () => current && printCopies(3));
    document.querySelector('.header-action-group').appendChild(copies);
  }

  function fill(preferred) {
    selector.innerHTML = cases.length
      ? cases.map((r) => `<option value="${r.id}">${esc(IP.ref(r))}: ${esc(IP.title(r).slice(0, 40))} (${esc(r.statusLabel)})</option>`).join('')
      : '<option value="">-- No approved Purchase Requests --</option>';
    const pick = cases.find((r) => r.id === preferred) || cases.find((r) => r.status === 'APPROVED_FOR_RFQ') || cases[0] || null;
    if (pick) selector.value = String(pick.id);
    show(pick);
  }

  selector.addEventListener('change', () => show(cases.find((r) => String(r.id) === selector.value) || null));
  $('rfqDeliveryPeriod').addEventListener('input', () => { $('annexADeliveryDisplay').textContent = $('rfqDeliveryPeriod').value; });
  document.querySelectorAll('.annex-tab-btn').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.annex-tab-btn').forEach((t) => t.classList.toggle('active', t === tab));
    $('annexAPanel').style.display = tab.dataset.annexTab === 'annexA' ? 'block' : 'none';
    $('annexBPanel').style.display = tab.dataset.annexTab === 'annexB' ? 'block' : 'none';
  }));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = current;
    if (!IP.can(pr, 'endorse_rfq')) return;
    const extra = [...$('rfqExtraFiles').files];
    if (extra.length > 5) return IP.toast('Attach at most 5 additional files.', true);
    const body = new FormData();
    Object.entries(FIELDS).forEach(([key, id]) => { if ($(id).value.trim()) body.append(`details[${key}]`, $(id).value.trim()); });
    extra.forEach((file) => body.append('extra_files[]', file));
    IP.busy(buttons, async () => {
      const result = await IP.act(pr, 'rfq', body);
      cases.splice(cases.findIndex((r) => r.id === result.id), 1, result);
      IP.toast(`RFQ for ${result.prNo} endorsed to GSU for approval.`);
      return result.id;
    }).then((id) => { if (id) fill(id); });
  });

  fill(IP.queryId());
  if (params.get('copies') === '3' && current && current.rfq) printCopies(3);
});
