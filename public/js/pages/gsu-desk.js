/** GSU desk: approve RFQs, print 3 copies, follow canvassing. */
IP.page('gsu-desk', () => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const modal = $('approveRfqModal');
  const approveButton = $('step7bForm').querySelector('button[type="submit"]');
  let open = null;

  // The PR number and monitoring-sheet queues belong to the old flow.
  ['step4QueueTableBody', 'step6QueueTableBody'].forEach((id) => { $(id).closest('.content-panel').style.display = 'none'; });
  document.querySelector('.page-title-group p').textContent = 'Approve RFQs, print 3 copies for the Canvasser, and follow the 3-day supplier compliance window.';
  $('modal7bCanvasser').readOnly = false;
  approveButton.textContent = 'Approve RFQ & Start 3-Day Canvassing';

  const cell = (r) => `
    <td><span class="code-pill">${esc(r.rfq.details.rfq_no || 'RFQ')}</span><div style="font-size:0.72rem;color:var(--color-text-muted);">${esc(r.prNo)}</div></td>
    <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>`;
  const deadline = (r) => r.rfq.canvassDeadline
    ? `<div style="font-size:0.74rem;color:${r.rfq.deadlinePassed ? 'var(--color-danger)' : 'var(--color-text-muted)'};">3-day deadline: ${esc(IP.date(r.rfq.canvassDeadline, true))}${r.rfq.deadlinePassed ? ' (passed)' : ''}</div>` : '';
  const printLink = (r) => `<a class="btn btn-sm btn-secondary" href="rfq.html?id=${r.id}&copies=3">Print 3 Copies</a>`;

  function draw() {
    const all = IP.visibleRequests().filter((r) => r.rfq);
    const pending = all.filter((r) => r.status === 'RFQ_PENDING_GSU');
    const approved = all.filter((r) => r.status === 'CANVASSING');
    const log = all.filter((r) => ['THREE_DAY_CHECK', 'BID_OPENING', 'AOQ_PENDING_BAC', 'FAILED_BIDDING'].includes(r.status));

    $('step7bQueueTableBody').innerHTML = pending.length ? pending.map((r) => `
      <tr>${cell(r)}
        <td><span class="badge badge-neutral">${esc(r.mode)}</span></td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm btn-primary" data-review="${r.id}">Review &amp; Approve</button></td>
      </tr>`).join('') : IP.emptyRow(5, 'No RFQs are waiting for approval.');

    $('step8CountBadge').textContent = `${approved.length} Ready to Print`;
    $('step8QueueTableBody').innerHTML = approved.length ? approved.map((r) => `
      <tr>${cell(r)}
        <td>${esc(r.rfq.details.canvasser || '—')}${deadline(r)}</td>
        <td class="amount-cell text-deep">${money(r.total)}</td>
        <td style="text-align:right;white-space:nowrap;">${printLink(r)} <a class="btn btn-sm btn-primary" href="encode-rfq.html?id=${r.id}">Encode Quotations →</a></td>
      </tr>`).join('') : IP.emptyRow(5, 'No approved RFQs are being canvassed.');

    $('endorsedRfqLogPanel').style.display = log.length ? 'block' : 'none';
    $('endorsedRfqLogBody').innerHTML = log.map((r) => `
      <tr>${cell(r)}
        <td>${esc(r.rfq.details.canvasser || '—')}<div style="font-size:0.74rem;color:var(--color-text-muted);">Approved ${esc(IP.date(r.rfq.approvedAt))}</div></td>
        <td>${IP.statusBadge(r)}</td>
        <td style="text-align:right;white-space:nowrap;">${printLink(r)} <a class="btn btn-sm btn-primary" href="${r.status === 'THREE_DAY_CHECK' ? 'encode-rfq' : 'bid-opening'}.html?id=${r.id}">Open →</a></td>
      </tr>`).join('');
  }

  function tab(name) {
    document.querySelectorAll('.gsu-review-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.gsuTab === name));
    $('gsuTabWholeRfq').style.display = name === 'wholeRfq' ? 'block' : 'none';
    $('gsuTabApprovedPr').style.display = name === 'approvedPr' ? 'block' : 'none';
    $('gsuTabPrAttachments').style.display = name === 'prAttachments' ? 'block' : 'none';
  }

  function review(pr) {
    open = pr;
    const details = pr.rfq.details;
    const table = `<div class="table-responsive"><table class="custom-table"><thead><tr><th>No.</th><th>Unit</th><th>Item Description</th><th>Qty</th><th>Unit Cost</th><th>Total ABC</th></tr></thead><tbody>${IP.itemRows(pr)}</tbody></table></div>`;
    const row = (label, value) => `<div style="font-size:0.83rem;margin-bottom:4px;"><strong>${label}:</strong> ${esc(value || '—')}</div>`;
    $('gsuTabWholeRfq').innerHTML = `${row('RFQ No.', details.rfq_no)}${row('RFQ Date', details.rfq_date)}${row('Delivery Period', details.delivery_period)}${table}
      <div data-extras style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;">${pr.rfq.extraFiles.map((f, i) => `<button type="button" class="btn btn-sm btn-secondary" data-extra="${i}">View ${esc(f.name)}</button>`).join('')}</div>
      <p style="margin-top:10px;"><a class="btn btn-sm btn-secondary" href="rfq.html?id=${pr.id}">Open full RFQ (Annex A &amp; B)</a></p>`;
    $('gsuTabApprovedPr').innerHTML = `${row('PR No.', pr.prNo)}${row('Office', pr.department.name)}${row('Mode', pr.mode)}${row('Purpose', pr.purpose)}${table}${IP.history(pr)}`;
    $('gsuTabPrAttachments').innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;"></div>';
    IP.attachmentGrid($('gsuTabPrAttachments').firstChild, pr);
    $('modal7bAttCount').textContent = pr.attachments.length;
    $('modal7bRecordId').value = pr.id;
    $('modal7bRfqRef').value = `${details.rfq_no || 'RFQ'} • ${pr.prNo}`;
    $('modal7bTitle').value = `${IP.title(pr)} • ${money(pr.total)}`;
    $('modal7bMeta').value = `${details.delivery_period || '—'} • 3 calendar days from approval`;
    $('modal7bCanvasser').value = details.canvasser || '';
    tab('wholeRfq');
    modal.classList.add('active');
  }

  $('gsuTabWholeRfq').addEventListener('click', (e) => {
    const b = e.target.closest('[data-extra]');
    if (b) IP.preview(open.rfq.extraFiles[b.dataset.extra]);
  });
  document.querySelectorAll('.gsu-review-tab-btn').forEach((b) => b.addEventListener('click', () => tab(b.dataset.gsuTab)));
  $('step7bQueueTableBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-review]');
    if (b) review(IP.data.purchaseRequests.find((r) => String(r.id) === b.dataset.review));
  });
  $('step7bForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!open) return;
    IP.busy(approveButton, async () => {
      const result = await IP.act(open, 'rfq/approve', { canvasser: $('modal7bCanvasser').value.trim() || null });
      modal.classList.remove('active');
      IP.toast(`RFQ approved. 3-day deadline: ${IP.date(result.rfq.canvassDeadline, true)}.\nPrint the 3 copies from the list.`);
      draw();
    });
  });

  const header = document.querySelector('.header-action-group') || document.querySelector('.page-header-row');
  IP.departmentFilter(header, draw);
  draw();
  const wanted = IP.data.purchaseRequests.find((r) => r.id === IP.queryId());
  if (IP.can(wanted, 'approve_rfq')) review(wanted);
});
