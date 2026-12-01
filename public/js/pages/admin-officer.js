/** Admin Officer III: recommending review of PRs below ₱200,000. */
IP.page('admin-officer', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const remarks = $('aoRemarks');
  const buttons = [$('btnAoApprove'), $('btnAoReturn')];
  $('adminOfficerForm').querySelector('input[readonly]').value = `${data.user.name} (${data.user.roleLabel || 'Admin Officer III'})`;

  const docs = document.createElement('div');
  docs.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin-top:14px;';
  $('aoItemsList').insertAdjacentElement('afterend', docs);
  let shown = null;

  function show(pr) {
    if (!pr || pr.id !== shown) remarks.value = '';
    shown = pr ? pr.id : null;
    const set = (id, value) => { $(id).textContent = value || '—'; };
    set('aoCaseId', pr && IP.ref(pr));
    set('aoOffice', pr && pr.department.name);
    set('aoDivision', pr && pr.division);
    set('aoMethod', pr && pr.mode);
    set('aoPurpose', pr && pr.purpose);
    $('aoAbc').textContent = money(pr ? pr.total : 0);
    set('aoAttachmentsSummary', pr && `${pr.attachments.length} / 6 attached`);
    set('aoCobTrust', 'Pending Budget Officer');
    $('aoSignatoryRulePill').textContent = pr ? 'Below ₱200,000.00' : '₱200k Rule';
    $('aoCaseStatusBadge').innerHTML = pr ? IP.statusBadge(pr) : '';
    $('aoFormStateBadge').textContent = pr ? 'Awaiting Sign-Off' : 'No case waiting';
    $('aoItemsList').innerHTML = pr ? pr.lines.map((l) => `
      <div style="display:flex;justify-content:space-between;gap:10px;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:8px 12px;font-size:0.82rem;">
        <span>${esc(l.description || l.projectTitle)}<br><span style="color:var(--color-text-muted);">${esc(Number(l.quantity))} ${esc(l.unit || '')} × ${money(l.unitCost)}</span></span>
        <strong>${money(l.amount)}</strong>
      </div>`).join('') + IP.history(pr) : '';
    if (pr) IP.attachmentGrid(docs, pr); else docs.innerHTML = '';
    buttons.forEach((b) => { b.disabled = !pr; });
    remarks.disabled = !pr;
  }

  const desk = IP.desk({
    statuses: ['PENDING_ADMIN_REC'], body: $('aoQueueTableBody'), selector: $('aoCaseSelector'),
    columns: IP.queueCells, columnCount: 6, empty: 'No Purchase Requests are waiting for your review.', show
  });

  function decide(path, message) {
    const pr = desk.current();
    if (!pr) return;
    if (!remarks.value.trim()) { remarks.focus(); IP.toast('Enter your remarks first.', true); return; }
    IP.busy(buttons, async () => {
      const result = await IP.act(pr, path, { remarks: remarks.value.trim() });
      IP.toast(`${IP.ref(result)} ${message}`);
    }).then(desk.draw);
  }

  $('adminOfficerForm').addEventListener('submit', (e) => e.preventDefault());
  $('btnAoApprove').addEventListener('click', () => decide('endorse', 'endorsed to the Budget Officer.'));
  $('btnAoReturn').addEventListener('click', () => decide('return', 'returned to the End-User.'));
});
