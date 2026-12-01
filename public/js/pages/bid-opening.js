/** Bid opening and Abstract of Quotation (GSU); read-only for the BAC once generated. */
IP.page('step9', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const role = window.workflowStore.getCurrentRole().id;
  const selector = $('bidRecordSelector');
  const endorse = [$('btnEndorseToBac'), $('btnEndorseToBacBottom')];
  const failed = $('btnDeclareFailedBidding');
  const INPUTS = { aoq_no: 'aoqNumber', prepared_by: 'aoqPreparedBy', noted_by: 'aoqNotedBy', notes: 'aoqJustification' };
  const defaults = {
    aoq_no: `PRO IX BAC ${IP.today().slice(0, 4)}-`,
    prepared_by: role === 'GSU' ? `${data.user.name} (GSU Representative)` : '',
    noted_by: $('aoqNotedBy').value,
    notes: $('aoqJustification').value
  };
  let current = null;

  const printStyle = document.createElement('style');
  printStyle.textContent = `@page { size: A4 landscape; margin: 10mm; }
    @media print {
      .aoq-three-col { grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }
      .aoq-two-col { grid-template-columns: repeat(2, 1fr) !important; }
      .aoq-section-card { padding: 10px !important; margin-bottom: 8px !important; }
      .aoq-compare-table { min-width: 0 !important; width: 100% !important; font-size: 0.62rem !important; }
      .aoq-compare-table th, .aoq-compare-table td { min-width: 0 !important; width: auto !important; padding: 3px !important; }
    }`;
  document.head.appendChild(printStyle);
  $('btnAddAoqItem').style.display = 'none';
  $('directContractingBanner').style.display = 'none';

  const cases = () => IP.visibleRequests().filter((r) => r.rfq
    && (r.rfq.aoq || (role === 'GSU' && (r.status === 'THREE_DAY_CHECK' || r.status === 'BID_OPENING'))));

  function show(pr) {
    current = pr;
    const aoq = pr && pr.rfq.aoq;
    const quotes = (pr && pr.rfq.quotations) || [];
    const editing = IP.can(pr, 'generate_aoq');
    const opening = IP.can(pr, 'open_bids') && quotes.length > 0;
    const noQuotes = IP.can(pr, 'declare_failed') && quotes.length === 0;
    const noPrice = aoq && aoq.kind === 'NO_PRICE';

    Object.entries(INPUTS).forEach(([key, id]) => {
      $(id).value = !pr ? '' : (aoq ? aoq.details[key] || '' : defaults[key]);
      $(id).readOnly = !editing;
    });
    const set = (id, value) => { $(id).value = value || ''; $(id).readOnly = true; };
    set('aoqDate', pr && IP.date(aoq ? aoq.generatedAt : new Date().toISOString()));
    set('aoqRfqNo', pr && pr.rfq.details.rfq_no);
    set('aoqPrNumber', pr && pr.prNo);
    set('aoqPrDate', pr && IP.date(pr.submittedAt));
    set('aoqMode', pr && pr.mode);
    set('aoqProjectName', pr && IP.title(pr));
    set('aoqRequisitioner', pr && pr.createdBy);
    set('aoqDivision', pr && (pr.division || pr.department.name));

    $('aoqAbcBanner').innerHTML = pr ? `<span class="badge badge-info" style="font-size:0.82rem;padding:6px 12px;">ABC <strong>${money(pr.total)}</strong></span> ${IP.statusBadge(pr)}` : '';
    $('physicalCanvassBanner').style.display = pr && !aoq ? 'block' : 'none';
    $('physicalCanvassBannerText').textContent = !pr || aoq ? '' : (pr.status === 'THREE_DAY_CHECK'
      ? '3-Day Check: conduct the bid opening, or declare Failed Bidding when no quotation came back.'
      : 'Bids are open. Review the comparison, complete the AOQ details, and endorse it to the BAC Chairperson.');

    $('failedBiddingBanner').style.display = noQuotes || noPrice ? 'block' : 'none';
    $('failedBiddingBannerReason').textContent = noPrice
      ? 'Failed Bidding was declared: no supplier quotation was received. This No-Price AOQ went to the BAC Head Secretariat.'
      : 'No supplier quotation was received.';
    $('failedBiddingBanner').querySelector('button').style.display = noQuotes ? '' : 'none';

    $('aoqSuppliersGrid').innerHTML = [0, 1, 2].map((i) => {
      const q = quotes[i];
      const row = (label, value) => `<div style="font-size:0.78rem;margin-bottom:3px;"><span style="color:var(--color-text-muted);">${label}:</span> <strong>${esc(value || '—')}</strong></div>`;
      return `
        <div style="border:1px solid var(--color-border);border-radius:var(--radius-md);padding:12px 14px;background:${q ? '#FFFFFF' : '#F8FAFC'};">
          <div style="font-weight:800;color:var(--color-deep-green);margin-bottom:6px;">Supplier ${i + 1}${q ? `: ${esc(q.supplier)}` : ''}</div>
          ${q ? `${row('Address', q.supplierAddress)}${row('Contact', q.supplierContact)}${row('TIN', q.supplierTin)}${row('PhilGEPS No.', q.supplierPhilgeps)}${row('Business Permit', q.supplierPermit)}
            ${row('Documents', (q.details.documents || []).join(', '))}
            <div style="margin:6px 0;"><span class="badge ${q.compliant ? 'badge-success' : 'badge-danger'}">${q.compliant ? 'Comply' : 'Not Comply'}</span></div>
            <button type="button" class="btn btn-sm btn-secondary aoq-no-print" data-scan="${i}">View RFQ pp. 3-4</button>`
            : `<div style="font-size:0.78rem;color:var(--color-text-muted);">No quotation</div>`}
        </div>`;
    }).join('');
    [1, 2, 3].forEach((n) => { $(`thSup${n}Name`).textContent = quotes[n - 1] ? `${quotes[n - 1].supplier} (Price Quoted)` : `Supplier ${n} (Price Quoted)`; });

    $('aoqCompareTbody').innerHTML = pr ? pr.lines.map((l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(l.description)}</td>
        <td style="text-align:center;">${esc(Number(l.quantity))}</td>
        <td>${esc(l.unit || '')}</td>
        <td style="text-align:right;">${money(l.unitCost)}</td>
        <td style="text-align:right;">${money(l.amount)}</td>
        ${[0, 1, 2].map((s) => {
          const item = quotes[s] && (quotes[s].items || []).find((x) => x.pr_line_id === l.id);
          return `<td style="text-align:right;">${item ? money(item.unit_price) : '—'}</td><td style="text-align:right;">${item ? money(item.total) : '—'}</td>`;
        }).join('')}
        <td class="aoq-no-print"></td>
      </tr>`).join('') : IP.emptyRow(13, 'No case selected.');
    $('footTotalAbc').textContent = money(pr ? pr.total : 0);
    [1, 2, 3].forEach((n) => { $(`footSup${n}Total`).textContent = quotes[n - 1] ? money(quotes[n - 1].price) : '—'; });

    failed.style.display = role === 'GSU' ? '' : 'none';
    failed.disabled = !noQuotes;
    endorse.forEach((b) => {
      b.style.display = role === 'GSU' ? '' : 'none';
      b.disabled = !(editing || opening);
      b.textContent = opening ? 'Conduct Bid Opening' : 'Endorse AOQ to PRO IX BAC';
    });
  }

  function fill(preferred) {
    const rows = cases();
    selector.innerHTML = rows.length
      ? rows.map((r) => `<option value="${r.id}">${esc(IP.ref(r))}: ${esc(IP.title(r).slice(0, 40))} (${esc(r.statusLabel)})</option>`).join('')
      : '<option value="">-- No cases at bid opening --</option>';
    const pick = rows.find((r) => r.id === preferred) || rows.find((r) => r.actions.length) || rows[0] || null;
    if (pick) selector.value = String(pick.id);
    show(pick);
  }

  selector.addEventListener('change', () => show(cases().find((r) => String(r.id) === selector.value) || null));
  $('aoqSuppliersGrid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-scan]');
    if (!b) return;
    const q = current.rfq.quotations[b.dataset.scan];
    IP.preview({ name: q.scanName, mime: q.scanMime, url: q.scanUrl });
  });

  $('aoqForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = current;
    if (!pr) return;
    IP.busy(endorse, async () => {
      let result;
      if (IP.can(pr, 'open_bids')) {
        result = await IP.act(pr, 'rfq/open-bids');
        IP.toast('Bids opened. Complete the AOQ details and endorse.');
      } else if (IP.can(pr, 'generate_aoq')) {
        const details = Object.fromEntries(Object.entries(INPUTS).map(([key, id]) => [key, $(id).value.trim() || null]));
        result = await IP.act(pr, 'aoq', { details });
        IP.toast(`AOQ for ${result.prNo} endorsed to the BAC Chairperson.`);
      } else return;
      return result.id;
    }).then((id) => { if (id) fill(id); });
  });

  failed.addEventListener('click', () => {
    const pr = current;
    if (!IP.can(pr, 'declare_failed')) return;
    if (!window.confirm(`Declare Failed Bidding for ${pr.prNo}? This ends the case.`)) return;
    IP.busy(failed, async () => {
      await IP.act(pr, 'rfq/declare-failed');
      IP.toast(`${pr.prNo}: Failed Bidding declared.`);
      return pr.id;
    }).then((id) => { if (id) fill(id); });
  });

  IP.departmentFilter(selector.parentElement, () => fill(current && current.id));
  fill(IP.queryId());
});
