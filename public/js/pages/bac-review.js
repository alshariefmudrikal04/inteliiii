/** BAC Chairperson: review the AOQ with the bid evaluation panel and select the winner. */
IP.page('bac-review', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const form = $('bacResolutionForm');
  const submit = $('btnApproveBac');
  const remarks = $('bacResolutionRemarks');
  const defaultRemarks = remarks.value;
  let openId = IP.queryId();
  let chosen = null;

  $('btnDisapproveBac').style.display = 'none'; // the process document has no disapproval at this step
  const committee = form.querySelector('input[type="text"]');
  if (committee) committee.readOnly = true;

  const cases = () => IP.visibleRequests().filter((r) => r.rfq && r.rfq.aoq && r.rfq.aoq.kind === 'STANDARD');
  const waiting = () => cases().filter((r) => IP.can(r, 'award'));
  const current = () => cases().find((r) => r.id === openId) || null;
  const evaluation = (pr, q) => pr.award.evaluation.find((e) => e.id === q.id);

  function queue() {
    const rows = waiting();
    const open = current();
    if (!open) openId = rows.length ? rows[0].id : null;
    const list = open && !rows.some((r) => r.id === open.id) ? [open, ...rows] : rows;
    $('bacPendingCountBadge').textContent = `${rows.length} Pending`;
    $('bacQueueTbody').innerHTML = list.length ? list.map((r) => `
      <tr class="bac-list-row ${r.id === openId ? 'active-row' : ''}" data-id="${r.id}">
        <td><span class="code-pill">${esc(IP.ref(r))}</span></td>
        <td><div style="font-weight:700;font-size:0.82rem;color:var(--color-deep-green);">${esc(r.rfq.aoq.details.aoq_no || '—')}</div>
          <div style="font-size:0.72rem;color:var(--color-text-muted);">${esc(r.rfq.details.rfq_no || '—')}</div></td>
        <td style="font-weight:600;">${esc(IP.title(r))}</td>
        <td><span class="badge badge-neutral">${esc(r.mode)}</span></td>
        <td style="text-align:right;font-weight:700;">${money(r.total)}</td>
        <td style="text-align:center;"><span class="badge badge-info">${r.rfq.quotationCount} Quoted</span></td>
        <td style="text-align:center;"><button type="button" class="btn btn-sm ${r.id === openId ? 'btn-primary' : 'btn-secondary'}">${r.id === openId ? 'Reviewing' : 'Select &amp; Review'}</button></td>
      </tr>`).join('') : IP.emptyRow(7, 'No Abstract of Quotation is waiting for your review.');
  }

  function panel(pr) {
    const quotes = pr.rfq.quotations;
    const ranked = quotes.map((q) => ({ q, e: evaluation(pr, q) }))
      .sort((a, b) => (a.e.rank || 99) - (b.e.rank || 99) || Number(a.q.price) - Number(b.q.price));
    const best = ranked.filter((x) => x.e.isLcrq);
    const highlight = best.length ? `
      <div class="ai-rec-highlight">
        <div style="flex:1;min-width:220px;">
          <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.4px;font-weight:800;color:#0F766E;margin-bottom:3px;">✦ Lowest Calculated and Responsive Quotation${best.length > 1 ? ' (tie)' : ''}</div>
          <div style="font-size:1.02rem;font-weight:800;color:var(--color-deep-green);">${best.map((x) => esc(x.q.supplier)).join(' • ')}</div>
          <div style="font-size:0.78rem;color:var(--color-text-muted);margin-top:3px;">Quoted <strong>${money(best[0].q.price)}</strong>, ${Number(best[0].e.delta) ? `${money(Math.abs(best[0].e.delta))} under the ABC` : 'equal to the ABC'}, and compliant.</div>
        </div>
        ${IP.can(pr, 'award') ? `<button type="button" class="btn btn-sm btn-primary" data-apply="${best[0].q.id}">Apply AI Recommendation</button>` : ''}
      </div>` : `
      <div class="ai-rec-highlight ai-rec-warn"><div>
        <div style="font-size:0.74rem;text-transform:uppercase;font-weight:800;color:#991B1B;margin-bottom:3px;">⚠ AI Evaluation Alert — No Eligible Winning Bidder Detected</div>
        <div style="font-size:0.8rem;color:#7F1D1D;">No quotation is both compliant and within the ABC.</div>
      </div></div>`;
    return `
      <div class="ai-eval-panel">
        <div class="ai-eval-header"><div>
          <span class="ai-eval-badge">✦ AI-Assisted Bid Evaluation</span>
          <h4 style="font-size:0.98rem;font-weight:800;color:#0F172A;margin:4px 0 0;">AI Recommendation &amp; Bidder Comparison Matrix</h4>
          <div style="font-size:0.74rem;color:var(--color-text-muted);margin-top:2px;">Rule-based ranking of compliant quotations within the ABC, lowest price first. Advisory only — final Winning Bidder selection remains with PRO IX BAC.</div>
        </div><span class="badge badge-info" style="font-size:0.72rem;">${quotes.length} Bid${quotes.length === 1 ? '' : 's'} Analyzed</span></div>
        ${highlight}
        <div class="table-responsive"><table class="bac-compare-table" style="background:#FFFFFF;margin-top:0;">
          <thead><tr><th style="width:54px;">AI Rank</th><th style="text-align:left;">Supplier</th><th>Quoted Total</th><th>vs. ABC</th><th>Compliance</th><th>Assessment</th></tr></thead>
          <tbody>${ranked.map(({ q, e }) => `
            <tr style="${e.isLcrq ? 'background:#F0FDF4;' : ''}">
              <td style="text-align:center;font-weight:800;color:${e.rank ? 'var(--color-deep-green)' : '#B91C1C'};">${e.rank ? `#${e.rank}` : 'DQ'}</td>
              <td style="font-weight:700;color:var(--color-deep-green);">${esc(q.supplier)}</td>
              <td style="text-align:right;font-weight:700;">${money(q.price)}</td>
              <td style="text-align:center;white-space:nowrap;font-weight:700;color:${Number(e.delta) > 0 ? '#B91C1C' : '#047857'};">${Number(e.delta) > 0 ? '+' : Number(e.delta) < 0 ? '−' : ''}${money(Math.abs(e.delta))}</td>
              <td style="text-align:center;"><span class="badge ${q.compliant ? 'badge-success' : 'badge-danger'}">${q.compliant ? 'Comply' : 'Not Comply'}</span></td>
              <td style="text-align:center;"><span class="badge ${e.isLcrq ? 'badge-success' : e.rank ? 'badge-info' : 'badge-danger'}" style="font-size:0.68rem;">${e.isLcrq ? 'LCRQ' : e.rank ? 'Responsive' : !e.withinAbc ? 'Exceeds ABC' : 'Not Responsive'}</span></td>
            </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
  }

  function dossier() {
    const pr = current();
    const editable = IP.can(pr, 'award');
    $('bacActiveCaseLabel').textContent = pr ? `${IP.ref(pr)} • ${IP.title(pr)}` : 'Select an AOQ from the list above to begin deliberation.';
    $('bacActiveAoqBadge').textContent = pr ? pr.rfq.aoq.details.aoq_no || 'AOQ' : 'No Case Selected';
    chosen = pr && !editable ? pr.award.selectedQuotationId : null;
    if (!pr) {
      $('bacDossierContent').innerHTML = '<p class="text-muted" style="padding:28px 0;text-align:center;">No pending Abstract of Quotation (AOQ) endorsed by GSU.</p>';
      selection();
      return;
    }
    const aoq = pr.rfq.aoq;
    const quotes = pr.rfq.quotations;
    $('bacDossierContent').innerHTML = `
      <div style="background:var(--color-canvas);padding:18px;border-radius:var(--radius-md);border:1px solid var(--color-border);margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span class="code-pill" style="font-weight:800;">${esc(IP.ref(pr))}</span>
            <span class="badge badge-neutral">RFQ: ${esc(pr.rfq.details.rfq_no || '—')}</span><span class="badge badge-success">${esc(pr.mode)}</span>${IP.statusBadge(pr)}</div>
          <div style="text-align:right;"><div style="font-size:0.7rem;text-transform:uppercase;color:var(--color-text-muted);font-weight:700;">Approved ABC</div>
            <div class="amount-cell text-deep" style="font-size:1.25rem;">${money(pr.total)}</div></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;font-size:0.78rem;padding-top:8px;border-top:1px solid var(--color-border-light);">
          <div><span class="text-muted">Opened &amp; Prepared by (GSU):</span><br><strong>${esc(aoq.details.prepared_by || aoq.generatedBy || '—')}</strong></div>
          <div><span class="text-muted">Noted by:</span><br><strong>${esc(aoq.details.noted_by || '—')}</strong></div>
          <div><span class="text-muted">AOQ Date:</span><br><strong>${esc(IP.date(aoq.generatedAt))}</strong></div>
        </div>
        ${aoq.details.notes ? `<div style="margin-top:10px;font-size:0.8rem;"><strong style="color:var(--color-deep-green);">GSU Bid Opening Notes:</strong> ${esc(aoq.details.notes)}</div>` : ''}
        <div style="margin-top:10px;"><a class="btn btn-sm btn-secondary" href="bid-opening.html?id=${pr.id}">Open the full Abstract of Quotation</a></div>
      </div>
      ${panel(pr)}
      <div style="margin-bottom:18px;">
        <h4 style="font-size:0.98rem;font-weight:800;color:var(--color-deep-green);margin:0 0 10px;">Select Winning Bidder (${quotes.length} Quoting Supplier${quotes.length === 1 ? '' : 's'})</h4>
        <div class="bac-suppliers-grid">${quotes.map((q, i) => {
          const e = evaluation(pr, q);
          return `
          <div class="bac-supplier-card ${e.withinAbc ? '' : 'exceeds-abc'}" data-card="${q.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid var(--color-border-light);">
              <label class="checkbox-container" style="font-size:0.8rem;font-weight:800;color:var(--color-deep-green);gap:7px;">
                <input type="radio" name="bacWinnerRadio" value="${q.id}" ${editable && e.withinAbc ? '' : 'disabled'} ${q.id === chosen ? 'checked' : ''}><span>Select as Winning Bidder</span></label>
              ${e.isLcrq ? '<span class="badge badge-success" style="font-size:0.68rem;">Lowest Bid</span>' : ''}${e.withinAbc ? '' : '<span class="badge badge-danger" style="font-size:0.68rem;">Exceeds ABC</span>'}
            </div>
            <div><div style="font-size:0.96rem;font-weight:800;color:var(--color-deep-green);">${esc(q.supplier)}</div><div style="font-size:0.75rem;color:var(--color-text-muted);">${esc(q.supplierAddress || '')}</div></div>
            <div style="padding:10px 12px;border-radius:var(--radius-md);background:#F8FBF9;border:1px solid var(--color-border-light);">
              <div style="font-size:0.7rem;text-transform:uppercase;color:var(--color-text-muted);font-weight:700;">Total Quoted Price</div>
              <div style="font-size:1.08rem;font-weight:800;color:${e.withinAbc ? 'var(--color-brand-green)' : '#B91C1C'};">${money(q.price)}</div>
              <div style="font-size:0.72rem;">${q.compliant ? 'Comply' : 'Not Comply'}</div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" data-scan="${i}">View RFQ pp. 3-4</button>
          </div>`;
        }).join('')}</div>
      </div>
      <div class="table-responsive"><table class="bac-compare-table">
        <thead><tr><th style="text-align:left;">Item</th><th>ABC</th>${quotes.map((q) => `<th>${esc(q.supplier)}</th>`).join('')}</tr></thead>
        <tbody>${pr.lines.map((l) => `<tr><td>${esc(l.description || l.projectTitle)}</td><td style="text-align:right;">${money(l.amount)}</td>
          ${quotes.map((q) => { const item = (q.items || []).find((x) => x.pr_line_id === l.id); return `<td style="text-align:right;${item && Number(item.total) > Number(l.amount) ? 'color:#B91C1C;font-weight:700;' : ''}">${item ? money(item.total) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    selection();
  }

  function selection() {
    const pr = current();
    const q = pr && pr.rfq.quotations.find((x) => x.id === chosen);
    document.querySelectorAll('.bac-supplier-card').forEach((c) => c.classList.toggle('selected-winner', Number(c.dataset.card) === chosen));
    const box = $('bacSelectedWinnerSidebar');
    box.innerHTML = q ? `<div style="font-weight:800;color:var(--color-deep-green);font-size:0.9rem;">${esc(q.supplier)}</div>
      <div style="font-weight:700;color:var(--color-brand-green);font-size:0.84rem;">${money(q.price)}</div>
      <div style="font-size:0.74rem;color:var(--color-text-muted);">Compliance: <strong>${q.compliant ? 'Comply' : 'Not Comply'}</strong></div>`
      : 'No winning bidder selected yet. Choose a quoting supplier from the AOQ panel.';
    box.style.background = q ? '#ECFDF5' : '';
    submit.disabled = !(IP.can(pr, 'award') && q);
  }

  const draw = () => { queue(); dossier(); };

  $('bacQueueTbody').addEventListener('click', (e) => {
    const row = e.target.closest('[data-id]');
    if (!row) return;
    openId = Number(row.dataset.id);
    remarks.value = defaultRemarks;
    draw();
  });

  $('bacDossierContent').addEventListener('click', (e) => {
    const pr = current();
    const scan = e.target.closest('[data-scan]');
    if (scan) {
      const q = pr.rfq.quotations[scan.dataset.scan];
      IP.preview({ name: q.scanName, mime: q.scanMime, url: q.scanUrl });
      return;
    }
    const apply = e.target.closest('[data-apply]');
    const card = e.target.closest('[data-card]');
    const id = apply ? Number(apply.dataset.apply) : card ? Number(card.dataset.card) : null;
    const radio = id && $('bacDossierContent').querySelector(`input[name="bacWinnerRadio"][value="${id}"]`);
    if (!radio || radio.disabled) return;
    radio.checked = true;
    chosen = id;
    selection();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = current();
    const q = pr && pr.rfq.quotations.find((x) => x.id === chosen);
    if (!q || !IP.can(pr, 'award')) return;
    if (!q.compliant && !window.confirm(`"${q.supplier}" is marked Not Comply. Select this supplier as Winning Bidder anyway?`)) return;
    IP.busy(submit, async () => {
      await IP.act(pr, 'award', { quotation_id: q.id, remarks: remarks.value.trim() });
      IP.toast(`${pr.prNo}: awarded to ${q.supplier}. Sent to GSU for endorsement.`);
      return true;
    }).then((done) => { if (done) { openId = null; draw(); } });
  });

  IP.departmentFilter(document.querySelector('.header-action-group') || document.querySelector('.page-header-row'), () => { openId = null; draw(); });
  draw();
});
