/** All procurement records the signed-in user may see. */
IP.page('my-prs', () => {
  const $ = (id) => document.getElementById(id);
  const { esc } = IP;
  const search = $('searchPrRecordsInput');
  const status = $('filterStatus');
  const method = $('filterMethod');
  const tabs = [...document.querySelectorAll('.status-tab-btn')];

  const bucket = (r) => (r.status === 'RETURNED' ? 'returned' : (r.status === 'FAILED_BIDDING' || r.status === 'COMPLETED' ? 'completed' : 'ongoing'));

  function draw() {
    const all = IP.visibleRequests();
    $('tabCountAll').textContent = all.length;
    ['completed', 'ongoing', 'returned'].forEach((key) => {
      $(`tabCount${key[0].toUpperCase()}${key.slice(1)}`).textContent = all.filter((r) => bucket(r) === key).length;
    });
    tabs.forEach((tab) => {
      const on = tab.dataset.status === status.value;
      tab.classList.toggle('btn-primary', on);
      tab.classList.toggle('btn-secondary', !on);
    });

    const term = search.value.trim().toLowerCase();
    const rows = all.filter((r) => (status.value === 'all' || bucket(r) === status.value)
      && (!method.value || r.mode === method.value)
      && (!term || [IP.ref(r), IP.title(r), r.department.name, r.rfq && r.rfq.details.rfq_no].join(' ').toLowerCase().includes(term)));

    $('allPrsTableBody').innerHTML = rows.length ? rows.map((r) => {
      const page = IP.workPage(r);
      const note = r.status === 'RETURNED' ? IP.returnNote(r) : null;
      return `
        <tr>
          <td><span class="code-pill">${esc(IP.ref(r))}</span><div style="font-size:0.72rem;color:var(--color-text-muted);margin-top:2px;">${esc(IP.date(r.submittedAt || r.createdAt))}</div></td>
          <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.mode)}</div></td>
          <td>${esc(r.department.name)}</td>
          <td class="amount-cell text-deep">${IP.money(r.total)}</td>
          <td><div style="font-weight:700;color:var(--color-brand-green);font-size:0.85rem;">${esc(r.statusLabel)}</div><div style="font-size:0.75rem;color:var(--color-text-muted);">${esc(IP.roleTitle(r.currentStepRole))}</div></td>
          <td>${IP.statusBadge(r)}${note ? `<div style="font-size:0.72rem;color:var(--color-danger);margin-top:4px;max-width:220px;"><strong>Remarks:</strong> ${esc(note.remarks)}</div>` : ''}</td>
          <td style="text-align:right;white-space:nowrap;">
            ${page ? `<a href="${page}" class="btn btn-sm btn-accent" style="margin-right:6px;">Open</a>` : ''}
            <a href="workflow-tracker.html?id=${r.id}" class="btn btn-sm btn-primary">Track Process</a>
          </td>
        </tr>`;
    }).join('') : IP.emptyRow(7, 'No records match.');
  }

  // Offer exactly the modes that occur, plus the standard list already on the page.
  const known = new Set([...method.options].map((o) => o.value));
  IP.data.purchaseRequests.map((r) => r.mode).filter((m) => !known.has(m)).forEach((m) => { known.add(m); method.add(new Option(m, m)); });

  IP.departmentFilter(search.closest('.table-toolbar'), draw);
  search.addEventListener('input', draw);
  status.addEventListener('change', draw);
  method.addEventListener('change', draw);
  tabs.forEach((tab) => tab.addEventListener('click', () => { status.value = tab.dataset.status; draw(); }));
  draw();
});
