/**
 * RVP wet-ink signature confirmations for the NOA, PO and NTP. The page says which
 * with <script data-kind="noa|po|ntp">.
 */
(function () {
  const kind = document.currentScript.dataset.kind;
  const K = {
    noa: { prefix: 'Noa', page: 'orvp-noa-approval', action: 'confirm_noa', path: 'noa/confirm-signature', no: (d) => d.noaNo },
    po: { prefix: 'Po', page: 'orvp-po-approval', action: 'confirm_po', path: 'po/confirm-signature', no: (d) => d.poNo },
    ntp: { prefix: 'Ntp', page: 'orvp-ntp-approval', action: 'confirm_ntp', path: 'ntp/confirm-signature', no: (d) => d.ntpNo }
  }[kind];

  IP.page(K.page, () => {
    const $ = (id) => document.getElementById(id);
    const { esc, money } = IP;
    const P = K.prefix;
    const body = $(`orvp${P}QueueBody`);
    const content = $(`${kind}DossierContent`);
    const button = $(`btnApprove${P}`);
    const remarks = $(`orvp${P}Remarks`);
    const defaultRemarks = remarks.value;
    let showAll = false;
    let openId = IP.queryId();

    button.textContent = 'Confirm Wet-Ink Signature';
    const print = button.parentElement.querySelector('button[onclick="window.print()"]') || document.querySelector('button[onclick="window.print()"]');
    if (print) print.removeAttribute('onclick');

    const withDocument = () => IP.visibleRequests().filter((r) => r.award && r.award[kind]);
    const waiting = () => withDocument().filter((r) => IP.can(r, K.action));
    const current = () => withDocument().find((r) => r.id === openId) || null;

    // What the PO signature takes off each APP line.
    const deduction = (pr) => {
      const issued = !!pr.award.po.issuedAt;
      return `
      <div style="margin:0 0 14px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid #FDE68A;background:#FFFBEB;font-size:0.82rem;">
        <strong>${issued ? 'PO Issued — budget deducted' : 'Confirming this signature issues the PO and deducts the budget'}: ${money(pr.award.po.amount)}</strong>
        <div style="margin-top:6px;">Funds verified: ${esc(IP.date(pr.award.po.fundsVerifiedAt, true))} • FMS Head sign-off logged: ${esc(IP.date(pr.award.po.fmsLoggedAt, true))}${pr.award.po.fmsLoggedBy ? ` by ${esc(pr.award.po.fmsLoggedBy)}` : ''}</div>
        ${pr.award.po.items.map((item) => {
          const line = pr.lines.find((l) => l.id === item.prLineId);
          return `<div style="margin-top:4px;">${esc(item.description)}: ${money(item.total)}${issued ? `; remaining now ${money(line.appRemaining)}` : `; APP remaining ${money(line.appRemaining)} → ${money(Number(line.appRemaining) - Number(item.total))}`}</div>`;
        }).join('')}
      </div>`;
    };

    function draw() {
      const rows = showAll ? withDocument() : waiting();
      if (!rows.some((r) => r.id === openId)) openId = rows.length ? rows[0].id : null;
      $(`orvp${P}PendingCount`).textContent = waiting().length;
      $(`orvp${P}AllCount`).textContent = withDocument().length;
      [[`btn${P}TabPending`, !showAll], [`btn${P}TabAll`, showAll]].forEach(([id, on]) => {
        $(id).className = `btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}`;
      });
      body.innerHTML = rows.length ? rows.map((r) => `
        <tr><td><span class="code-pill">${esc(K.no(r.award[kind]))}</span><div class="item-category">${esc(r.prNo)}</div></td>
          <td><div class="item-name">${esc(IP.title(r))}</div><div class="item-category">${esc(r.department.name)}</div></td>
          <td>${esc(r.award.noa.supplier.name)}</td>
          <td class="amount-cell text-deep">${money((r.award.po || r.award.noa).amount)}</td>
          <td>${IP.statusBadge(r)}</td>
          <td style="text-align:right;"><button type="button" class="btn btn-sm ${r.id === openId ? 'btn-primary' : 'btn-secondary'}" data-open="${r.id}">${r.id === openId ? 'Open' : 'Review →'}</button></td></tr>`).join('')
        : IP.emptyRow(6, showAll ? 'No documents yet.' : 'Nothing is waiting for your signature.');

      const pr = current();
      $(`orvp${P}ActivePill`).textContent = pr ? K.no(pr.award[kind]) : `No ${kind.toUpperCase()} Selected`;
      content.innerHTML = pr
        ? `${kind === 'po' ? deduction(pr) : ''}${IP.docs.card(pr, kind)}`
        : '<p class="text-muted" style="padding:28px 0;text-align:center;">Select a document from the list.</p>';
      button.disabled = !IP.can(pr, K.action);
      if (print) print.disabled = !pr;
    }

    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-open]');
      if (!b) return;
      openId = Number(b.dataset.open);
      remarks.value = defaultRemarks;
      draw();
    });
    $(`btn${P}TabPending`).addEventListener('click', () => { showAll = false; draw(); });
    $(`btn${P}TabAll`).addEventListener('click', () => { showAll = true; draw(); });
    if (print) print.addEventListener('click', () => { const pr = current(); if (pr) IP.docs.print(IP.docs.card(pr, kind)); });
    $(`orvp${P}ActionForm`).addEventListener('submit', (e) => e.preventDefault());

    button.addEventListener('click', () => {
      const pr = current();
      if (!IP.can(pr, K.action)) return;
      if (!remarks.value.trim()) { remarks.reportValidity(); return; }
      const warning = kind === 'po' ? `\n\nThis issues the PO and deducts ${money(pr.award.po.amount)} from the budget.` : '';
      if (!window.confirm(`Confirm that the ${IP.docs.title(kind)} ${K.no(pr.award[kind])} has your wet-ink signature?${warning}`)) return;
      IP.busy(button, async () => {
        await IP.act(pr, K.path, { remarks: remarks.value.trim() });
        IP.toast(`${pr.prNo}: signature confirmed.${kind === 'po' ? ' PO Issued.' : kind === 'ntp' ? ' Procurement Completed.' : ''}`);
        return true;
      }).then((done) => { if (done) { openId = null; draw(); } });
    });

    IP.departmentFilter(document.querySelector('.header-action-group') || document.querySelector('.page-header-row'), () => { openId = null; draw(); });
    draw();
  });
})();
