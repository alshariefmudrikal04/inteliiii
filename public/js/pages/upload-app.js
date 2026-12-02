/** APP Excel upload and registry (BAC Head Secretariat). */
IP.page('upload-app', () => {
  const $ = (id) => document.getElementById(id);
  const dropzone = $('dropzoneBox');
  const fileInput = $('fileInput');
  const preview = $('selectedFilePreview');
  const importBtn = $('simulateUploadBtn');
  const banner = $('importSuccessBanner');
  const history = $('importHistoryTableBody');
  let file = null;

  const report = document.createElement('div');
  report.id = 'appImportReport';
  report.style.cssText = 'display:none;margin-top:14px;font-size:0.8rem;max-height:280px;overflow:auto;';
  preview.insertAdjacentElement('afterend', report);

  // Backup of the registry and its budget ledger as an Excel workbook.
  const backup = document.createElement('button');
  backup.type = 'button';
  backup.className = 'btn btn-secondary';
  backup.textContent = 'Download APP Backup (.xlsx)';
  document.querySelector('.header-action-group').prepend(backup);
  backup.addEventListener('click', () => IP.busy(backup, async () => {
    const response = await window.IntelliProcApi.request('GET', 'api/app-export');
    if (!response.ok) throw new Error('The backup could not be created. Please try again.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = `IntelliProc-APP-backup-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    IP.toast('APP backup downloaded.');
  }));

  const list = (items) => items.map((i) => `<li>${IP.esc(i.row ? `Row ${i.row}: ` : '')}${IP.esc(i.message ?? i)}</li>`).join('');

  function showReport(r) {
    const errors = r.errors || [];
    const warnings = r.warnings || [];
    const units = {};
    (r.lines || []).forEach((l) => { units[l.department] = (units[l.department] || 0) + 1; });
    report.style.display = 'block';
    report.innerHTML = `
      <div style="font-weight:700;color:var(--color-deep-green);">FY ${IP.esc(r.fiscal_year || '—')}: ${(r.lines || []).length} lines • ${IP.money(r.total)}</div>
      <div style="color:var(--color-text-muted);">${Object.entries(units).map(([name, n]) => `${IP.esc(name)} (${n})`).join(' • ')}</div>
      ${errors.length ? `<div style="color:var(--color-danger);margin-top:8px;"><strong>Fix these before importing:</strong><ul style="margin:4px 0 0 18px;">${list(errors)}</ul></div>` : ''}
      ${warnings.length ? `<div style="color:#92400E;margin-top:8px;"><strong>Warnings:</strong><ul style="margin:4px 0 0 18px;">${list(warnings)}</ul></div>` : ''}
      ${r.already_imported ? '<div style="margin-top:8px;font-weight:700;">This file is already imported. Importing again changes nothing.</div>' : ''}`;
  }

  const form = () => {
    const body = new FormData();
    body.append('file', file);
    return body;
  };

  function reset() {
    file = null;
    fileInput.value = '';
    preview.classList.remove('active');
    report.style.display = 'none';
  }

  async function choose(next) {
    file = next;
    banner.style.display = 'none';
    report.style.display = 'none';
    $('previewFileName').textContent = file.name;
    $('previewFileSize').textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB • Checking…`;
    preview.classList.add('active');
    importBtn.disabled = true;
    try {
      const { report: result } = await IP.api('POST', 'api/app-imports/preview', form());
      showReport(result);
      importBtn.disabled = (result.errors || []).length > 0;
      $('previewFileSize').textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB • ${importBtn.disabled ? 'Has errors' : 'Ready to import'}`;
    } catch (e) {
      $('previewFileSize').textContent = 'Not accepted';
      IP.toast(e.message, true);
    }
  }

  async function loadHistory() {
    const { data } = await IP.api('GET', 'api/app-imports');
    history.innerHTML = data.length ? data.map((i) => `
      <tr>
        <td><div style="font-weight:600;">${IP.esc(IP.date(i.uploadedAt, true))}</div><div style="font-size:0.75rem;color:var(--color-text-muted);">FY ${i.fiscalYear}</div></td>
        <td><div style="display:flex;align-items:center;gap:8px;"><span class="file-excel-icon" style="width:24px;height:24px;font-size:0.65rem;">XLS</span><span class="font-semibold text-deep">${IP.esc(i.file)}</span></div></td>
        <td><div class="font-semibold">${IP.esc(i.uploadedBy || '—')}</div></td>
        <td class="amount-cell">${i.lines} Lines</td>
        <td class="amount-cell text-deep">${IP.money(i.total)}</td>
        <td><span class="badge badge-success">Verified &amp; Active</span></td>
        <td style="text-align:right;"><a href="dashboard.html" class="btn btn-sm btn-secondary">View Lines</a></td>
      </tr>`).join('') : IP.emptyRow(7, 'No APP has been imported yet.');
  }

  $('browseFilesBtn').addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
  dropzone.addEventListener('click', (e) => { if (e.target !== fileInput) fileInput.click(); });
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((name) => dropzone.addEventListener(name, (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.toggle('drag-active', name === 'dragenter' || name === 'dragover');
  }));
  dropzone.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) choose(e.dataTransfer.files[0]); });
  fileInput.addEventListener('change', () => { if (fileInput.files.length) choose(fileInput.files[0]); });
  $('removeFileBtn').addEventListener('click', (e) => { e.stopPropagation(); reset(); });

  importBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!file) return;
    importBtn.textContent = 'Importing…';
    IP.busy(importBtn, async () => {
      try {
        const result = await IP.api('POST', 'api/app-imports', form());
        banner.querySelector('.notification-banner-content div').innerHTML =
          `<strong>${result.created ? 'Import Successful:' : 'No Change:'}</strong> ${IP.esc(result.message)} <span class="font-semibold">${IP.esc(file.name)}</span> — total ${IP.money(result.report.total)}.`;
        banner.style.display = 'flex';
        reset();
        await loadHistory();
        banner.scrollIntoView({ behavior: 'smooth' });
      } catch (error) {
        if (error.payload && error.payload.report) showReport(error.payload.report);
        throw error;
      }
    }).finally(() => { importBtn.textContent = 'Import APP'; });
  });

  $('refreshHistoryBtn').addEventListener('click', (e) => IP.busy(e.currentTarget, async () => {
    await loadHistory();
    IP.toast('Import history is up to date.');
  }));

  IP.busy(null, loadHistory);
});
