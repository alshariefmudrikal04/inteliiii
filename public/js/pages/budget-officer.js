/** Budget Officer: expense coding of endorsed PRs. */
IP.page('budget-officer', (data) => {
  const $ = (id) => document.getElementById(id);
  const { esc, money } = IP;
  const submit = $('boSubmitBtn');
  const fields = ['boExpenseCode', 'boChargeTo', 'boBudgetLimit', 'boCertConfirmed'].map($);
  // Fund source comes from the APP and the purpose from the End-User.
  $('boCobTrust').readOnly = true;
  $('boOfficialPurpose').readOnly = true;
  $('boOfficialPurpose').required = false;
  $('boOfficialPurpose').placeholder = 'No purpose entered by the End-User';

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn-danger';
  back.style.cssText = 'width:100%;margin-top:10px;';
  back.textContent = 'Return PR to End-User with Remarks';
  const note = document.createElement('textarea');
  note.className = 'form-input';
  note.rows = 2;
  note.placeholder = 'Remarks (required only when returning the PR)';
  note.setAttribute('aria-label', 'Return remarks');
  note.style.marginTop = '12px';
  submit.insertAdjacentElement('afterend', note);
  note.insertAdjacentElement('afterend', back);
  let shown = null;

  function checkLimit(pr) {
    const limit = parseFloat($('boBudgetLimit').value) || 0;
    const short = pr ? pr.lines.filter((l) => Number(l.amount) > Number(l.appRemaining)) : [];
    const text = $('boLimitCheckText');
    if (!pr) { text.textContent = 'No case selected'; text.style.color = 'var(--color-text-muted)'; return; }
    if (short.length) {
      text.textContent = short.map((l) => `${l.description}: ${money(l.amount)} exceeds remaining ${money(l.appRemaining)}`).join('; ');
      text.style.color = 'var(--color-danger)';
    } else if (limit && Number(pr.total) > limit) {
      text.textContent = `PR total exceeds the entered budget limit by ${money(Number(pr.total) - limit)}`;
      text.style.color = 'var(--color-danger)';
    } else {
      text.textContent = `Every line is within its APP remaining budget (${pr.lines.map((l) => money(l.appRemaining)).join(', ')})`;
      text.style.color = 'var(--color-brand-green)';
    }
  }

  function show(pr) {
    const changed = !pr || pr.id !== shown;
    shown = pr ? pr.id : null;
    const set = (id, value) => { $(id).textContent = value || '—'; };
    set('sumCaseId', pr && IP.ref(pr));
    set('sumPrDate', pr && IP.date(pr.submittedAt));
    set('sumAppCode', pr && pr.lines.map((l) => l.projectTitle).filter(Boolean).join(', '));
    set('sumOffice', pr && pr.department.name);
    set('sumDivision', pr && pr.division);
    set('sumMethod', pr && pr.mode);
    $('sumItemCountPill').textContent = `${pr ? pr.lines.length : 0} Items`;
    $('sumItemsTableBody').innerHTML = pr ? IP.itemRows(pr) : IP.emptyRow(6, 'No case selected.');
    $('sumAbc').textContent = money(pr ? pr.total : 0);
    const high = pr && pr.route === 'GTE200K';
    set('sumRouting', pr && (high ? '₱200,000.00 and above: RVP gives final approval' : 'Below ₱200,000.00: Division Chief gives final approval'));
    set('sumSigPrepared', pr && pr.createdBy);
    set('sumSigRecommending', pr && (high ? 'Florencio R. Luyao Jr.' : 'Pilar T. Aizon'));
    set('sumSigApproved', pr && (high ? 'Paolo Johann C. Perez' : 'Florencio R. Luyao Jr.'));
    $('sumDocsCountPill').textContent = `${pr ? pr.attachments.length : 0} / 6 Attached`;
    IP.attachmentGrid($('sumAttachmentsGrid'), pr);
    $('boSignatoryRulePill').textContent = pr ? (high ? '₱200,000.00 Above' : 'Below ₱200,000.00') : '₱200k Rule';
    $('boFormStateBadge').textContent = pr ? 'Ready for Coding' : 'No case waiting';
    if (changed) {
      $('budgetCodingForm').reset();
      note.value = '';
    }
    $('boCobTrust').value = pr ? pr.cobTrust || '' : '';
    $('boOfficialPurpose').value = pr ? pr.purpose || '' : '';
    [...fields, note, submit, back].forEach((el) => { el.disabled = !pr; });
    submit.textContent = high ? 'Save Budget Coding & Endorse to RVP' : 'Save Budget Coding & Endorse to Division Chief';
    checkLimit(pr);
  }

  const desk = IP.desk({
    statuses: ['PENDING_BUDGET'], body: $('boQueueTableBody'), columns: IP.queueCells, columnCount: 6,
    empty: 'No endorsed Purchase Requests are waiting for budget coding.', show
  });

  $('boBudgetLimit').addEventListener('input', () => checkLimit(desk.current()));

  $('budgetCodingForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const pr = desk.current();
    if (!pr) return;
    IP.busy([submit, back], async () => {
      const result = await IP.act(pr, 'encode-budget', {
        expense_code: $('boExpenseCode').value.trim(),
        charge_to: $('boChargeTo').value.trim() || null,
        budget_limit: $('boBudgetLimit').value || null
      });
      IP.toast(`${IP.ref(result)}: ${result.statusLabel}.`);
    }).then(desk.draw);
  });

  back.addEventListener('click', () => {
    const pr = desk.current();
    if (!pr) return;
    if (!note.value.trim()) { note.focus(); IP.toast('Enter your remarks to return this PR.', true); return; }
    IP.busy([submit, back], async () => {
      const result = await IP.act(pr, 'return', { remarks: note.value.trim() });
      IP.toast(`${IP.ref(result)} returned to the End-User.`);
    }).then(desk.draw);
  });
});
