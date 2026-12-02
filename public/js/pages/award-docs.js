/**
 * The printable Notice of Award, Purchase Order and Notice to Proceed, worded
 * after the PRO IX sample files. Used for previews and for printing.
 * Amounts shown for a saved document always come from the server.
 */
(function () {
  const { esc, money } = IP;
  const BLANK = '______________';
  const v = (value) => esc(value || BLANK);

  const SIGNATORIES = {
    'PAOLO JOHANN C. PEREZ': 'Regional Vice President',
    'DR. ROSSANA P. PARAGUYA': 'Acting Regional Vice President',
    'MARIA JOY A. FABELLA': 'Officer-In-Charge, Concurrent MSD Chief'
  };

  const CONDITIONS = [
    'The agency shall impose penalty in an amount equivalent to 1/10 of 1 percent of the total value of undelivered order for each day of the delay as liquidated damages.',
    'Render your bills in triplicate copies including the original.',
    'If the date of receipt of the P.O. by the dealer is not indicated, it shall be deemed received on the 10th working day from the date of the approval of the P.O.',
    'The winning bidder/supplier shall pay taxes in full and on time, and that failure to do so will entitle the procuring entity to suspend payment of the items delivered.',
    'For imported items, IMPORTANT DOCUMENTS specially showing the condition, serial numbers of the equipment purchased, and tax receipts, should be submitted by the supplier.',
    'In case of return, all expenses shall be shouldered by the supplier to and from (freight &amp; other incidental expenses).',
    'No cancellation is allowed upon serving of P.O.',
    'The winning bidder/supplier agrees that additional contract documents or information prescribed by the GPPB that are subsequently required for submission after the contract execution, such as the Notice to Proceed, Variation Orders, and Warranty Security, shall likewise form part of the PO/JO Contract.',
    'The contracting parties undertake to comply to Office Order No. 0018-2015 entitled &quot;Reiteration of PhilHealth No Gift Policy (Revision 1)&quot; which is deemed incorporated into this Contract. No PhilHealth personnel shall solicit, demand, or accept, directly or indirectly, any gift from any person, group, association, or juridical entity, whether from the public or private sector, at anytime, on or off the work premises where such gift is given in the course of official duties or in connection with any transaction which may affect the functions of their office or influence the actions or directors or employees, or create the appearance of a conflict of interest.'
  ];

  // Same wording as the server; used only for previews of unsaved documents.
  function words(amount) {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const spell = (n) => {
      const parts = [];
      [[1e12, 'Trillion'], [1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']].forEach(([size, name]) => {
        if (n >= size) { parts.push(`${spell(Math.floor(n / size))} ${name}`); n %= size; }
      });
      if (n >= 100) { parts.push(`${ones[Math.floor(n / 100)]} Hundred`); n %= 100; }
      if (n >= 20) parts.push(tens[Math.floor(n / 10)] + (n % 10 ? `-${ones[n % 10]}` : ''));
      else if (n > 0) parts.push(ones[n]);
      return parts.join(' ');
    };
    const total = Math.round(Number(amount || 0) * 100);
    const pesos = Math.floor(total / 100);
    const cents = total % 100;
    return `${pesos ? spell(pesos) : 'Zero'} ${pesos === 1 ? 'Peso' : 'Pesos'}${cents ? ` and ${String(cents).padStart(2, '0')}/100` : ''} Only`;
  }

  const plain = (value) => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signature = (d) => ({ name: d.signatory || 'PAOLO JOHANN C. PEREZ', title: SIGNATORIES[d.signatory] || 'Regional Vice President' });
  const isDirect = (pr) => pr.modeGroup === '2B';

  function noa(pr, doc) {
    const d = doc.details || {};
    const s = signature(d);
    const amount = `<strong>${esc(doc.amountWords || words(doc.amount))}</strong> (Php <strong>${plain(doc.amount)}</strong>)`;
    const body = isDirect(pr)
      ? `We are happy to notify you that your proposal dated ${v(d.bid_date)} for the ${v(d.project_description)} undertaken through Direct Contracting amounting to ${amount}, is hereby accepted.`
      : `We are happy to notify you that your Bid dated ${v(d.bid_date)}, for the ${v(d.project_description)} amounting to ${amount} with Project Reference RFQ No. ${v(d.rfq_no)}, is hereby accepted.`;
    return `
      <div class="noa-letter-title">NOTICE OF AWARD</div>
      ${doc.noaNo ? `<div style="font-size:0.74rem;text-align:right;">NOA Ref: ${esc(doc.noaNo)}</div>` : ''}
      <div style="margin-bottom:14px;font-weight:600;">${v(d.date)}</div>
      <div style="margin-bottom:14px;">
        <div style="font-weight:800;text-transform:uppercase;">${v(d.rep_name)}</div>
        <div>${v(d.rep_position)}</div>
        <div style="font-weight:700;">${v(doc.supplier && doc.supplier.name)}</div>
        <div>${v(d.address)}</div>
      </div>
      <div style="margin-bottom:12px;">Dear ${v(d.salutation)},</div>
      <p style="margin-bottom:12px;text-align:justify;">${body}</p>
      ${d.annex_h ? `<div style="margin-bottom:12px;padding:8px 10px;background:#F8FAF9;border-left:3px solid var(--color-brand-green);font-size:0.76rem;">
        Kindly submit the following documentary requirements within five (5) calendar days from receipt hereof in compliance with the 2016 Revised IRR of RA 9184 Annex "H":
        <ul style="margin:4px 0 0 18px;"><li>Annual Income Tax Return (ITR) stamped "received" by the BIR / eFPS / eBIRForms; and</li><li>Valid Tax Clearance.</li></ul></div>` : ''}
      <p style="margin-bottom:18px;">Please acknowledge receipt hereof.</p>
      <div style="margin-bottom:22px;"><div>Very truly yours,</div>
        <div style="margin-top:22px;font-weight:800;">${esc(s.name)}</div><div style="font-size:0.78rem;">${esc(s.title)}</div></div>
      <div class="noa-conforme-box">
        <div style="font-weight:700;margin-bottom:14px;">Conforme:</div>
        <div style="font-weight:700;min-height:18px;">${esc(d.conforme_name || '')}</div>
        <div style="border-top:1px solid #334155;padding-top:4px;width:85%;">Signature Over Printed Name of the Authorized Representative of the Bidder</div>
        <div style="margin-top:10px;">Date: <strong>${v(d.conforme_date)}</strong></div>
      </div>`;
  }

  function po(pr, doc) {
    const d = doc.details || {};
    const s = signature(d);
    const box = 'display:grid;grid-template-columns:1.2fr 1fr;gap:8px;border:1px solid #CBD5E1;padding:8px 10px;border-radius:var(--radius-sm);margin-bottom:8px;';
    const field = (label, value) => `<div><strong>${label}:</strong> ${v(value)}</div>`;
    return `
      <div class="noa-letter-title">PURCHASE ORDER</div>
      <div style="${box}">
        <div>${field('Supplier', doc.supplier && doc.supplier.name)}${field('Address', d.address)}<div><strong>TIN:</strong> ${v(d.tin)} &nbsp; <strong>TEL NO.:</strong> ${v(d.tel_no)}</div></div>
        <div>${field('P.O. No.', doc.poNo)}${field('Date', d.date)}${field('Mode of Procurement', pr.mode)}</div>
      </div>
      <div style="margin-bottom:6px;"><strong>Gentlemen:</strong> Please furnish this Office the following articles subject to the terms and conditions contained herein:</div>
      <div style="${box}">
        <div>${field('Place of Delivery', d.place_of_delivery)}${field('Date of Delivery', d.date_of_delivery)}</div>
        <div>${field('Delivery Term', d.delivery_term)}${field('Payment Term', d.payment_term)}</div>
      </div>
      <table class="po-preview-table">
        <thead><tr><th>Stock/Property No.</th><th>Unit</th><th>Description</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Unit Cost</th><th style="text-align:right;">Amount</th></tr></thead>
        <tbody>${(doc.items || []).map((item, i) => `
          <tr><td style="text-align:center;">${i + 1}</td><td>${esc(item.unit || '')}</td><td>${esc(item.description || '')}</td>
            <td style="text-align:right;">${esc(Number(item.quantity))}</td><td style="text-align:right;">${money(item.unitPrice)}</td><td style="text-align:right;">${money(item.total)}</td></tr>`).join('')}
          <tr><td colspan="6" style="text-align:center;">****Nothing Follows****</td></tr>
          <tr><td colspan="5" style="text-align:right;"><strong>Total</strong></td><td style="text-align:right;"><strong>${money(doc.amount)}</strong></td></tr>
        </tbody>
      </table>
      <div style="margin-bottom:8px;padding:6px 8px;background:#F8FAF9;border:1px solid var(--color-border);"><strong>(Total Amount in Words):</strong> ${esc(doc.amountWords || words(doc.amount))}</div>
      <div style="font-size:0.68rem;line-height:1.38;color:#334155;margin-bottom:10px;"><strong>Conditions:</strong>
        <ol style="margin:3px 0 0 16px;">${CONDITIONS.map((c) => `<li>${c}</li>`).join('')}</ol></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;border-top:1px solid var(--color-border);padding-top:8px;margin-bottom:10px;">
        <div><div><strong>Conforme:</strong></div><div style="margin-top:18px;font-weight:700;min-height:14px;">${esc(d.conforme_name || '')}</div>
          <div style="border-top:1px solid #334155;padding-top:2px;">Signature over Printed Name of Supplier</div><div style="margin-top:4px;">Date: ${v(d.conforme_date)}</div></div>
        <div><div><strong>Very truly yours,</strong></div><div style="margin-top:22px;font-weight:800;">${esc(s.name)}</div><div>${esc(s.title)}</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px dashed var(--color-border);padding-top:8px;font-size:0.7rem;">
        <div>${field('Fund Cluster', d.fund_cluster)}${field('Funds Available', d.funds_available)}<div style="margin-top:16px;font-weight:700;">ROSEMIN E. DAMSID</div><div>Fiscal Controller IV</div></div>
        <div>${field('ORS/BURS No.', d.ors_no)}${field('Date of ORS/BURS', d.ors_date)}${field('Amount', d.ors_amount)}<div style="margin-top:10px;font-weight:700;">JENEFFER H. GARCIA / PRINCE DON R. CABANLIT</div><div>Fiscal Examiner A</div></div>
      </div>`;
  }

  function ntp(pr, doc) {
    const d = doc.details || {};
    const s = signature(d);
    const supplier = v(doc.supplier && doc.supplier.name);
    const rfqNo = pr.rfq && pr.rfq.details.rfq_no;
    const reference = isDirect(pr) ? ' undertaken through Direct Contracting' : `, Project Reference RFQ No. ${v(rfqNo)}`;
    return `
      <div class="ip-letterhead">
        <div>Republic of the Philippines</div><div><strong>PHILIPPINE HEALTH INSURANCE CORPORATION</strong></div><div><strong>PhilHealth Regional Office IX</strong></div>
        <div>BGIDC Corporate Center, Gov. Lim Avenue, Zamboanga City</div><div>Healthline: (062) 992-2739 &nbsp;|&nbsp; Email: region9@philhealth.gov.ph</div><div>www.philhealth.gov.ph</div>
      </div>
      <div class="ntp-letter-title">NOTICE TO PROCEED</div>
      ${doc.ntpNo ? `<div style="font-size:0.74rem;text-align:right;">NTP Ref: ${esc(doc.ntpNo)}</div>` : ''}
      <div style="margin-bottom:14px;font-weight:600;">${v(d.date)}</div>
      <div style="margin-bottom:14px;"><div style="font-weight:800;text-transform:uppercase;">${v(d.rep_name)}</div><div style="font-weight:700;">${supplier}</div><div>${v(d.address)}</div></div>
      <div style="margin-bottom:12px;">Dear ${v(d.salutation)},</div>
      <p style="margin-bottom:12px;text-align:justify;">The attached Purchase Order${doc.poNo ? ` (P.O. No. ${esc(doc.poNo)})` : ''} having been approved, notice is hereby given to <strong>${supplier}</strong> to proceed for the delivery of ${v(d.scope)}${reference}.</p>
      <p style="margin-bottom:12px;text-align:justify;"><strong>${supplier}</strong> shall be responsible for the supply and delivery of ${v(d.scope)} in accordance with the Implementation Schedule (${v(d.schedule)}) and strictly under the terms and conditions of our contract.</p>
      <p style="margin-bottom:18px;text-align:justify;">Kindly acknowledge receipt of this notice by affixing your signature in the space provided below and return a signed copy to PhilHealth Regional Office IX (PRO IX).</p>
      <div style="margin-bottom:22px;"><div>Very truly yours,</div><div style="margin-top:22px;font-weight:800;">${esc(s.name)}</div><div style="font-size:0.78rem;">${esc(s.title)}</div></div>
      <div class="ntp-ack-box">
        <div>I acknowledge receipt of this Notice on <strong>${v(d.ack_date)}</strong></div>
        <div>Name of the Representative of the Bidder: <strong>${v(d.ack_rep_name)}</strong></div>
        <div>Authorized signature: ____________________________________</div>
      </div>`;
  }

  const KINDS = {
    noa: { title: 'Notice of Award', className: 'noa-letter-preview', render: noa },
    po: { title: 'Purchase Order', className: 'noa-letter-preview ip-po', render: po },
    ntp: { title: 'Notice to Proceed', className: 'ntp-letter-preview', render: ntp }
  };

  // The data a saved document is drawn from.
  function saved(pr, kind) {
    const a = pr.award;
    if (!a || !a[kind]) return null;
    if (kind === 'noa') return a.noa;
    if (kind === 'po') return { ...a.po, supplier: a.noa.supplier };
    return { ...a.ntp, supplier: a.noa.supplier, poNo: a.po.poNo };
  }

  const card = (pr, kind, doc) => `<div class="ip-doc ${KINDS[kind].className}">${KINDS[kind].render(pr, doc || saved(pr, kind))}</div>`;

  // Puts a document into a page's existing preview box.
  function fill(box, pr, kind, doc) {
    box.className = `ip-doc ${KINDS[kind].className}`;
    box.innerHTML = KINDS[kind].render(pr, doc);
  }

  // Some pages define these classes and some do not, so previews and printouts carry their own.
  const style = document.createElement('style');
  const scoped = (rules) => ['.ip-doc', '#ipPrintArea .ip-doc'].map((root) => rules.replace(/&/g, root)).join('\n');
  style.textContent = scoped(`
    &.noa-letter-preview, &.ntp-letter-preview { background:#FFFFFF; border:1px solid var(--color-border); border-radius:var(--radius-lg); padding:24px 26px; font-size:0.82rem; line-height:1.55; color:#1E293B; }
    & .noa-letter-title, & .ntp-letter-title { text-align:center; font-size:1rem; font-weight:800; letter-spacing:1px; color:var(--color-deep-green); margin-bottom:14px; text-transform:uppercase; }
    &.ip-po { font-size:0.76rem; }
    & .po-preview-table { width:100%; border-collapse:collapse; margin:10px 0; font-size:0.74rem; }
    & .po-preview-table th, & .po-preview-table td { border:1px solid #CBD5E1; padding:5px 6px; }
    & .noa-conforme-box, & .ntp-ack-box { margin-top:18px; padding-top:12px; border-top:1px dashed var(--color-border); font-size:0.78rem; line-height:1.8; }
    & .ip-letterhead { text-align:center; font-size:0.72rem; line-height:1.35; margin-bottom:14px; padding-bottom:8px; border-bottom:1px solid #334155; }
  `) + `
    #ipPrintArea { display:none; }
    @media print {
      body.ip-printing > *:not(#ipPrintArea) { display:none !important; }
      body.ip-printing #ipPrintArea { display:block !important; }
      body.ip-printing #ipPrintArea, body.ip-printing #ipPrintArea * { visibility:visible !important; }
      #ipPrintArea .ip-doc { border:none !important; box-shadow:none !important; padding:0 !important; }
      #ipPrintArea tr, #ipPrintArea li { break-inside:avoid; }
    }`;
  document.head.appendChild(style);

  // The signatory lists hold "Name|Title" values; the server takes the name.
  document.querySelectorAll('select[id$="Signatory"] option').forEach((o) => { o.value = o.value.split('|')[0]; });

  // Prints only the document, on A4 portrait.
  function print(html) {
    let area = document.getElementById('ipPrintArea');
    if (!area) {
      area = document.createElement('div');
      area.id = 'ipPrintArea';
      document.body.appendChild(area);
    }
    area.innerHTML = html;
    let page = document.getElementById('ipPrintPage');
    if (!page) {
      page = document.createElement('style');
      page.id = 'ipPrintPage';
      document.head.appendChild(page);
    }
    page.textContent = '@page { size: A4 portrait; margin: 14mm; }';
    document.body.classList.add('ip-printing');
    window.print();
  }

  window.addEventListener('afterprint', () => {
    document.body.classList.remove('ip-printing');
    const page = document.getElementById('ipPrintPage');
    if (page) page.textContent = '';
  });

  window.IP.docs = { card, fill, saved, print, words, isDirect, SIGNATORIES, title: (kind) => KINDS[kind].title };
})();
