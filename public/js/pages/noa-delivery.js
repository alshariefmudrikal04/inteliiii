/** BAC Head Secretariat: deliver the signed NOA and record the supplier's conforme. */
IP.page('step12', () => {
  const $ = (id) => document.getElementById(id);
  const { money } = IP;
  const selector = $('noaDeliverySelector');
  const submit = $('btnEndorseNoaToBacSec');
  const conforme = $('chkSupplierConforme');
  let current = null;

  // PhilGEPS posting and the second endorsement tick belong to the old flow, not this step.
  IP.hideField('chkEndorseCopy');
  $('chkEndorseCopy').required = false;
  IP.hideField('noaPhilgepsPostingRef');
  $('noaPhilgepsBadge').style.display = 'none';
  const side = $('noaPhilgepsConditionBox').closest('.upload-instructions-card').parentElement;
  side.style.display = 'none';
  side.parentElement.style.gridTemplateColumns = '1fr';
  const header = document.querySelector('.page-title-group');
  header.querySelector('.badge-success').textContent = 'NOA Delivery';
  header.querySelector('.text-muted strong').textContent = 'BAC Head Secretariat';
  header.querySelector('h1').textContent = 'Notice of Award (NOA) Delivery & Supplier Conforme';
  header.querySelector('p').textContent = 'Deliver the signed Notice of Award to the winning supplier and record the signed Conforme to unlock the Purchase Order.';
  conforme.required = false;
  conforme.parentElement.querySelector('span').textContent = 'Supplier received the NOA and signed the Conforme (sets NOA Confirmed by Supplier)';
  submit.textContent = 'Set NOA Confirmed by Supplier';
  $('noaFileInput').previousElementSibling.textContent = 'Attach Stamped Receiving Copy (optional)';
  $('noaDeliveryDate').max = IP.today();

  const cases = () => IP.visibleRequests().filter((r) => r.award && r.award.noa && r.award.noa.signedAt);

  function show(pr) {
    current = pr;
    const noa = pr && pr.award.noa;
    const editing = IP.can(pr, 'confirm_supplier');
    $('deliveryNoaNumber').value = noa ? noa.noaNo : '';
    $('deliverySupplier').value = noa ? noa.supplier.name : '';
    $('deliveryAmount').value = noa ? money(noa.amount) : '';
    $('noaDeliveryDate').value = noa ? noa.deliveredOn || IP.today() : '';
    conforme.checked = !!(noa && noa.confirmedAt);
    [$('noaDeliveryDate'), conforme, $('noaFileInput')].forEach((i) => { i.disabled = !editing; });
    submit.disabled = !editing;
    $('noaFileInput').value = '';
    $('noaSummaryBadge').innerHTML = pr ? `${IP.statusBadge(pr)} <button type="button" class="btn btn-sm btn-secondary" data-print>Print Signed NOA</button>` : '';
    $('noaFileFeedback').innerHTML = noa && noa.receivingCopy ? '<button type="button" class="btn btn-sm btn-secondary" data-copy>View receiving copy</button>' : '';
  }

  function fill(preferred) {
    const rows = cases();
    selector.innerHTML = rows.length
      ? rows.map((r) => `<option value="${r.id}">${IP.esc(IP.ref(r))}: ${IP.esc(IP.title(r).slice(0, 40))} (${IP.esc(r.statusLabel)})</option>`).join('')
      : '<option value="">-- No signed NOA yet --</option>';
    const pick = rows.find((r) => r.id === preferred) || rows.find((r) => r.actions.length) || rows[0] || null;
    if (pick) selector.value = String(pick.id);
    show(pick);
  }

  selector.addEventListener('change', () => show(cases().find((r) => String(r.id) === selector.value) || null));
  document.querySelector('.page-container').addEventListener('click', (e) => {
    if (e.target.closest('[data-print]')) IP.docs.print(IP.docs.card(current, 'noa'));
    if (e.target.closest('[data-copy]')) IP.preview(current.award.noa.receivingCopy);
  });

  // The submit button sits in the page header, outside the form.
  const confirmDelivery = (e) => {
    e.preventDefault();
    const pr = current;
    if (!IP.can(pr, 'confirm_supplier')) return;
    if (!$('noaDeliveryDate').value || !conforme.checked) {
      IP.toast('Enter the delivery date and confirm that the supplier signed the Conforme.', true);
      return;
    }
    const body = new FormData();
    body.append('delivered_on', $('noaDeliveryDate').value);
    body.append('conforme', '1');
    if ($('noaFileInput').files[0]) body.append('receiving_copy', $('noaFileInput').files[0]);
    IP.busy(submit, async () => {
      await IP.act(pr, 'noa/confirm-supplier', body);
      IP.toast(`${pr.prNo}: NOA Confirmed by Supplier. The Purchase Order is unlocked.`);
      return pr.id;
    }).then((id) => { if (id) fill(id); });
  };
  $('noaDeliveryForm').addEventListener('submit', confirmDelivery);
  if (submit.getAttribute('form') !== 'noaDeliveryForm' && !$('noaDeliveryForm').contains(submit)) submit.addEventListener('click', confirmDelivery);

  IP.departmentFilter(selector.parentElement, () => fill(current && current.id));
  fill(IP.queryId());
});
