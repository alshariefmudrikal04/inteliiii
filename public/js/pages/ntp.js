/** BAC Head Secretariat: prepare, print and endorse the Notice to Proceed. */
IP.page('step14', () => {
  const $ = (id) => document.getElementById(id);
  const { money } = IP;
  const selector = $('ntpCaseSelector');
  const form = $('step14NtpForm');
  const submit = form.querySelector('button[type="submit"]');
  const headerSubmit = $('btnIssueNtp');
  const map = IP.fields({
    date: 'ntpDate', rep_name: 'ntpRepName', salutation: 'ntpSalutation', address: 'ntpAddress', scope: 'ntpProjectScope',
    schedule: 'ntpSchedule', signatory: 'ntpSignatory', ack_date: 'ntpAckDate', ack_rep_name: 'ntpAckRepName',
    endorse_to: 'ntpEndorseTo', endorse_date: 'ntpEndorseDate', endorse_remarks: 'ntpEndorseRemarks'
  });
  const defaults = { endorse_to: 'PAOLO JOHANN C. PEREZ – Regional Vice President (ORVP)', endorse_remarks: $('ntpEndorseRemarks').value };
  let current = null;
  let editing = false;

  ['ntpPoRef', 'ntpMode', 'ntpSupplier'].forEach((id) => { $(id).readOnly = true; });
  $('ntpBudgetUnlockedBanner').style.display = 'none';
  $('signedNtpsPanel').style.display = 'none';

  const cases = () => IP.visibleRequests().filter((r) => r.award && r.award.po && r.award.po.issuedAt);

  function draft() {
    if (!editing) return IP.docs.saved(current, 'ntp') || { supplier: {}, details: {} };
    return { ntpNo: $('ntpNumber').value.trim(), poNo: current.award.po.poNo, supplier: current.award.noa.supplier, details: map.read() };
  }

  const refresh = () => { if (current) IP.docs.fill($('ntpDocumentPreview'), current, 'ntp', draft()); };

  function show(pr) {
    current = pr;
    editing = IP.can(pr, 'generate_ntp');
    form.style.display = pr ? '' : 'none';
    const ntp = pr && pr.award.ntp;
    if (pr) {
      const { noa, po } = pr.award;
      map.fill(ntp ? ntp.details : {
        date: IP.longDate(), rep_name: noa.details.rep_name, salutation: noa.details.salutation, address: noa.details.address,
        scope: IP.title(pr), signatory: noa.details.signatory, endorse_date: IP.longDate(), ...defaults
      });
      $('ntpNumber').value = ntp ? ntp.ntpNo : '';
      $('ntpNumber').placeholder = `e.g. NTP-${IP.today().slice(0, 4)}-001`;
      $('ntpPoRef').value = `${po.poNo} • ${money(po.amount)}`;
      $('ntpMode').value = pr.mode;
      $('ntpSupplier').value = noa.supplier.name;
      [...form.querySelectorAll('input, textarea, select')].forEach((i) => { i.disabled = !editing; });
      $('ntpEndorseConfirm').checked = !editing;
      $('ntpPrintStatusBadge').textContent = editing ? 'Not Yet Printed' : 'Printed & Endorsed';
      $('ntpPrintStatusBadge').className = `badge ${editing ? 'badge-warning' : 'badge-success'}`;
      refresh();
    }
    $('finalStatusBadge').innerHTML = pr ? IP.statusBadge(pr) : '<span class="badge badge-neutral">No issued Purchase Order yet</span>';
    [submit, headerSubmit].forEach((b) => { b.disabled = !editing; });
    [$('btnHeaderPrintNtp'), $('btnPrintOfficialNtp')].forEach((b) => { b.disabled = !pr; });
  }

  function log() {
    const done = IP.visibleRequests().filter((r) => r.award && r.award.ntp);
    $('issuedNtpsLogPanel').style.display = done.length ? 'block' : 'none';
    $('issuedNtpsLogBody').innerHTML = done.map((r) => `
      <tr><td><span class="code-pill">${IP.esc(r.award.ntp.ntpNo)}</span><div class="item-category">${IP.esc(r.award.po.poNo)}</div></td>
        <td><div class="item-name">${IP.esc(IP.title(r))}</div><div class="item-category">${IP.esc(r.award.noa.supplier.name)}</div></td>
        <td>${IP.esc(r.award.ntp.details.endorse_to || 'RVP')}</td>
        <td>${IP.statusBadge(r)}<div class="item-category">${IP.esc(IP.date(r.award.ntp.preparedAt, true))}</div></td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm btn-secondary" data-reprint="${r.id}">Reprint NTP</button></td></tr>`).join('');
  }

  function fill(preferred) {
    const rows = cases();
    selector.innerHTML = rows.length
      ? rows.map((r) => `<option value="${r.id}">${IP.esc(r.award.po.poNo)}: ${IP.esc(IP.title(r).slice(0, 40))} (${IP.esc(r.statusLabel)})</option>`).join('')
      : '<option value="">-- No issued Purchase Order --</option>';
    const pick = rows.find((r) => r.id === preferred) || rows.find((r) => r.actions.length) || rows[0] || null;
    if (pick) selector.value = String(pick.id);
    show(pick);
    log();
  }

  selector.addEventListener('change', () => show(cases().find((r) => String(r.id) === selector.value) || null));
  const print = () => {
    if (!current) return;
    IP.docs.print(IP.docs.card(current, 'ntp', draft()));
    $('ntpPrintStatusBadge').textContent = 'Printed';
    $('ntpPrintStatusBadge').className = 'badge badge-success';
  };
  $('btnHeaderPrintNtp').addEventListener('click', print);
  $('btnPrintOfficialNtp').addEventListener('click', print);
  $('issuedNtpsLogBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-reprint]');
    if (b) IP.docs.print(IP.docs.card(IP.data.purchaseRequests.find((r) => String(r.id) === b.dataset.reprint), 'ntp'));
  });
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  function endorse() {
    const pr = current;
    if (!editing || !form.reportValidity()) return;
    IP.busy([submit, headerSubmit], async () => {
      await IP.act(pr, 'ntp', { ntp_no: $('ntpNumber').value.trim(), details: map.read() });
      IP.toast(`${pr.prNo}: Notice to Proceed endorsed to the RVP for signature.`);
      return pr.id;
    }).then((id) => { if (id) fill(id); });
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); endorse(); });
  // The header button is outside the form.
  if (!form.contains(headerSubmit)) headerSubmit.addEventListener('click', (e) => { e.preventDefault(); endorse(); });

  IP.departmentFilter(selector.parentElement, () => fill(current && current.id));
  fill(IP.queryId());
});
