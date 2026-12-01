/**
 * IntelliProc Dashboard Interactions & Table Data Engine
 * Dynamic table rendering, filtering, search, pagination & modal demo
 * Loaded with the Official FY 2026 Annual Procurement Plan (APP) Dataset
 */

// Official APP FY 2026 Dataset (26 Project Items, Total Estimated Budget: ₱12,192,824.04)
// APP lines come from the server (see setAppLines).
const appData = [];

let filteredData = [...appData];
let currentPage = 1;
const rowsPerPage = 7;

// Render Summary Metrics
function renderMetrics() {
  const totalLines = appData.length;
  const totalBudget = appData.reduce((acc, curr) => acc + curr.budget, 0);
  const totalRequested = appData.reduce((acc, curr) => acc + curr.requested, 0);
  const totalRemaining = totalBudget - totalRequested;

  const appLinesEl = document.getElementById('metricAppLines');
  const budgetEl = document.getElementById('metricTotalBudget');
  const requestedEl = document.getElementById('metricRequested');
  const remainingEl = document.getElementById('metricRemaining');

  if (appLinesEl) appLinesEl.textContent = totalLines.toLocaleString();
  if (budgetEl) budgetEl.textContent = formatCurrency(totalBudget);
  if (requestedEl) requestedEl.textContent = formatCurrency(totalRequested);
  if (remainingEl) remainingEl.textContent = formatCurrency(totalRemaining);
}

// Render Badge by Status
function getStatusBadge(status) {
  switch (status) {
    case 'Available':
      return `<span class="badge badge-success"><span class="status-dot"></span> Available</span>`;
    case 'Partially Requested':
      return `<span class="badge badge-warning"><span class="status-dot"></span> Partially Requested</span>`;
    case 'Fully Utilized':
      return `<span class="badge badge-neutral"><span class="status-dot"></span> Fully Utilized</span>`;
    default:
      return `<span class="badge badge-neutral">${status}</span>`;
  }
}

// Render Table Rows
function renderTable() {
  const tableBody = document.getElementById('appTableBody');
  const emptyState = document.getElementById('tableEmptyState');
  if (!tableBody) return;

  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;
  const pageRows = filteredData.slice(startIndex, endIndex);

  if (filteredData.length === 0) {
    tableBody.innerHTML = '';
    if (emptyState) emptyState.style.display = 'block';
    renderPaginationInfo(0, 0, 0);
    return;
  }

  if (emptyState) emptyState.style.display = 'none';

  tableBody.innerHTML = pageRows.map(item => {
    const isZeroRemaining = item.remaining <= 0;
    return `
      <tr>
        <td>
          <span class="code-pill">${item.code}</span>
        </td>
        <td>
          <div class="item-name">${item.item}</div>
          <div class="item-category">${item.category} • ${item.office}</div>
        </td>
        <td>
          <span style="font-size: 0.82rem; color: #475569; font-weight: 500;">${item.procurementMode}</span>
          <div style="font-size: 0.72rem; color: #94A3B8;">${item.fundSource} • ${item.criteria}</div>
        </td>
        <td class="amount-cell text-deep">
          ${formatCurrency(item.budget)}
        </td>
        <td class="amount-cell" style="color: #64748B;">
          ${formatCurrency(item.requested)}
        </td>
        <td class="amount-cell">
          ${isZeroRemaining
        ? `<span class="budget-alert">₱0.00 (Exhausted)</span>`
        : `<span style="color: var(--color-brand-green); font-weight: 700;">${formatCurrency(item.remaining)}</span>`
      }
        </td>
        <td>
          ${getStatusBadge(item.status)}
        </td>
        <td style="text-align: right;">
          <a href="pages/procurement-request.html?app_id=${item.id}" ${window.canCreatePr ? '' : 'hidden'} class="btn btn-sm ${isZeroRemaining ? 'btn-secondary' : 'btn-accent'}" ${isZeroRemaining ? 'style="opacity: 0.6; pointer-events: none;"' : ''}>
            ${isZeroRemaining ? 'Exhausted' : 'Create PR'}
          </a>
        </td>
      </tr>
    `;
  }).join('');

  renderPaginationInfo(startIndex + 1, Math.min(endIndex, filteredData.length), filteredData.length);
  renderPaginationButtons();
}

// Pagination Controls
function renderPaginationInfo(start, end, total) {
  const infoEl = document.getElementById('paginationInfo');
  if (infoEl) {
    infoEl.textContent = `Showing ${start} to ${end} of ${total} APP lines`;
  }
}

function renderPaginationButtons() {
  const controlsEl = document.getElementById('paginationControls');
  if (!controlsEl) return;

  const totalPages = Math.ceil(filteredData.length / rowsPerPage) || 1;
  let buttonsHtml = '';

  // Prev Button
  buttonsHtml += `
    <button class="page-btn" id="prevPageBtn" ${currentPage === 1 ? 'disabled' : ''} title="Previous Page">
      <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/>
      </svg>
    </button>
  `;

  // Page Numbers
  for (let i = 1; i <= totalPages; i++) {
    buttonsHtml += `
      <button class="page-btn ${currentPage === i ? 'active' : ''}" data-page="${i}">${i}</button>
    `;
  }

  // Next Button
  buttonsHtml += `
    <button class="page-btn" id="nextPageBtn" ${currentPage === totalPages ? 'disabled' : ''} title="Next Page">
      <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
      </svg>
    </button>
  `;

  controlsEl.innerHTML = buttonsHtml;

  // Add click handlers
  controlsEl.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      currentPage = parseInt(btn.getAttribute('data-page'));
      renderTable();
    });
  });

  document.getElementById('prevPageBtn')?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      renderTable();
    }
  });

  document.getElementById('nextPageBtn')?.addEventListener('click', () => {
    if (currentPage < totalPages) {
      currentPage++;
      renderTable();
    }
  });
}

