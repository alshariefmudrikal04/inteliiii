/** Step-by-step tracker for one case, with its audit trail from the server. */
IP.page('workflow-tracker', () => {
  const selector = document.getElementById('trackerSelector');
  const timeline = document.getElementById('stepTimelineContainer');
  const panel = document.createElement('div');
  panel.className = 'content-panel';
  panel.style.marginTop = '24px';
  panel.innerHTML = `
    <div class="panel-header"><div class="panel-title-wrap">
      <h3>Audit Trail</h3>
      <p>Every status change for the selected case, recorded by the system.</p>
    </div></div>
    <div class="table-responsive"><table class="custom-table">
      <thead><tr><th>When</th><th>By</th><th>Action</th><th>Status Change</th><th>Remarks</th></tr></thead>
      <tbody id="trackerAuditBody"></tbody>
    </table></div>`;
  timeline.insertAdjacentElement('afterend', panel);
  const body = panel.querySelector('#trackerAuditBody');
  let shown = null;

  async function loadAudit() {
    const id = selector.value;
    if (!id || id === shown) return;
    shown = id;
    body.innerHTML = IP.emptyRow(5, 'Loading…');
    try {
      const payload = await IP.api('GET', `api/purchase-requests/${id}/audit`);
      if (selector.value !== id) return;
      body.innerHTML = payload.data.length ? payload.data.map((row) => `
        <tr><td style="white-space:nowrap;">${IP.esc(IP.date(row.at, true))}</td>
          <td><div class="item-name">${IP.esc(row.actor || 'System')}</div><div class="item-category">${IP.esc(row.actorRole || '')}</div></td>
          <td>${IP.esc((row.action || '').replace(/_/g, ' '))}</td>
          <td>${IP.esc(row.fromLabel || '—')} → <strong>${IP.esc(row.toLabel || '—')}</strong></td>
          <td>${IP.esc(row.remarks || row.detail || '')}</td></tr>`).join('') : IP.emptyRow(5, 'No recorded changes yet.');
    } catch (e) {
      body.innerHTML = IP.emptyRow(5, 'The audit trail could not be loaded.');
    }
  }

  const draw = () => {
    IP.tracker(IP.visibleRequests(), '', IP.queryId());
    shown = null;
    loadAudit();
  };
  selector.addEventListener('change', () => { shown = null; loadAudit(); });
  IP.departmentFilter(selector.parentElement, draw);
  draw();
});
