/**
 * Shared helpers for the server-backed pages (load after main.js).
 * The server decides what each user sees and may do; this only draws it.
 */
(function () {
  const FILTER_KEY = 'intelliproc_department_filter';
  let data = null;

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const money = (value) => formatCurrency(value);

  const date = (iso, withTime) => {
    if (!iso) return '—';
    const options = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' };
    if (withTime) Object.assign(options, { hour: '2-digit', minute: '2-digit' });
    return new Date(iso).toLocaleString('en-US', options);
  };

  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

  const ref = (pr) => pr.prNo || `DRAFT-${pr.id}`;

  const title = (pr) => {
    const first = pr.lines[0];
    const name = first ? (first.description || first.projectTitle || 'APP line') : 'No line items';
    return pr.lines.length > 1 ? `${name} (+${pr.lines.length - 1} more)` : name;
  };

  const badgeClass = (status) => {
    if (status === 'RETURNED' || status === 'FAILED_BIDDING') return 'badge-danger';
    if (status === 'DRAFT') return 'badge-neutral';
    if (['APPROVED_FOR_RFQ', 'NOA_PENDING_GENERATE', 'APPROVED_PENDING_RECON', 'ONGOING_PUBLIC_BIDDING', 'AWARDED_EXTERNAL', 'AOQ_PENDING_BAC', 'NOA_SIGNED', 'NOA_CONFIRMED', 'PO_ISSUED', 'COMPLETED'].includes(status)) return 'badge-success';
    return 'badge-warning';
  };

  const statusBadge = (pr) => `<span class="badge ${badgeClass(pr.status)}">${esc(pr.statusLabel)}</span>`;

  const can = (pr, action) => !!pr && pr.actions.includes(action);

  const returnNote = (pr) => [...pr.approvals].reverse().find((a) => ['RETURNED', 'REJECTED'].includes(a.decision)) || null;

  function toast(message, isError) {
    let box = document.getElementById('ipToast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ipToast';
      box.setAttribute('role', 'status');
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.style.cssText = `position:fixed;right:16px;bottom:16px;z-index:10000;max-width:380px;padding:12px 16px;border-radius:8px;color:#fff;font:600 13px/1.45 sans-serif;white-space:pre-line;background:${isError ? '#991B1B' : '#065F46'};`;
    clearTimeout(box._timer);
    box._timer = setTimeout(() => box.remove(), isError ? 9000 : 5000);
  }

  // JSON or FormData in, JSON out. Throws an Error carrying the server's message.
  async function api(method, path, body) {
    let response;
    try {
      response = await window.IntelliProcApi.request(method, path, body);
    } catch (e) {
      throw new Error('Cannot reach the IntelliProc server. Please try again.');
    }
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 419) {
      window.location.reload();
    }
    if (!response.ok) {
      const details = payload.errors ? Object.values(payload.errors).flat().join('\n') : '';
      const error = new Error(details || payload.message || `The request failed (${response.status}).`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  // Runs a server write while the button is locked. Shows the server message on failure.
  async function busy(button, work) {
    const buttons = [].concat(button || []).filter(Boolean);
    buttons.forEach((b) => { b.disabled = true; });
    try {
      return await work();
    } catch (e) {
      toast(e.message, true);
      return null;
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  function put(pr) {
    const index = data.purchaseRequests.findIndex((r) => r.id === pr.id);
    if (index >= 0) data.purchaseRequests[index] = pr;
    else data.purchaseRequests.unshift(pr);
    window.workflowStore.cacheServerData(data);
  }

  async function act(pr, path, body) {
    const payload = await api('POST', `api/purchase-requests/${pr.id}/${path}`, body);
    put(payload.data);
    return payload.data;
  }

  async function reload() {
    const fresh = await api('GET', 'api/bootstrap');
    Object.assign(data, fresh);
    window.workflowStore.cacheServerData(data);
    return data;
  }

  /* ---------- department filter ---------- */

  const selectedDepartment = () => {
    if (!data || !data.canFilterDepartments) return null;
    let stored = null;
    try { stored = sessionStorage.getItem(FILTER_KEY); } catch (e) { /* ignore */ }
    return data.departments.some((d) => String(d.id) === stored) ? Number(stored) : null;
  };

  const visibleRequests = () => {
    const id = selectedDepartment();
    return data.purchaseRequests.filter((pr) => id === null || pr.department.id === id);
  };

  // Adds the department dropdown to a toolbar. End-Users see their own unit, locked.
  function departmentFilter(host, onChange) {
    if (!host || document.getElementById('ipDepartmentFilter')) return;
    const select = document.createElement('select');
    select.id = 'ipDepartmentFilter';
    select.className = 'filter-select';
    select.setAttribute('aria-label', 'Department');
    if (data.canFilterDepartments) {
      select.innerHTML = '<option value="">All Departments</option>' +
        data.departments.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
      select.value = selectedDepartment() ?? '';
    } else {
      const own = data.user.department;
      select.innerHTML = `<option>${esc(own ? own.name : 'My Department')}</option>`;
      select.disabled = true;
      select.title = 'You can only see your own department.';
    }
    select.addEventListener('change', () => {
      try { sessionStorage.setItem(FILTER_KEY, select.value); } catch (e) { /* ignore */ }
      onChange();
    });
    host.prepend(select);
  }

  /* ---------- files ---------- */

  // The app layout is a fixed-height shell, which would cut printouts to one page.
  const printStyle = document.createElement('style');
  printStyle.textContent = `@media print {
    html, body { height: auto !important; overflow: visible !important; }
    .app-shell, .main-wrapper, .page-container { display: block !important; height: auto !important; min-height: 0 !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; }
    .sidebar, .topbar, #ipToast, #ipDepartmentFilter { display: none !important; }
    .page-container .table-responsive { overflow: visible !important; }
  }`;
  document.head.appendChild(printStyle);

  const fileUrl = (path) => (path.startsWith('blob:') ? path : new URL(`../../${path}`, scriptUrl).href);
  const scriptUrl = document.currentScript.src;

  // Preview in a modal: PDF and images inline; Office files get a download button.
  function preview(file) {
    let modal = document.getElementById('ipPreview');
    if (modal) modal.remove();
    const url = fileUrl(file.url);
    const isImage = /^image\//.test(file.mime || '');
    const isPdf = file.mime === 'application/pdf';
    const body = isImage
      ? `<img src="${esc(url)}" alt="${esc(file.name)}" style="max-width:100%;max-height:70vh;display:block;margin:0 auto;">`
      : isPdf
        ? `<iframe src="${esc(url)}" title="${esc(file.name)}" style="width:100%;height:70vh;border:0;"></iframe>`
        : '<div style="padding:40px;text-align:center;color:var(--color-text-muted);">Preview is not available for this file type. Use the button below to open it.</div>';
    modal = document.createElement('div');
    modal.id = 'ipPreview';
    modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:20px;';
    modal.innerHTML = `
      <div class="card" role="dialog" aria-modal="true" style="width:min(920px,100%);max-height:92vh;overflow:auto;padding:16px 20px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;">
          <strong style="color:var(--color-deep-green);overflow-wrap:anywhere;">${esc(file.name)}</strong>
          <button type="button" class="btn btn-sm btn-secondary" data-close>Close</button>
        </div>
        ${body}
        <div style="margin-top:12px;text-align:right;"><a class="btn btn-sm btn-primary" href="${esc(url)}" target="_blank" rel="noopener">Open / Download File</a></div>
      </div>`;
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-close]')) modal.remove();
    });
    document.body.appendChild(modal);
  }

  const ATTACHMENTS = {
    PPMP: 'PPMP',
    ABC: 'Approved Budget for the Contract (ABC)',
    MATRIX_OF_CANVASS: 'Matrix of Canvass',
    TOR_TS: 'Terms of Reference / Technical Specifications',
    CAF: 'Certificate of Availability of Funds (No Amount)',
    MARKET_SCOPING: 'Market Scoping'
  };

  // The six supporting documents as clickable cards.
  function attachmentGrid(host, pr) {
    if (!host) return;
    host.innerHTML = Object.entries(ATTACHMENTS).map(([type, label], i) => {
      const file = pr && pr.attachments.find((a) => a.type === type);
      return `
        <div style="border:1px solid var(--color-border);border-radius:var(--radius-md);padding:10px 12px;background:${file ? '#F4FAF6' : '#FFFFFF'};">
          <div style="font-size:0.78rem;font-weight:700;color:var(--color-deep-green);">${i + 1}. ${esc(label)}</div>
          <div style="font-size:0.74rem;color:var(--color-text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${file ? esc(file.name) : 'Not attached'}</div>
          ${file ? `<button type="button" class="btn btn-sm btn-secondary" style="margin-top:6px;" data-attachment="${type}">View</button>` : ''}
        </div>`;
    }).join('');
    host.onclick = (e) => {
      const button = e.target.closest('[data-attachment]');
      if (button) preview(pr.attachments.find((a) => a.type === button.dataset.attachment));
    };
  }

  const itemRows = (pr) => pr.lines.map((line, i) => `
    <tr>
      <td style="text-align:center;">${i + 1}</td>
      <td>${esc(line.unit || '—')}</td>
      <td>${esc(line.description || line.projectTitle || '—')}</td>
      <td style="text-align:center;">${esc(Number(line.quantity))}</td>
      <td class="amount-cell" style="text-align:right;">${money(line.unitCost)}</td>
      <td class="amount-cell text-deep" style="text-align:right;">${money(line.amount)}</td>
    </tr>`).join('');

  const history = (pr) => pr.approvals.map((a) => `
    <div style="font-size:0.76rem;padding:6px 0;border-bottom:1px dashed var(--color-border-light);">
      <strong>${esc(a.decision)}</strong> at ${esc(a.stepLabel)} — ${esc(a.actor || '')} (${esc(a.actorRole || '')}), ${esc(date(a.at, true))}
      ${a.remarks ? `<div style="color:var(--color-text-muted);">“${esc(a.remarks)}”</div>` : ''}
    </div>`).join('');

  const emptyRow = (columns, message) => `<tr><td colspan="${columns}" style="text-align:center;color:var(--color-text-muted);padding:24px;">${esc(message)}</td></tr>`;

  /* ---------- where a record is worked on ---------- */

  // File name inside pages/ for the signed-in role, or null when there is nothing to open.
  function workPage(pr) {
    if (!pr.actions.length) return null;
    if (pr.status === 'DRAFT' || pr.status === 'RETURNED') return `procurement-request.html?id=${pr.id}`;
    if (pr.status === 'APPROVED_FOR_RFQ') return `rfq.html?id=${pr.id}`;
    if (pr.status === 'RFQ_PENDING_GSU') return `gsu-desk.html?id=${pr.id}`;
    if (pr.status === 'CANVASSING' || pr.status === 'THREE_DAY_CHECK') return `encode-rfq.html?id=${pr.id}`;
    if (pr.status === 'BID_OPENING') return `bid-opening.html?id=${pr.id}`;
    const desks = {
      PENDING_ADMIN_REC: 'admin-officer.html',
      PENDING_DIVCHIEF_REC: 'head-officer.html',
      PENDING_BUDGET: 'budget-officer.html',
      PENDING_FINAL_DIVCHIEF: 'head-officer.html',
      PENDING_FINAL_RVP: 'orvp-pr-approval.html',
      AOQ_PENDING_BAC: 'bac-review.html',
      AWARDED_PENDING_ENDORSE: 'gsu-desk.html',
      NOA_PENDING_GENERATE: 'bac-sec.html',
      NOA_AWAITING_RVP_SIGN: 'orvp-noa-approval.html',
      NOA_SIGNED: 'noa-delivery.html',
      NOA_CONFIRMED: 'bac-po.html',
      PO_PENDING_FUND_VERIFY: 'budget-officer.html',
      PO_PENDING_FMS_LOG: 'bac-po.html',
      PO_PENDING_RVP: 'orvp-po-approval.html',
      PO_ISSUED: 'notice-to-proceed.html',
      NTP_PENDING_RVP: 'orvp-ntp-approval.html',
      APPROVED_PENDING_RECON: 'budget-officer.html',
      ONGOING_PUBLIC_BIDDING: 'bac-sec.html',
      AWARDED_EXTERNAL: 'bac-sec.html'
    };
    return desks[pr.status] ? `${desks[pr.status]}?id=${pr.id}` : null;
  }

  // Hides a field that belongs to no step in the process document.
  function hideField(id) {
    const field = document.getElementById(id);
    if (!field) return;
    field.required = false;
    (field.closest('.form-group') || field.closest('label') || field).style.display = 'none';
  }

  // Reads and fills a form from a { detailKey: inputId } map.
  const fields = (map) => ({
    read: () => Object.fromEntries(Object.entries(map).map(([key, id]) => {
      const input = document.getElementById(id);
      return [key, input.type === 'checkbox' ? input.checked : (input.value.trim() || null)];
    })),
    fill: (values) => Object.entries(map).forEach(([key, id]) => {
      const input = document.getElementById(id);
      if (input.type === 'checkbox') input.checked = !!values[key];
      else input.value = values[key] ?? '';
    })
  });

  const longDate = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });

  const winningQuotation = (pr) => pr.award && pr.rfq && pr.rfq.quotations
    ? pr.rfq.quotations.find((q) => q.id === pr.award.selectedQuotationId) || null
    : null;

  const roleTitle = (roleId) => (roleId && typeof ROLES !== 'undefined' && ROLES[roleId] ? ROLES[roleId].title : '—');

  // Draws the step-by-step tracker used by the dashboard and the tracker page.
  function renderTracker(pr, pagesPath) {
    const $ = (id) => document.getElementById(id);
    const steps = pr.timeline;
    const index = Math.max(0, steps.findIndex((s) => s.state === 'current'));
    const failed = pr.status === 'FAILED_BIDDING';
    const percent = failed || pr.status === 'COMPLETED' ? 100 : Math.round((index / steps.length) * 100);

    $('trackerSummaryMetrics').innerHTML = `
      <div style="font-size:1.2rem;font-weight:800;color:var(--color-deep-green);">${money(pr.total)}</div>
      <div style="font-size:0.78rem;color:var(--color-text-muted);">${esc(pr.mode)} • ${esc(pr.department.name)}</div>`;
    $('trackerProgressText').textContent = `${ref(pr)} – ${pr.statusLabel}`;
    $('trackerPercentText').textContent = `${percent}% Complete`;
    $('trackerProgressBar').style.width = `${percent}%`;

    const link = workPage(pr);
    $('stepTimelineContainer').innerHTML = steps.map((step) => {
      const done = step.state === 'done';
      const active = step.state === 'current' && !failed;
      const ended = step.state === 'current' && failed;
      const entries = done ? pr.approvals.filter((a) => a.step === step.status) : [];
      const last = entries[entries.length - 1];
      const returned = step.status === 'DRAFT' && pr.status === 'RETURNED';
      return `
        <div class="step-row ${done ? 'completed' : (active || ended ? 'active' : '')}">
          <div class="step-marker">${done ? '✓' : (active || ended ? '●' : '○')}</div>
          <div class="step-content-box">
            <div class="step-header-wrap">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="step-office-badge">${esc(roleTitle(step.role))}</span>
                <h3 style="font-size:0.94rem;font-weight:800;color:var(--color-deep-green);margin:0;">${esc(returned ? 'Returned to End-User' : step.label)}</h3>
              </div>
              <div>${done ? '<span class="badge badge-success">Completed</span>' : ended ? '<span class="badge badge-danger">Workflow Ended</span>' : active ? '<span class="badge badge-warning">Current Step</span>' : '<span class="badge badge-neutral">Pending Queue</span>'}</div>
            </div>
            ${last ? `<p style="font-size:0.81rem;color:var(--color-text-muted);margin:4px 0;line-height:1.45;">${esc(last.decision)} by ${esc(last.actor || '')} • ${esc(date(last.at, true))}${last.remarks ? ` — “${esc(last.remarks)}”` : ''}</p>` : ''}
            ${active && link ? `<div style="text-align:right;border-top:1px solid var(--color-border-light);padding-top:8px;"><a href="${pagesPath}${link}" class="btn btn-sm btn-primary">Take Action Now →</a></div>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  // Fills the case dropdown and tracker; used wherever the tracker markup exists.
  function tracker(records, pagesPath, preferredId) {
    const selector = document.getElementById('trackerSelector');
    if (!selector) return null;
    const draw = () => {
      const pr = records.find((r) => String(r.id) === selector.value);
      if (pr) renderTracker(pr, pagesPath);
    };
    if (!records.length) {
      selector.innerHTML = '<option value="">No procurement cases</option>';
      ['trackerSummaryMetrics', 'trackerPercentText'].forEach((id) => { document.getElementById(id).textContent = ''; });
      document.getElementById('trackerProgressText').textContent = 'No case selected';
      document.getElementById('trackerProgressBar').style.width = '0%';
      document.getElementById('stepTimelineContainer').innerHTML = '<div style="padding:20px;text-align:center;color:var(--color-text-muted);font-size:0.84rem;">Start a procurement case to track its workflow progress here.</div>';
      selector.onchange = null;
    } else {
      selector.innerHTML = records.map((r) => `<option value="${r.id}">${esc(ref(r))}: ${esc(title(r).slice(0, 40))} (${esc(r.statusLabel)})</option>`).join('');
      if (records.some((r) => String(r.id) === String(preferredId))) selector.value = String(preferredId);
      selector.onchange = draw;
      draw();
    }
    return (id) => { selector.value = String(id); draw(); };
  }

  /**
   * An approval desk: a queue table, optionally a case dropdown, and one open case.
   * options: statuses, body (tbody), selector?, columns(pr) -> cells HTML,
   * columnCount, empty, show(pr|null), all? () => whether to list every record.
   * Returns { draw, current() }.
   */
  function desk(options) {
    let openId = queryId();
    const waiting = () => visibleRequests().filter((r) => options.statuses.includes(r.status) && r.actions.length);
    const listed = () => (options.all && options.all() ? visibleRequests() : waiting());
    const current = () => listed().find((r) => r.id === openId) || null;

    function draw() {
      const rows = listed();
      if (!rows.some((r) => r.id === openId)) openId = rows.length ? rows[0].id : null;
      options.body.innerHTML = rows.length ? rows.map((r) => `
        <tr>${options.columns(r)}
          <td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-sm ${r.id === openId ? 'btn-primary' : 'btn-secondary'}" data-open="${r.id}">${r.id === openId ? 'Open' : 'Review →'}</button></td>
        </tr>`).join('') : emptyRow(options.columnCount, options.empty);
      if (options.selector) {
        options.selector.innerHTML = rows.length
          ? rows.map((r) => `<option value="${r.id}">${esc(ref(r))}: ${esc(title(r).slice(0, 40))}</option>`).join('')
          : '<option value="">-- No cases waiting --</option>';
        if (openId) options.selector.value = String(openId);
      }
      options.show(current());
    }

    options.body.addEventListener('click', (e) => {
      const button = e.target.closest('[data-open]');
      if (!button) return;
      openId = Number(button.dataset.open);
      draw();
    });
    if (options.selector) {
      options.selector.addEventListener('change', () => { openId = Number(options.selector.value) || null; draw(); });
    }
    const panel = options.body.closest('.content-panel');
    if (panel) {
      let toolbar = panel.querySelector('.panel-header .table-toolbar');
      if (!toolbar) {
        toolbar = document.createElement('div');
        toolbar.className = 'table-toolbar';
        (panel.querySelector('.panel-header') || panel).appendChild(toolbar);
      }
      departmentFilter(toolbar, draw);
    }
    draw();
    return { draw, current };
  }

  // The usual queue cells: reference, description, office, total, mode.
  const queueCells = (r) => `
    <td><span class="code-pill">${esc(ref(r))}</span></td>
    <td><div class="item-name">${esc(title(r))}</div><div class="item-category">${esc(r.statusLabel)}</div></td>
    <td>${esc(r.department.name)}</td>
    <td class="amount-cell text-deep">${money(r.total)}</td>
    <td><span class="badge badge-neutral">${esc(r.mode)}</span></td>`;

  // The ?id= the page was opened with.
  function queryId() {
    const id = Number(new URLSearchParams(window.location.search).get('id'));
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  /**
   * Page entry point: draws the sidebar and top bar, waits for the server data,
   * then calls init(data).
   */
  function page(activePage, init) {
    document.addEventListener('DOMContentLoaded', async () => {
      renderSidebar(activePage);
      renderTopbar();
      const bootstrap = await window.IntelliProcReady;
      if (!bootstrap) return; // signed out or offline: api-bridge already handled it
      data = bootstrap;
      window.workflowStore.cacheServerData(data);
      init(data);
    });
  }

  window.IP = {
    page, api, act, put, reload, busy, toast, esc, money, date, today, ref, title, statusBadge, badgeClass,
    can, returnNote, departmentFilter, selectedDepartment, visibleRequests, preview, attachmentGrid,
    itemRows, history, emptyRow, ATTACHMENTS, workPage, roleTitle, tracker, queryId, desk, queueCells,
    hideField, fields, longDate, winningQuotation,
    get data() { return data; }
  };
})();
