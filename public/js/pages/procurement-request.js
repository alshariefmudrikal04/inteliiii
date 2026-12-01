/** Create, revise and submit a Purchase Request (End-User). */
IP.page('procurement-request', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const MAX_LINES = 4;
  const DOCS = {
    appAmendment: 'PPMP', abcCertified: 'ABC', matrixOfCanvass: 'MATRIX_OF_CANVASS',
    torTechnicalSpecs: 'TOR_TS', cafNoAmount: 'CAF', marketScoping: 'MARKET_SCOPING'
  };
  const selector = $('procurementSelector');
  const tbody = $('prItemsTbody');
  const appSelector = $('prAppProjectSelector');
  const submitButtons = [$('endorsePrBtn'), $('endorsePrBottomBtn')];
  const query = new URLSearchParams(window.location.search);
  let appLines = [];
  let current = null; // the saved PR being edited, or null for a new one
  let dirty = false;
  let saving = null;

  const editable = () => !current || current.status === 'DRAFT' || current.status === 'RETURNED';
  const line = (id) => appLines.find((l) => String(l.id) === String(id));
  const rows = () => [...tbody.querySelectorAll('tr')];
  const chosenIds = () => rows().map((r) => r.querySelector('.item-app').value).filter(Boolean);
  const lockedMode = () => { const first = line(chosenIds()[0]); return first ? first.mode : ''; };
  const centavos = (v) => Math.round((parseFloat(v) || 0) * 100);
  const rowTotal = (r) => Math.round(centavos(r.querySelector('.item-qty').value) * centavos(r.querySelector('.item-unitcost').value) / 100) / 100;

  /* ---------- fixed fields ---------- */
  $('prDepartment').readOnly = true;
  $('prNumberInput').readOnly = true;
  $('prNumberInput').required = false;
  $('prNumberInput').placeholder = 'Assigned on first submission';
  $('prModeOfProcurement').readOnly = true;
  $('prModeOfProcurement').placeholder = 'Locked from the selected APP line';
  $('prDateInput').readOnly = true;
  document.querySelectorAll('.doc-file-input').forEach((i) => { i.accept = '.pdf,.xlsx,.docx,.jpg,.jpeg,.png'; });

  /* ---------- item rows ---------- */
  function optionLabel(l) {
    return `${l.description || l.projectTitle} — remaining ${money(l.remaining)}`;
  }

  function fillRowOptions() {
    const mode = lockedMode();
    const taken = chosenIds();
    rows().forEach((row) => {
      const select = row.querySelector('.item-app');
      const value = select.value;
      // A row may switch mode only while it is the only chosen line.
      const lock = taken.some((id) => id !== value) ? mode : '';
      const options = appLines.filter((l) => String(l.id) === value
        || (!taken.includes(String(l.id)) && Number(l.remaining) > 0 && (!lock || l.mode === lock)));
      select.innerHTML = '<option value="">-- Select an APP line item --</option>' +
        options.map((l) => `<option value="${l.id}">${esc(optionLabel(l))}</option>`).join('');
      select.value = value;
    });
  }

  function addRow(saved) {
    if (rows().length >= MAX_LINES) return null;
    const row = document.createElement('tr');
    row.innerHTML = `
      <td style="text-align: center; font-weight: 700; color: var(--color-deep-green);"></td>
      <td><input type="text" class="form-input item-unit" value="${esc(saved ? saved.unit || '' : 'Lot')}" placeholder="Unit" maxlength="40" required></td>
      <td><select class="form-input item-app" required></select></td>
      <td><input type="number" class="form-input item-qty" value="${saved ? Number(saved.quantity) : 1}" placeholder="1" min="0.01" step="0.01" required></td>
      <td><input type="number" class="form-input item-unitcost" value="${saved ? saved.unitCost : ''}" placeholder="0.00" step="0.01" min="0" required></td>
      <td class="amount-cell text-deep item-row-total" style="text-align: right;">₱0.00</td>
      <td style="text-align: center;"><button type="button" class="btn-remove-row" style="color: var(--color-danger); font-weight: 700;" title="Remove">✕</button></td>`;
    tbody.appendChild(row);
    if (saved) {
      const select = row.querySelector('.item-app');
      select.innerHTML = `<option value="${saved.appLineId}">…</option>`;
      select.value = String(saved.appLineId);
    }
    return row;
  }

  function chooseLine(row, id) {
    const l = line(id);
    row.querySelector('.item-app').value = l ? String(l.id) : '';
    if (l) row.querySelector('.item-unitcost').value = (Number(l.remaining) / (Number(row.querySelector('.item-qty').value) || 1)).toFixed(2);
    fillRowOptions();
    recalculate();
  }

  function summary(l) {
    const box = $('prSelectedAppSummary');
    if (!l) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const cell = (label, value) => `<div><div style="font-size:0.68rem;text-transform:uppercase;color:var(--color-text-muted);font-weight:700;">${label}</div><div style="font-weight:700;color:var(--color-deep-green);">${value}</div></div>`;
    box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
      ${cell('Project', esc(l.projectTitle || '—'))}${cell('Mode', esc(l.mode))}${cell('Total Budget', money(l.ceiling))}
      ${cell('Used', money(Number(l.ceiling) - Number(l.remaining)))}${cell('Remaining', money(l.remaining))}</div>`;
    box.style.display = 'block';
  }

  function signatories(total) {
    const high = total >= 200000;
    $('sigRecommendingName').textContent = high ? 'FLORENCIO R. LUYAO JR.' : 'PILAR T. AIZON';
    $('sigRecommendingRole').textContent = high ? 'Division Chief, MSD' : 'Admin. Officer III';
    $('sigApprovedByName').textContent = high ? 'PAOLO JOHANN C. PEREZ' : 'FLORENCIO R. LUYAO JR.';
    $('sigApprovedByRole').textContent = high ? 'Regional Vice President' : 'Division Chief, MSD';
    $('sigThresholdPill').className = high ? 'badge badge-warning' : 'badge badge-success';
    $('sigThresholdPill').textContent = high ? '₱200,000.00 Above' : 'Below ₱200,000.00';
    $('approvedByCard').className = `signatory-role-card ${high ? 'highlight-rvp' : 'highlight-approver'}`;
    const next = high ? 'Division Chief' : 'Admin Officer III';
    $('endorsePrBtnLabel').textContent = `Save & Endorse to ${next}`;
    $('endorsePrBottomBtn').textContent = `Save & Endorse PR to ${next} (Recommending Approval)`;
    $('approvalThresholdBanner').innerHTML = `
      <span class="badge ${high ? 'badge-warning' : 'badge-success'}" style="font-size:0.82rem;padding:6px 12px;">
        <strong>${money(total)} (${high ? '≥' : '&lt;'} ₱200k)</strong> → <strong>${next} (Recommending)</strong> → Budget Officer → <strong>${high ? 'RVP' : 'Division Chief'}</strong>
      </span>`;
  }

  function recalculate() {
    let total = 0;
    const over = [];
    rows().forEach((row, i) => {
      row.cells[0].textContent = i + 1;
      const amount = rowTotal(row);
      total += centavos(amount) / 100;
      row.querySelector('.item-row-total').textContent = money(amount);
      const l = line(row.querySelector('.item-app').value);
      if (editable() && l && amount > Number(l.remaining)) over.push(`Line ${i + 1} exceeds its APP remaining budget (${money(l.remaining)}).`);
    });
    total = Math.round(total * 100) / 100;
    $('prGrandTotalDisplay').textContent = money(total);
    const check = $('budgetLimitCheckText');
    const chosen = chosenIds().length;
    check.textContent = over.length ? over.join(' ') : (chosen ? 'Within the APP remaining budget' : 'Select an APP line item');
    check.style.color = over.length ? 'var(--color-danger)' : (chosen ? 'var(--color-brand-green)' : 'var(--color-text-muted)');
    const mode = lockedMode() || (current ? current.mode : '');
    $('prModeOfProcurement').value = mode;
    $('prAppModeFilterBadge').textContent = mode ? `APP Items: ${mode}` : 'APP Items Only';
    $('btnAddRowBtn').disabled = !editable() || rows().length >= MAX_LINES;
    summary(line(chosenIds()[chosenIds().length - 1]));
    signatories(total);
  }

  /* ---------- attachments ---------- */
  function drawAttachments() {
    let count = 0;
    Object.entries(DOCS).forEach(([key, type]) => {
      const box = document.querySelector(`.doc-upload-item[data-doc-key="${key}"]`);
      const file = current && current.attachments.find((a) => a.type === type);
      const badge = box.querySelector('.doc-status-badge');
      const text = box.querySelector('.doc-filename-text');
      const button = box.querySelector('.btn-upload-doc');
      let view = box.querySelector('.btn-view-doc');
      if (file) count++;
      badge.className = `badge ${file ? 'badge-success' : 'badge-neutral'} doc-status-badge`;
      badge.textContent = file ? '✓ Attached' : 'Required';
      text.textContent = file ? file.name : 'No file selected';
      text.style.color = file ? 'var(--color-deep-green)' : 'var(--color-text-muted)';
      text.style.fontWeight = file ? '600' : '400';
      box.style.borderColor = file ? 'rgba(0, 133, 74, 0.35)' : 'var(--color-border)';
      box.style.background = file ? '#F4FAF6' : '#FCFDFC';
      button.textContent = file ? 'Replace' : 'Upload File';
      button.style.display = editable() ? '' : 'none';
      if (view) view.remove();
      if (file) {
        view = document.createElement('button');
        view.type = 'button';
        view.className = 'btn btn-sm btn-secondary btn-view-doc';
        view.textContent = 'View';
        view.addEventListener('click', () => IP.preview(file));
        button.parentElement.insertBefore(view, button);
      }
    });
    $('attachmentsProgressBadge').textContent = `${count} / 6 Uploaded`;
    $('attachmentsProgressBadge').className = count === 6 ? 'badge badge-success' : 'badge badge-warning';
  }

  /* ---------- load / save ---------- */
  function fillSelector() {
    const open = data.purchaseRequests.filter((r) => r.status === 'DRAFT' || r.status === 'RETURNED' || (current && r.id === current.id));
    selector.innerHTML = '<option value="">+ New Purchase Request</option>' +
      open.map((r) => `<option value="${r.id}">${esc(IP.ref(r))}: ${esc(IP.title(r).slice(0, 36))} (${esc(r.statusLabel)})</option>`).join('');
    selector.value = current ? String(current.id) : '';
  }

  function banner() {
    const note = current && current.status === 'RETURNED' ? IP.returnNote(current) : null;
    $('orvpReturnBanner').style.display = note ? 'block' : 'none';
    if (!note) return;
    $('orvpReturnRemarksText').textContent = note.remarks || '';
    $('orvpReturnMeta').textContent = `Returned by ${note.actor} (${note.actorRole}) on ${IP.date(note.at, true)}`;
    $('orvpReturnSummaryBox').innerHTML = IP.history(current);
  }

  function load(pr) {
    current = pr;
    dirty = false;
    tbody.innerHTML = '';
    if (pr) pr.lines.forEach((l) => addRow(l));
    else addRow();
    // A saved line stays selectable even when the APP list does not offer it.
    if (pr) pr.lines.forEach((l) => {
      if (!line(l.appLineId)) appLines.push({ id: l.appLineId, description: l.description, projectTitle: l.projectTitle, mode: pr.mode, remaining: l.appRemaining, ceiling: l.appRemaining });
    });
    fillRowOptions();

    $('prDepartment').value = pr ? pr.department.name : (data.user.department ? data.user.department.name : '');
    $('prDivision').value = pr ? pr.division || '' : '';
    $('prNumberInput').value = pr && pr.prNo ? pr.prNo : '';
    $('prDateInput').value = pr ? (pr.submittedAt || pr.createdAt).slice(0, 10) : IP.today();
    $('prOfficialPurpose').value = pr ? pr.purpose || '' : '';
    $('prAdditionalNotes').value = pr ? pr.notes || '' : '';
    $('sigPreparedByName').textContent = (pr ? pr.createdBy : data.user.name).toUpperCase();
    $('sigPreparedDateDisplay').textContent = IP.date(pr ? pr.createdAt : new Date().toISOString());
    $('prStatusBadge').textContent = pr ? pr.statusLabel : 'Draft / Preparation';
    $('prCobTrust').value = pr ? pr.cobTrust || '' : '';
    const coding = pr && pr.expenseCoding;
    $('prExpenseCode').value = coding ? coding.expenseCode : '';
    $('prChargeTo').value = coding ? coding.chargeTo || '' : '';
    $('prBudgetLimit').value = coding ? coding.budgetLimit || '' : '';
    $('prLimitCheckText').textContent = coding ? 'Budget coded by the Budget Officer' : 'Pending Budget Officer coding';

    const locked = !editable();
    $('prSystemForm').querySelectorAll('#prItemsTbody input, #prItemsTbody select, #prItemsTbody button, #prDivision, #prOfficialPurpose, #prAdditionalNotes')
      .forEach((el) => { el.disabled = locked; });
    appSelector.disabled = locked;
    submitButtons.forEach((b) => { b.disabled = locked; });
    banner();
    drawAttachments();
    recalculate();
    fillSelector();
  }

  function payload() {
    const lines = rows().map((r) => ({
      app_line_id: Number(r.querySelector('.item-app').value),
      unit: r.querySelector('.item-unit').value.trim(),
      quantity: r.querySelector('.item-qty').value,
      unit_cost: r.querySelector('.item-unitcost').value
    }));
    if (!lines.length || lines.some((l) => !l.app_line_id)) throw new Error('Choose an APP line item on every row first.');
    if (lines.some((l) => !l.quantity || !l.unit_cost)) throw new Error('Enter the quantity and unit cost on every row first.');
    return {
      lines,
      division: $('prDivision').value.trim() || null,
      purpose: $('prOfficialPurpose').value.trim() || null,
      notes: $('prAdditionalNotes').value.trim() || null
    };
  }

  // Creates or updates the draft. Concurrent calls share one request, so no double drafts.
  function save() {
    if (!saving) {
      saving = (async () => {
        const body = payload();
        if (current && !dirty) return current;
        const result = current
          ? await IP.api('PUT', `api/purchase-requests/${current.id}`, body)
          : await IP.api('POST', 'api/purchase-requests', body);
        current = result.data;
        dirty = false;
        IP.put(current);
        window.history.replaceState(null, '', `?id=${current.id}`);
        fillSelector();
        return current;
      })().finally(() => { saving = null; });
    }
    return saving;
  }

  /* ---------- events ---------- */
  $('prSystemForm').addEventListener('input', (e) => { if (e.target.type !== 'file') { dirty = true; recalculate(); } });
  tbody.addEventListener('change', (e) => {
    if (e.target.classList.contains('item-app')) { dirty = true; chooseLine(e.target.closest('tr'), e.target.value); }
  });
  tbody.addEventListener('click', (e) => {
    const button = e.target.closest('.btn-remove-row');
    if (!button) return;
    button.closest('tr').remove();
    if (!rows().length) addRow();
    dirty = true;
    fillRowOptions();
    recalculate();
  });
  $('btnAddRowBtn').addEventListener('click', () => {
    if (!addRow()) return;
    dirty = true;
    fillRowOptions();
    recalculate();
  });

  appSelector.addEventListener('change', () => {
    const l = line(appSelector.value);
    appSelector.value = '';
    if (!l) return;
    if (chosenIds().includes(String(l.id))) return IP.toast('That APP line is already on this PR.', true);
    if (lockedMode() && l.mode !== lockedMode()) return IP.toast(`All lines of a PR must share one Mode of Procurement (${lockedMode()}).`, true);
    const row = rows().find((r) => !r.querySelector('.item-app').value) || addRow();
    if (!row) return IP.toast('A PR takes at most 4 APP line items.', true);
    dirty = true;
    fillRowOptions();
    chooseLine(row, l.id);
  });

  document.querySelectorAll('.doc-upload-item').forEach((box) => {
    const type = DOCS[box.dataset.docKey];
    const input = box.querySelector('.doc-file-input');
    const button = box.querySelector('.btn-upload-doc');
    button.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const file = input.files[0];
      if (!file) return;
      IP.busy([button, ...submitButtons], async () => {
        const pr = await save();
        const body = new FormData();
        body.append('file', file);
        const result = await IP.api('POST', `api/purchase-requests/${pr.id}/attachments/${type}`, body);
        current = result.data;
        IP.put(current);
        drawAttachments();
        IP.toast('File attached. The PR is saved as a draft.');
      }).finally(() => { input.value = ''; });
    });
  });

  $('prSystemForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!editable()) return;
    IP.busy(submitButtons, async () => {
      await save();
      const missing = Object.values(DOCS).filter((type) => !current.attachments.some((a) => a.type === type));
      if (missing.length) throw new Error(`The PR is saved. Attach all six documents before endorsing:\n• ${missing.map((t) => IP.ATTACHMENTS[t]).join('\n• ')}`);
      current = await IP.act(current, 'submit');
      IP.toast(`${current.prNo} endorsed. Status: ${current.statusLabel}.`);
    }).then(() => { if (!editable()) load(current); });
  });

  selector.addEventListener('change', () => {
    window.history.replaceState(null, '', selector.value ? `?id=${selector.value}` : window.location.pathname);
    load(data.purchaseRequests.find((r) => String(r.id) === selector.value) || null);
  });

  IP.busy(null, async () => {
    appLines = (await IP.api('GET', 'api/app-lines')).data;
    appSelector.innerHTML = '<option value="">-- Choose an APP line to add to this PR --</option>' +
      appLines.filter((l) => Number(l.remaining) > 0)
        .map((l) => `<option value="${l.id}">${esc(l.mode)} • ${esc(optionLabel(l))}</option>`).join('');
    $('prAppCountLabel').textContent = appLines.length ? `${appLines.length} APP lines for your unit` : 'No APP lines yet: the BAC Secretariat uploads the APP';
    load(data.purchaseRequests.find((r) => r.id === IP.queryId()) || null);
    const preset = line(query.get('app_id'));
    if (!current && preset) chooseLine(rows()[0], preset.id);
  });
});
