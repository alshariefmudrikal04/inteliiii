/** Role dashboard: cards, action queue, pipeline, tracker and APP lines. */
IP.page('dashboard', (data) => {
  const $ = (id) => document.getElementById(id);
  const role = window.workflowStore.getCurrentRole();
  window.canCreatePr = role.id === 'END_USER';
  let appLines = [];
  let focusTracker = null;

  function draw() {
    const records = IP.visibleRequests();
    const department = IP.selectedDepartment();
    const budget = scopedBudget(department);
    renderRoleDashboard(role, records, budget);
    IP.departmentFilter($('dashHeaderActions'), draw);

    const returned = role.id === 'END_USER' ? records.filter((r) => r.status === 'RETURNED') : [];
    const alertBox = $('dashReturnedPrAlert');
    alertBox.style.display = returned.length ? 'block' : 'none';
    alertBox.innerHTML = returned.length ? `
      <div style="background:var(--color-danger-bg);border:1px solid var(--color-danger-border);border-radius:var(--radius-lg);padding:14px 18px;color:#991B1B;">
        <div style="font-weight:800;font-size:0.92rem;margin-bottom:8px;">Action Required: ${returned.length} Purchase Request${returned.length > 1 ? 's' : ''} Returned for Revision</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${returned.map((r) => {
            const note = IP.returnNote(r);
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;background:#FFFFFF;border:1px solid var(--color-danger-border);border-radius:var(--radius-md);padding:10px 14px;">
                <div>
                  <div style="font-weight:700;color:var(--color-deep-green);font-size:0.85rem;">${IP.esc(IP.ref(r))}: ${IP.esc(IP.title(r))}</div>
                  <div style="font-size:0.8rem;color:#991B1B;margin-top:2px;"><strong>Remarks (${IP.esc(note ? note.actorRole : '')}):</strong> “${IP.esc(note ? note.remarks : '')}”</div>
                </div>
                <a href="pages/procurement-request.html?id=${r.id}" class="btn btn-sm btn-danger">Review &amp; Revise PR →</a>
              </div>`;
          }).join('')}
        </div>
      </div>` : '';

    $('dashWorkflowsTableBody').innerHTML = records.length ? records.map((r) => {
      const page = IP.workPage(r);
      const note = r.status === 'RETURNED' ? IP.returnNote(r) : null;
      return `
        <tr>
          <td><span class="code-pill">${IP.esc(IP.ref(r))}</span></td>
          <td><div class="item-name">${IP.esc(IP.title(r))}</div><div class="item-category">${IP.esc(r.department.name)}</div></td>
          <td><span class="badge badge-neutral">${IP.esc(r.mode)}</span></td>
          <td class="amount-cell text-deep">${IP.money(r.total)}</td>
          <td>
            <div style="font-weight:700;color:var(--color-brand-green);font-size:0.85rem;">${IP.esc(r.statusLabel)}</div>
            <div style="font-size:0.75rem;color:var(--color-text-muted);">${IP.esc(IP.roleTitle(r.currentStepRole))}</div>
          </td>
          <td>${IP.statusBadge(r)}${note ? `<div style="font-size:0.72rem;color:var(--color-danger);margin-top:4px;max-width:220px;"><strong>Remarks:</strong> ${IP.esc(note.remarks)}</div>` : ''}</td>
          <td style="text-align:right;white-space:nowrap;">
            ${page ? `<a href="pages/${page}" class="btn btn-sm btn-accent" style="margin-right:6px;">Open</a>` : ''}
            <button type="button" class="btn btn-sm btn-primary" data-track="${r.id}">Track Process</button>
          </td>
        </tr>`;
    }).join('') : IP.emptyRow(7, 'No procurement cases yet.');

    focusTracker = IP.tracker(records, 'pages/', IP.queryId());
    setAppLines(appLines.filter((l) => department === null || l.department.id === department), budget);
  }

  function scopedBudget(department) {
    if (department === null) return data.budget;
    const unit = data.budget.departments.find((d) => d.id === department);
    return unit
      ? { allocated: unit.allocated, remaining: unit.remaining, lines: unit.lines, departments: [unit] }
      : { allocated: '0.00', remaining: '0.00', lines: 0, departments: [] };
  }

  $('dashWorkflowsTableBody').addEventListener('click', (e) => {
    const button = e.target.closest('[data-track]');
    if (!button || !focusTracker) return;
    focusTracker(button.dataset.track);
    $('workflowTrackerSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  draw();
  IP.busy(null, async () => {
    appLines = (await IP.api('GET', 'api/app-lines')).data;
    draw();
  });
});
