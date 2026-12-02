/** BAC Head Secretariat: prepare and print the Purchase Order, and log the FMS Head sign-off. */
IP.page('bac-po', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const modal = $('preparePoModal');
  const form = $('poForm');
  const submit = $('btnSubmitPoForm');
  const map = IP.fields({
    date: 'modalPoDate', address: 'modalPoAddress', tin: 'modalPoTin', tel_no: 'modalPoTelNo',
    place_of_delivery: 'modalPoPlaceOfDelivery', delivery_term: 'modalPoDeliveryTerm', date_of_delivery: 'modalPoDateOfDelivery',
    payment_term: 'modalPoPaymentTerm', conforme_name: 'modalPoConformeName', conforme_date: 'modalPoConformeDate',
    signatory: 'modalPoSignatory', fund_cluster: 'modalPoFundCluster', funds_available: 'modalPoFundsAvailable',
    ors_no: 'modalPoOrsNo', ors_date: 'modalPoOrsDate', ors_amount: 'modalPoOrsAmount',
    endorse_to: 'modalPoEndorseTo', endorse_remarks: 'modalPoEndorseRemarks'
  });
  const defaults = {
    place_of_delivery: $('modalPoPlaceOfDelivery').value,
    endorse_to: $('modalPoEndorseTo').value,
    endorse_remarks: $('modalPoEndorseRemarks').value
  };
  let open = null;
  let editing = false;

  // The items and amounts come from the awarded quotation and cannot be edited.
  IP.hideField('modalPoSheetRef');
  $('btnAddPoItem').style.display = 'none';
  $('poContractAlignmentNote').textContent = 'Items and prices come from the signed Notice of Award.';
  ['modalPoSupplier', 'modalPoMode', 'modalPoAmountWords'].forEach((id) => { $(id).readOnly = true; });

  function draft() {
    if (!editing) return IP.docs.saved(open, 'po');
    const noa = open.award.noa;
    return { poNo: $('modalPoNumber').value.trim(), amount: noa.amount, amountWords: noa.amountWords, items: noa.items, supplier: noa.supplier, details: map.read() };
  }

  const refresh = () => { if (open) IP.docs.fill($('poDocumentPreview'), open, 'po', draft()); };

  function openCase(pr) {
    open = pr;
    editing = IP.can(pr, 'generate_po');
    const { noa, po } = pr.award;
    const doc = po || noa;
    map.fill(po ? po.details : {
      date: IP.longDate(), address: noa.details.address, tin: noa.supplier.tin, tel_no: noa.supplier.contact,
      signatory: noa.details.signatory, ...defaults
    });
    $('modalPoRecordId').value = pr.id;
    $('modalPoNumber').value = po ? po.poNo : `PRO IX ${IP.today().slice(0, 7)}-`;
    $('modalPoSupplier').value = noa.supplier.name;
    $('modalPoMode').value = pr.mode;
    $('modalPoAmountWords').value = doc.amountWords;
    $('poItemsTbody').innerHTML = doc.items.map((item, i) => `
      <tr><td>${i + 1}</td><td>${esc(item.unit || '')}</td><td>${esc(item.description || '')}</td>
        <td style="text-align:right;">${esc(Number(item.quantity))}</td><td style="text-align:right;">${money(item.unitPrice)}</td>
        <td style="text-align:right;">${money(item.total)}</td><td></td></tr>`).join('');
    [...form.querySelectorAll('input, textarea, select')].forEach((i) => { i.disabled = !editing; });
    $('modalPoEndorseConfirm').checked = !editing;
    submit.style.display = editing ? '' : 'none';
    $('poConfirmWrap').style.display = editing ? '' : 'none';
    $('poReprintBanner').style.display = editing ? 'none' : 'block';
    $('poPrintStatusBadge').textContent = editing ? 'Not Yet Printed' : 'Printed & Endorsed';
    $('poPrintStatusBadge').className = `badge ${editing ? 'badge-warning' : 'badge-success'}`;
    refresh();
    modal.classList.add('active');
  }

  window.printPoDoc = () => {
    if (!open) return;
    IP.docs.print(IP.docs.card(open, 'po', draft()));
    $('poPrintStatusBadge').textContent = 'Printed';
    $('poPrintStatusBadge').className = 'badge badge-success';
  };

  function draw() {
    const all = IP.visibleRequests().filter((r) => r.award && r.award.noa);
    const queue = all.filter((r) => r.status === 'NOA_CONFIRMED' || r.status === 'PO_PENDING_FMS_LOG');
    const prepared = all.filter((r) => r.award.po);

    $('poQueueBody').innerHTML = queue.length ? queue.map((r) => `
      <tr><td><span class="code-pill">${esc(r.award.noa.noaNo)}</span><div class="item-category">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.statusLabel)}</div></td>
        <td>${esc(r.award.noa.supplier.name)}</td>
        <td class="amount-cell text-deep">${money(r.award.noa.amount)}</td>
        <td style="text-align:right;white-space:nowrap;">${IP.can(r, 'generate_po')
          ? `<button type="button" class="btn btn-sm btn-primary" data-prepare="${r.id}">Prepare PO →</button>`
          : `<button type="button" class="btn btn-sm btn-secondary" data-prepare="${r.id}">View PO</button> <button type="button" class="btn btn-sm btn-primary" data-fms="${r.id}">Log FMS Head Sign-off</button>`}</td></tr>`).join('')
      : IP.emptyRow(5, 'No Purchase Order needs your action.');

    $('poPrintedLogPanel').style.display = prepared.length ? 'block' : 'none';
    $('poPrintedLogBody').innerHTML = prepared.map((r) => {
      const po = r.award.po;
      return `
      <tr><td><span class="code-pill">${esc(po.poNo)}</span><div class="item-category">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.award.noa.supplier.name)} • ${money(po.amount)}</div></td>
        <td>${esc(po.details.endorse_to || '—')}</td>
        <td>${IP.statusBadge(r)}<div class="item-category">${po.fundsVerifiedAt ? `Funds verified ${esc(IP.date(po.fundsVerifiedAt))}` : 'Funds not yet verified'}${po.fmsLoggedAt ? ` • FMS Head logged ${esc(IP.date(po.fmsLoggedAt))}` : ''}</div></td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm btn-secondary" data-prepare="${r.id}">Reprint PO</button></td></tr>`;
    }).join('');

    const ready = all.filter((r) => r.status === 'PO_ISSUED');
    $('bacSignedPoAlertBanner').style.display = ready.length ? 'flex' : 'none';
    $('bacSignedPoAlertText').textContent = `${ready.length} issued PO(s) are ready for the Notice to Proceed.`;
  }

  const find = (id) => IP.data.purchaseRequests.find((r) => String(r.id) === String(id));
  document.querySelector('.page-container').addEventListener('click', (e) => {
    const prepare = e.target.closest('[data-prepare]');
    if (prepare) openCase(find(prepare.dataset.prepare));
    const fms = e.target.closest('[data-fms]');
    if (!fms) return;
    const pr = find(fms.dataset.fms);
    if (!window.confirm(`Record that the FMS Head has physically signed ${pr.award.po.poNo}?`)) return;
    IP.busy(fms, async () => {
      await IP.act(pr, 'po/log-fms');
      IP.toast(`${pr.prNo}: FMS Head sign-off logged. Sent to the RVP.`);
      draw();
    });
  });
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = open;
    if (!editing) return;
    IP.busy(submit, async () => {
      await IP.act(pr, 'po', { po_no: $('modalPoNumber').value.trim(), details: map.read() });
      modal.classList.remove('active');
      IP.toast(`${pr.prNo}: Purchase Order endorsed for signature. The Budget Officer verifies funds next.`);
      draw();
    });
  });

  IP.departmentFilter(document.querySelector('.header-action-group') || document.querySelector('.page-header-row'), draw);
  draw();
  const wanted = find(IP.queryId());
  if (wanted && wanted.award && wanted.award.noa && (IP.can(wanted, 'generate_po') || wanted.award.po)) openCase(wanted);
});
