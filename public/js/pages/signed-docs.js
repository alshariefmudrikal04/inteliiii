/** BAC Head Secretariat: print the documents the RVP has signed. */
IP.page('bac-signed-docs', () => {
  const $ = (id) => document.getElementById(id);
  const { esc } = IP;
  const KINDS = {
    noa: { tab: 'tabBtnNoa', count: 'tabCountNoa', plural: 'Notices of Award (NOAs)', no: (r) => r.award.noa.noaNo,
      signed: (r) => r.award.noa.signedAt, next: ['NOA_SIGNED', 'noa-delivery.html', 'Record Supplier Conforme →'] },
    po: { tab: 'tabBtnPo', count: 'tabCountPo', plural: 'Purchase Orders (POs)', no: (r) => r.award.po.poNo,
      signed: (r) => r.award.po.issuedAt, next: ['PO_ISSUED', 'notice-to-proceed.html', 'Prepare Notice to Proceed →'] },
    ntp: { tab: 'tabBtnNtp', count: 'tabCountNtp', plural: 'Notices to Proceed (NTPs)', no: (r) => r.award.ntp.ntpNo,
      signed: (r) => r.award.ntp.signedAt, next: null }
  };
  const asked = new URLSearchParams(window.location.search).get('tab');
  let kind = KINDS[asked] ? asked : 'noa';
  let openId = IP.queryId();
  const print = $('btnSdocPrint');
  const next = $('btnSdocNextStep');

  // Release to the supplier is recorded on the NOA delivery screen only.
  $('btnSdocConfirmRelease').style.display = 'none';
  $('sdocReleaseRemarks').closest('.form-group').style.display = 'none';
  $('btnFilterReady').style.display = 'none';
  $('btnFilterAll').className = 'btn btn-sm btn-primary';
  $('sdocPrintBadge').parentElement.style.display = 'none';
  $('sdocActionHeading').textContent = 'Print Signed Document';
  $('sdocActionSub').textContent = 'Print the RVP-signed document for physical release.';
  $('btnSdocPrintLabel').textContent = 'Print Official Signed Document';
  document.querySelector('.page-title-group p').textContent = 'Print official copies of the RVP-signed Notices of Award, Purchase Orders and Notices to Proceed.';
  const lead = $('sdocListSubheading');
  lead.textContent = 'Select a signed document below to preview and print it.';

  const rows = (k) => IP.visibleRequests().filter((r) => r.award && r.award[k] && KINDS[k].signed(r));
  const current = () => rows(kind).find((r) => r.id === openId) || null;

  function draw() {
    const K = KINDS[kind];
    const list = rows(kind);
    if (!list.some((r) => r.id === openId)) openId = list.length ? list[0].id : null;
    Object.entries(KINDS).forEach(([k, info]) => {
      $(info.count).textContent = rows(k).length;
      $(info.tab).classList.toggle('active', k === kind);
    });
    $('sdocListHeading').textContent = `List of RVP-Signed ${K.plural}`;
    $('sdocAllCount').textContent = list.length;
    $('sdocListBody').innerHTML = list.length ? list.map((r) => `
      <tr><td><span class="code-pill">${esc(K.no(r))}</span><div class="item-category">${esc(r.prNo)}</div></td>
        <td><div class="item-name">${esc(IP.title(r))}</div></td>
        <td>${esc(r.award.noa.supplier.name)}</td>
        <td>${esc(IP.date(K.signed(r), true))}</td>
        <td>${IP.statusBadge(r)}</td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm ${r.id === openId ? 'btn-primary' : 'btn-secondary'}" data-open="${r.id}">${r.id === openId ? 'Open' : 'Preview'}</button></td></tr>`).join('')
      : IP.emptyRow(6, 'No signed documents yet.');
    const pr = current();
    $('sdocActivePill').textContent = pr ? K.no(pr) : 'No Document Selected';
    $('sdocPreviewContainer').innerHTML = pr ? IP.docs.card(pr, kind) : '';
    $('sdocSupplierTarget').value = pr ? pr.award.noa.supplier.name : '';
    print.disabled = !pr;
    const step = pr && K.next && pr.status === K.next[0] ? K.next : null;
    next.style.display = step ? '' : 'none';
    if (step) { next.href = `${step[1]}?id=${pr.id}`; next.textContent = step[2]; }
  }

  Object.entries(KINDS).forEach(([k, info]) => $(info.tab).addEventListener('click', () => { kind = k; openId = null; draw(); }));
  $('sdocListBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) { openId = Number(b.dataset.open); draw(); }
  });
  print.addEventListener('click', () => { const pr = current(); if (pr) IP.docs.print(IP.docs.card(pr, kind)); });

  IP.departmentFilter(document.querySelector('.header-action-group') || document.querySelector('.page-header-row'), () => { openId = null; draw(); });
  draw();
});