// Filter and Search logic
function applyFilters() {
  const searchInput = document.getElementById('searchAppInput');
  const categoryFilter = document.getElementById('categoryFilter');
  const statusFilter = document.getElementById('statusFilter');

  const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
  const categoryVal = categoryFilter ? categoryFilter.value : '';
  const statusVal = statusFilter ? statusFilter.value : '';

  filteredData = appData.filter(item => {
    const matchSearch =
      item.code.toLowerCase().includes(searchTerm) ||
      item.item.toLowerCase().includes(searchTerm) ||
      item.office.toLowerCase().includes(searchTerm) ||
      item.procurementMode.toLowerCase().includes(searchTerm);

    const matchCategory = !categoryVal || item.category === categoryVal;
    const matchStatus = !statusVal || item.status === statusVal;

    return matchSearch && matchCategory && matchStatus;
  });

  currentPage = 1;
  renderTable();
}

// Replaces the table contents with the server's APP lines and unit balances.
function setAppLines(lines, summary) {
  appData.length = 0;
  lines.forEach(line => {
    const budget = Number(line.ceiling);
    const remaining = Number(line.remaining);
    appData.push({
      id: line.id,
      code: `APP-${String(line.id).padStart(4, '0')}`,
      item: escapeAppText(line.description || line.projectTitle),
      category: escapeAppText(line.projectTitle || 'Uncategorized'),
      office: escapeAppText(line.department.name),
      procurementMode: escapeAppText(line.mode),
      fundSource: escapeAppText(line.fundSource || '—'),
      budget,
      requested: Math.max(0, budget - remaining),
      remaining,
      status: remaining <= 0 ? 'Fully Utilized' : (remaining < budget ? 'Partially Requested' : 'Available')
    });
  });

  const categories = document.getElementById('categoryFilter');
  if (categories) {
    const previous = categories.value;
    const names = [...new Set(appData.map(item => item.category))].sort();
    categories.innerHTML = '<option value="">All Categories</option>' + names.map(n => `<option value="${n}">${n}</option>`).join('');
    categories.value = previous;
    if (categories.selectedIndex < 0) categories.value = '';
  }

  const description = document.querySelector('#dashAppBaselinePanel .panel-title-wrap p');
  if (description) {
    const total = appData.reduce((sum, item) => sum + item.budget, 0);
    description.textContent = `${appData.length} authorized procurement lines • ${formatCurrency(total)} total budget.`;
  }

  renderUnitBudgetSummary(summary);
  applyFilters();
}

function escapeAppText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Render Unit / Section Budget Balances strip inside the Dashboard APP panel
function renderUnitBudgetSummary(summary) {
  const appPanel = document.getElementById('dashAppBaselinePanel');
  if (!appPanel || !summary) return;

  let container = document.getElementById('unitBudgetSummaryStrip');
  if (!container) {
    container = document.createElement('div');
    container.id = 'unitBudgetSummaryStrip';
    container.style.cssText = 'padding: 16px 24px; border-bottom: 1px solid var(--color-border-light); background: #FAFDFB;';
    const panelHeader = appPanel.querySelector('.panel-header');
    if (panelHeader) panelHeader.insertAdjacentElement('afterend', container);
    else appPanel.prepend(container);
  }

  const units = summary.departments.map(d => ({
    office: escapeAppText(d.name),
    allocated: Number(d.allocated),
    remaining: Number(d.remaining),
    deducted: Number(d.allocated) - Number(d.remaining)
  }));
  if (units.length === 0) {
    container.style.display = 'none';
    return;
  }
  container.style.display = 'block';

  const fmt = (typeof formatCurrency === 'function')
    ? formatCurrency
    : (n) => '₱' + (Number(n) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
      <div style="font-size: 0.84rem; font-weight: 800; color: var(--color-deep-green);">
        Unit / Section Budget Balances <span style="font-weight: 500; color: var(--color-text-muted); font-size: 0.76rem;">(Computed by the budget ledger)</span>
      </div>
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="badge badge-info" style="font-size: 0.72rem;">Deducted: <strong>${fmt(Number(summary.allocated) - Number(summary.remaining))}</strong></span>
        <span class="badge badge-success" style="font-size: 0.72rem;">Overall Remaining: <strong>${fmt(summary.remaining)}</strong></span>
      </div>
    </div>
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px;">
      ${units.map(u => {
        const hasDeduction = u.deducted > 0;
        return `
          <div style="padding: 10px 12px; border-radius: var(--radius-md); background: ${hasDeduction ? '#ECFDF5' : '#FFFFFF'}; border: 1px solid ${hasDeduction ? '#6EE7B7' : 'var(--color-border)'};">
            <div style="font-size: 0.76rem; font-weight: 800; color: var(--color-deep-green); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${u.office}">
              ${u.office}
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.71rem; color: var(--color-text-muted);">
              <span>Allocated:</span>
              <strong>${fmt(u.allocated)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.71rem; color: ${hasDeduction ? '#047857' : 'var(--color-text-muted)'};">
              <span>Deducted:</span>
              <strong>${hasDeduction ? '-' + fmt(u.deducted) : '₱0.00'}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.74rem; color: var(--color-deep-green); margin-top: 3px; padding-top: 3px; border-top: 1px dashed var(--color-border-light);">
              <span>Remaining:</span>
              <strong style="color: var(--color-brand-green);">${fmt(u.remaining)}</strong>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// Search and filter controls
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('searchAppInput')?.addEventListener('input', applyFilters);
  document.getElementById('categoryFilter')?.addEventListener('change', applyFilters);
  document.getElementById('statusFilter')?.addEventListener('change', applyFilters);
});
