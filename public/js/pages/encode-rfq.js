/** GSU: encode the 1-3 quotations returned by suppliers, or log none (3-day check). */
IP.page('encode-rfq', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const modal = $('encodeRfqModal');
  const complete = $('btnCompleteEncoding');
  const none = $('btnReportNonCompliance');
  const add = $('btnAddEncodedRfq');
  const fileInput = $('supRfqImageInput');
  const SUPPLIER_FIELDS = { supAddress: 'address', supEmail: 'email', supTin: 'tin', supPhilgepsNo: 'philgeps_no', supPermitNo: 'business_permit' };
  const CHECKS = { chkSupPermit: "Mayor's / Business Permit", chkSupPhilgeps: 'PhilGEPS Registration', chkSupPhilHealth: 'Proof of PhilHealth Contribution', chkSupReceivingCopy: 'Signed Receiving Copy of RFQ' };
  const staged = new Map(); // PR id -> quotations not yet sent
  let suppliers = [];
  let openId = IP.queryId();
  let editing = null;
  let pickedFile = null;

  fileInput.accept = '.pdf,.jpg,.jpeg,.png';
  fileInput.parentElement.querySelector('div[style*="0.72rem"]').textContent = 'Upload a photo or scanned copy of RFQ pages 3-4 as filled out by the supplier (JPG, PNG, or PDF, up to 10 MB).';

  const cases = () => IP.visibleRequests().filter((r) => r.status === 'CANVASSING' || r.status === 'THREE_DAY_CHECK');
  const current = () => cases().find((r) => r.id === openId) || null;
  const list = (pr) => {
    if (!staged.has(pr.id)) staged.set(pr.id, []);
    return staged.get(pr.id);
  };
  const centavos = (v) => Math.round((parseFloat(v) || 0) * 100);
  const lineTotal = (qty, price) => Math.round(centavos(qty) * centavos(price) / 100) / 100;
  const stagedTotal = (pr, q) => pr.lines.reduce((sum, l, i) => sum + centavos(lineTotal(l.quantity, q.prices[i])), 0) / 100;

  function drawQueue() {
    const rows = cases();
    if (!rows.some((r) => r.id === openId)) openId = rows.length ? rows[0].id : null;
    $('encodeRfqCountBadge').textContent = `${rows.length} Active`;
    $('encodeRfqQueueBody').innerHTML = rows.length ? rows.map((r) => `
      <tr>
        <td><span class="code-pill">${esc(r.rfq.details.rfq_no || 'RFQ')}</span><div style="font-size:0.72rem;color:var(--color-text-muted);">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
        <td>${esc(r.rfq.details.canvasser || '—')}<div style="font-size:0.74rem;color:${r.rfq.deadlinePassed ? 'var(--color-danger)' : 'var(--color-text-muted)'};">${esc(IP.date(r.rfq.canvassDeadline, true))}${r.rfq.deadlinePassed ? ' (passed)' : ''}</div></td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td>${r.status === 'THREE_DAY_CHECK' ? `${r.rfq.quotationCount} encoded` : `${list(r).length} not yet sent`}</td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm ${r.id === openId ? 'btn-primary' : 'btn-secondary'}" data-open="${r.id}">${r.id === openId ? 'Open' : 'Select →'}</button></td>
      </tr>`).join('') : IP.emptyRow(6, 'No RFQs are being canvassed.');
  }

  function drawCase() {
    const pr = current();
    const checking = pr && pr.status === 'THREE_DAY_CHECK';
    const quotes = !pr ? [] : (checking ? pr.rfq.quotations || [] : list(pr));
    $('supplierCountBadge').textContent = `${quotes.length} / 3 Suppliers`;
    add.disabled = !pr || checking || quotes.length >= 3;
    complete.disabled = !pr || !quotes.length;
    none.disabled = !pr || quotes.length > 0;
    $('btnCompleteEncodingLabel').textContent = checking ? 'Conduct Bid Opening & Proceed to AOQ' : 'Complete Encoding (3-Day Check)';
    $('deadlinePill').textContent = pr ? `3-Day deadline: ${IP.date(pr.rfq.canvassDeadline, true)}${pr.rfq.deadlinePassed ? ' (passed)' : ''}` : '3-Day Supplier Compliance Window';
    $('flowStep2Text').textContent = pr && pr.rfq.details.canvasser ? `Canvasser: ${pr.rfq.details.canvasser}.` : 'Printed copies go to the Canvasser.';
    $('methodRuleBox').innerHTML = !pr ? 'Select an RFQ case.' : checking
      ? '<strong>3-Day Check:</strong> quotations are recorded. Conduct the bid opening to continue to the Abstract of Quotation.'
      : '<strong>3-Day Check:</strong> add the 1 to 3 filled-out RFQs that suppliers returned, then press Complete Encoding <em>once</em>. Entries cannot be changed afterwards and are lost if you leave this page first. If none came back, use Failed Bidding.';
    $('methodRuleBadge').innerHTML = pr ? IP.statusBadge(pr) : '';

    $('encodedRfqsTableBody').innerHTML = quotes.length ? quotes.map((q, i) => {
      const name = checking ? q.supplier : q.name;
      const info = checking
        ? { tin: q.supplierTin, contact: q.supplierContact, address: q.supplierAddress, permit: q.supplierPermit, philgeps: q.supplierPhilgeps }
        : { tin: q.supplier.tin, contact: q.supplier.contact, address: q.supplier.address, permit: q.supplier.business_permit, philgeps: q.supplier.philgeps_no };
      return `
        <tr>
          <td><strong>${esc(name)}</strong><div style="font-size:0.74rem;color:var(--color-text-muted);">${esc(info.tin || '—')}</div></td>
          <td>${esc(info.contact || '—')}<div style="font-size:0.74rem;color:var(--color-text-muted);">${esc(info.address || '')}</div></td>
          <td>${esc(info.permit || '—')}<div style="font-size:0.74rem;color:var(--color-text-muted);">${esc(info.philgeps || '')}</div></td>
          <td>${esc(q.details.date_endorsed || '—')}</td>
          <td><span class="badge ${q.compliant ? 'badge-success' : 'badge-danger'}">${q.compliant ? 'Comply' : 'Not Comply'}</span></td>
          <td class="amount-cell text-deep">${money(checking ? q.price : stagedTotal(pr, q))}</td>
          <td><button type="button" class="btn btn-sm btn-secondary" data-scan="${i}">View Scan</button></td>
          <td style="text-align:right;white-space:nowrap;">${checking ? '<span class="badge badge-neutral">Recorded</span>' : `<button type="button" class="btn btn-sm btn-secondary" data-edit="${i}">Edit</button> <button type="button" class="btn btn-sm btn-danger" data-remove="${i}">✕</button>`}</td>
        </tr>`;
    }).join('') : IP.emptyRow(8, checking ? 'No quotations came back. Declare Failed Bidding.' : 'No filled-out RFQs added yet.');
  }

  const draw = () => { drawQueue(); drawCase(); };

  function recalculate() {
    const pr = current();
    let sum = 0;
    [...$('encodeModalItemsBody').querySelectorAll('tr')].forEach((row, i) => {
      const total = lineTotal(pr.lines[i].quantity, row.querySelector('[data-price]').value);
      sum += centavos(total);
      row.querySelector('[data-total]').textContent = money(total);
    });
    $('encodeGrandTotalDisplay').textContent = money(sum / 100);
    const over = sum > centavos(pr.total);
    $('encodeAbcCheckText').textContent = over ? 'Exceeds the Approved Budget for the Contract (ABC)' : 'Within Approved Budget for the Contract (ABC)';
    $('encodeAbcCheckText').style.color = over ? 'var(--color-danger)' : '';
  }

  function showPicked() {
    const wrap = $('supRfqImagePreviewWrap');
    wrap.style.display = pickedFile ? 'block' : 'none';
    $('supRfqImageBadge').textContent = pickedFile ? 'Attached' : 'Required';
    $('supRfqImageBadge').className = pickedFile ? 'badge badge-success' : 'badge badge-warning';
    if (!pickedFile) return;
    const isImage = pickedFile.type.startsWith('image/');
    $('supRfqImageFilename').textContent = pickedFile.name;
    $('supRfqImagePreview').style.display = isImage ? 'inline-block' : 'none';
    $('supRfqPdfNotice').style.display = isImage ? 'none' : 'block';
    if (isImage) $('supRfqImagePreview').src = URL.createObjectURL(pickedFile);
  }

  function openModal(index) {
    const pr = current();
    editing = index;
    const q = index === null ? null : list(pr)[index];
    $('encodeRfqForm').reset();
    $('supCompanyName').value = q ? q.name : '';
    Object.entries(SUPPLIER_FIELDS).forEach(([id, key]) => { $(id).value = q ? q.supplier[key] || '' : ''; });
    $('supContactPerson').value = q ? q.details.contact_person || '' : '';
    $('supContactNo').value = q ? q.supplier.contact || '' : '';
    $('supDateEndorsed').value = q ? q.details.date_endorsed : IP.today();
    $('supDeliveryCompliance').value = q ? q.details.delivery_compliance : 'Comply';
    Object.entries(CHECKS).forEach(([id, label]) => { $(id).checked = q ? q.details.documents.includes(label) : true; });
    $('modalAbcLimitBadge').textContent = `ABC Limit: ${money(pr.total)}`;
    $('encodeModalItemsBody').innerHTML = pr.lines.map((l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(Number(l.quantity))} ${esc(l.unit || '')}</td>
        <td>${esc(l.description)}</td>
        <td style="text-align:right;">${money(l.unitCost)}<br><strong>${money(l.amount)}</strong></td>
        <td><select class="form-input" data-comply><option>Comply</option><option>Not Comply</option></select></td>
        <td><input type="number" class="form-input" data-price min="0" step="0.01" required value="${q ? esc(q.prices[i]) : ''}"></td>
        <td style="text-align:right;" data-total>₱0.00</td>
      </tr>`).join('');
    if (q) [...$('encodeModalItemsBody').querySelectorAll('[data-comply]')].forEach((s, i) => { s.value = q.details.item_compliance[i]; });
    pickedFile = q ? q.scan : null;
    showPicked();
    recalculate();
    modal.classList.add('active');
  }

  $('encodeRfqQueueBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) { openId = Number(b.dataset.open); draw(); }
  });
  $('encodedRfqsTableBody').addEventListener('click', (e) => {
    const pr = current();
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.scan !== undefined) {
      if (pr.status === 'THREE_DAY_CHECK') {
        const q = pr.rfq.quotations[button.dataset.scan];
        IP.preview({ name: q.scanName, mime: q.scanMime, url: q.scanUrl });
      } else {
        const file = list(pr)[button.dataset.scan].scan;
        IP.preview({ name: file.name, mime: file.type, url: URL.createObjectURL(file) });
      }
    } else if (button.dataset.edit !== undefined) openModal(Number(button.dataset.edit));
    else if (button.dataset.remove !== undefined) { list(pr).splice(Number(button.dataset.remove), 1); draw(); }
  });
  add.addEventListener('click', () => current() && openModal(null));
  $('encodeModalItemsBody').addEventListener('input', recalculate);
  fileInput.addEventListener('change', () => { pickedFile = fileInput.files[0] || null; showPicked(); });
  $('btnRemoveSupRfqImage').addEventListener('click', () => { pickedFile = null; fileInput.value = ''; showPicked(); });
  $('quickFillSupplierSelect').addEventListener('change', (e) => {
    const s = suppliers.find((x) => String(x.id) === e.target.value);
    if (!s) return;
    $('supCompanyName').value = s.name;
    Object.entries(SUPPLIER_FIELDS).forEach(([id, key]) => { $(id).value = s[key] || ''; });
    $('supContactNo').value = s.contact || '';
  });

  $('encodeRfqForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = current();
    const rows = [...$('encodeModalItemsBody').querySelectorAll('tr')];
    const name = $('supCompanyName').value.trim();
    if (!pickedFile) return IP.toast("Attach the scan of the supplier's filled-out RFQ.", true);
    if (list(pr).some((q, i) => i !== editing && q.name.toLowerCase() === name.toLowerCase())) return IP.toast('That supplier is already on this RFQ.', true);
    const prices = rows.map((r) => r.querySelector('[data-price]').value);
    if (prices.reduce((s, p) => s + centavos(p), 0) <= 0) return IP.toast('The quoted total must be greater than zero.', true);
    const supplier = Object.fromEntries(Object.entries(SUPPLIER_FIELDS).map(([id, key]) => [key, $(id).value.trim()]));
    supplier.contact = $('supContactNo').value.trim();
    const items = rows.map((r) => r.querySelector('[data-comply]').value);
    const delivery = $('supDeliveryCompliance').value;
    const quote = {
      name, supplier, prices, scan: pickedFile,
      compliant: delivery === 'Comply' && items.every((v) => v === 'Comply') && $('chkSupPermit').checked && $('chkSupPhilgeps').checked,
      details: {
        contact_person: $('supContactPerson').value.trim(),
        date_endorsed: $('supDateEndorsed').value,
        delivery_compliance: delivery,
        item_compliance: items,
        documents: Object.entries(CHECKS).filter(([id]) => $(id).checked).map(([, label]) => label)
      }
    };
    if (editing === null) list(pr).push(quote); else list(pr)[editing] = quote;
    modal.classList.remove('active');
    draw();
  });

  function form(pr, quotes) {
    const body = new FormData();
    body.append('no_quotations', quotes.length ? '0' : '1');
    quotes.forEach((q, i) => {
      const key = `quotations[${i}]`;
      body.append(`${key}[supplier_name]`, q.name);
      body.append(`${key}[compliant]`, q.compliant ? '1' : '0');
      body.append(`${key}[scan]`, q.scan);
      pr.lines.forEach((l, n) => {
        body.append(`${key}[items][${n}][pr_line_id]`, l.id);
        body.append(`${key}[items][${n}][unit_price]`, q.prices[n]);
      });
      Object.entries(q.supplier).forEach(([field, value]) => { if (value) body.append(`${key}[supplier][${field}]`, value); });
      Object.entries(q.details).forEach(([field, value]) => {
        if (Array.isArray(value)) value.forEach((v, n) => body.append(`${key}[details][${field}][${n}]`, v));
        else if (value) body.append(`${key}[details][${field}]`, value);
      });
    });
    return body;
  }

  complete.addEventListener('click', () => {
    const pr = current();
    if (!pr) return;
    IP.busy([complete, none], async () => {
      if (pr.status === 'THREE_DAY_CHECK') {
        await IP.act(pr, 'rfq/open-bids');
        window.location.href = `bid-opening.html?id=${pr.id}`;
        return;
      }
      const quotes = list(pr);
      if (!window.confirm(`Record ${quotes.length} quotation(s) for ${pr.prNo}? They cannot be changed afterwards.`)) return;
      await IP.act(pr, 'rfq/quotations', form(pr, quotes));
      staged.delete(pr.id);
      IP.toast('Quotations recorded. Next: conduct the bid opening.');
      draw();
    }).then(drawCase);
  });

  none.addEventListener('click', () => {
    const pr = current();
    if (!pr) return;
    const early = pr.rfq.deadlinePassed ? '' : '\n\nThe 3-day deadline has NOT passed yet.';
    if (!window.confirm(`No supplier quotation was received for ${pr.prNo}. Declare Failed Bidding and send a No-Price AOQ to the BAC Secretariat? This ends the case.${early}`)) return;
    IP.busy([complete, none], async () => {
      const checked = pr.status === 'CANVASSING' ? await IP.act(pr, 'rfq/quotations', form(pr, [])) : pr;
      await IP.act(checked, 'rfq/declare-failed');
      IP.toast(`${pr.prNo}: Failed Bidding declared.`);
      window.location.href = `bid-opening.html?id=${pr.id}`;
    }).then(draw);
  });

  window.addEventListener('beforeunload', (e) => {
    if ([...staged.values()].some((q) => q.length)) e.preventDefault();
  });

  IP.departmentFilter($('encodeRfqQueueBody').closest('.content-panel').querySelector('.panel-header'), draw);
  draw();
  IP.busy(null, async () => {
    suppliers = (await IP.api('GET', 'api/suppliers')).data;
    $('quickFillSupplierSelect').innerHTML = '<option value="">-- Select Registered Supplier to Auto-Fill --</option>' +
      suppliers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  });
});
