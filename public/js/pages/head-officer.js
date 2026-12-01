/** Division Chief: recommending review (₱200k and above) and final approval (below ₱200k). */
IP.page('head-officer', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const remarks = $('dcRemarks');
  const approve = $('btnDcApprove');
  const back = $('btnDcDisapprove');
  $('divisionChiefForm').querySelector('input[readonly]').value = `${data.user.name} (Division Chief)`;
  let shown = null;

  function show(pr) {
    if (!pr || pr.id !== shown) remarks.value = '';
    shown = pr ? pr.id : null;
    const set = (id, value) => { $(id).textContent = value || '—'; };
    const coding = pr && pr.expenseCoding;
    set('dcCaseId', pr && IP.ref(pr));
    set('dcOffice', pr && pr.department.name);
    set('dcDivision', pr && pr.division);
    set('dcMethod', pr && pr.mode);
    set('dcCobTrust', pr && pr.cobTrust);
    set('dcExpenseCode', coding && coding.expenseCode);
    set('dcChargeTo', coding && coding.chargeTo);
    set('dcBudgetLimit', coding && coding.budgetLimit && money(coding.budgetLimit));
    set('dcPurpose', pr && pr.purpose);
    $('dcAbc').textContent = money(pr ? pr.total : 0);
    $('dcItemsList').innerHTML = pr ? `
      <div class="table-responsive"><table class="custom-table"><thead><tr><th>No.</th><th>Unit</th><th>Item Description</th><th>Qty</th><th>Unit Cost</th><th>Total</th></tr></thead><tbody>${IP.itemRows(pr)}</tbody></table></div>
      ${IP.history(pr)}` : '';
    $('dcDocsCountPill').textContent = `${pr ? pr.attachments.length : 0} / 6 Attached`;
    IP.attachmentGrid($('dcAttachmentsGrid'), pr);
    const recommending = pr && pr.status === 'PENDING_DIVCHIEF_REC';
    $('dcSignatoryRulePill').textContent = pr ? (pr.route === 'GTE200K' ? '₱200,000.00 Above' : 'Below ₱200,000.00') : '₱200k Rule';
    $('dcCaseStatusBadge').innerHTML = pr ? IP.statusBadge(pr) : '';
    $('dcFormStateBadge').textContent = pr ? 'Awaiting Sign-Off' : 'No case waiting';
    $('dcOfficerLabel').textContent = recommending ? 'Recommending Officer (Division Chief)' : 'Approving Division Chief';
    $('dcActionHint').innerHTML = !pr ? '' : recommending
      ? 'This PR is <strong>₱200,000.00 and above</strong>. Recommending approval endorses it to the <strong>Budget Officer</strong> for expense coding.'
      : 'This PR is <strong>below ₱200,000.00</strong> and budget-coded. This is the <strong>final approval</strong>.';
    approve.textContent = recommending ? 'Recommend Approval & Endorse to Budget Officer' : 'Approve PR';
    [approve, back, remarks].forEach((el) => { el.disabled = !pr; });
  }

  const desk = IP.desk({
    statuses: ['PENDING_DIVCHIEF_REC', 'PENDING_FINAL_DIVCHIEF'], body: $('dcQueueTableBody'), selector: $('dcCaseSelector'),
    columns: IP.queueCells, columnCount: 6, empty: 'No Purchase Requests are waiting for your action.', show
  });

  function decide(isReturn) {
    const pr = desk.current();
    if (!pr) return;
    if (!remarks.value.trim()) { remarks.focus(); IP.toast('Enter your remarks first.', true); return; }
    const path = isReturn ? 'return' : (pr.status === 'PENDING_DIVCHIEF_REC' ? 'endorse' : 'approve');
    IP.busy([approve, back], async () => {
      const result = await IP.act(pr, path, { remarks: remarks.value.trim() });
      IP.toast(`${IP.ref(result)}: ${result.statusLabel}.`);
    }).then(desk.draw);
  }

  $('divisionChiefForm').addEventListener('submit', (e) => e.preventDefault());
  approve.addEventListener('click', () => decide(false));
  back.addEventListener('click', () => decide(true));
});
