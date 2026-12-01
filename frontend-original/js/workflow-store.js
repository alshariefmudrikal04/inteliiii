/**
 * IntelliProc Procurement Management System
 * Workflow State Store & Multi-Role Simulation Engine
 * Covers Steps 1 - 14 with localStorage persistence
 */

const STORAGE_KEYS = {
  CURRENT_ROLE: 'intelliproc_active_role',
  AUTH_SESSION: 'intelliproc_auth_session',
  PROCUREMENT_RECORDS: 'intelliproc_proc_records',
  SUPPLIERS: 'intelliproc_suppliers',
  NOTIFICATIONS: 'intelliproc_notifications'
};

// Authorized Role Accounts for Site Authentication (each user lands on their tailored Role Dashboard)
const AUTH_ACCOUNTS = [
  { email: 'maria.santos@procurement.gov.ph', password: 'IntelliProc2026!', roleId: 'END_USER', home: 'dashboard.html', label: 'End-User' },
  { email: 'budget@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'BUDGET_OFFICER', home: 'dashboard.html', label: 'Budget Officer' },
  { email: 'adminofficer@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'ADMIN_OFFICER_III', home: 'dashboard.html', label: 'Admin Officer III' },
  { email: 'divisionchief@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'DIVISION_CHIEF', home: 'dashboard.html', label: 'Division Chief' },
  { email: 'gsu@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'GSU', home: 'dashboard.html', label: 'GSU' },
  { email: 'orvp@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'ORVP', home: 'dashboard.html', label: 'ORVP' },
  { email: 'bac@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'PRO_IX_BAC', home: 'dashboard.html', label: 'PRO IX BAC' },
  { email: 'bacsec@intelliproc.gov.ph', password: 'IntelliProc2026!', roleId: 'BAC_SEC', home: 'dashboard.html', label: 'BAC Secretariat' }
];

// 8 Authorized Demo Roles
const ROLES = {
  END_USER: {
    id: 'END_USER',
    name: 'Engr. Maria Santos',
    title: 'End-User / Requester',
    office: 'Information Technology Office (PRO IX)',
    avatar: 'MS',
    steps: [1, 2, 7, 12]
  },
  BUDGET_OFFICER: {
    id: 'BUDGET_OFFICER',
    name: 'Ms. Elena Villanueva',
    title: 'Budget Officer',
    office: 'Budget & Finance Unit (PRO IX)',
    avatar: 'EV',
    steps: [3]
  },
  ADMIN_OFFICER_III: {
    id: 'ADMIN_OFFICER_III',
    name: 'Pilar T. Aizon',
    title: 'Admin. Officer III',
    office: 'Administrative Services Section (PRO IX)',
    avatar: 'PA',
    steps: [2.5]
  },
  DIVISION_CHIEF: {
    id: 'DIVISION_CHIEF',
    name: 'Florencio R. Luyao Jr.',
    title: 'Division Chief, MSD',
    office: 'Management Services Division (PRO IX)',
    avatar: 'FL',
    steps: [2.75, 3.5]
  },
  GSU: {
    id: 'GSU',
    name: 'Mr. Roberto De Vera',
    title: 'GSU Procurement Officer',
    office: 'General Services Unit (GSU)',
    avatar: 'RD',
    steps: [4, 6, 7.5, 8, 8.5, 9]
  },
  ORVP: {
    id: 'ORVP',
    name: 'Atty. Cristina Mendoza',
    title: 'Office of the Regional Vice President (ORVP)',
    office: 'Office of the Regional Vice President (PRO IX)',
    avatar: 'CM',
    steps: [5, 11.5, 13.5, 14.5]
  },
  PRO_IX_BAC: {
    id: 'PRO_IX_BAC',
    name: 'Dr. Fernando Gomez',
    title: 'BAC Chairperson',
    office: 'Bids and Awards Committee (PRO IX)',
    avatar: 'FG',
    steps: [10]
  },
  BAC_SEC: {
    id: 'BAC_SEC',
    name: 'Ms. Joanna Reyes',
    title: 'Head, BAC Secretariat',
    office: 'BAC Secretariat Unit',
    avatar: 'JR',
    steps: [11, 13, 14, 14.75]
  }
};

// 14 Procurement Steps Definition
const WORKFLOW_STEPS = [
  { step: 1, name: 'Pre-Procurement Planning & Market Study', office: 'End-Users', roleId: 'END_USER', desc: 'Market analysis & Matrix of Canvass (CO No. 2018-050 Annex B)' },
  { step: 2, name: 'Prepare & Endorse Purchase Request', office: 'End-Users', roleId: 'END_USER', desc: 'Prepare PR with required mandatory supporting documents and endorse for recommending approval (< ₱200k: Admin Officer III; ≥ ₱200k: Division Chief)' },
  { step: 2.5, name: 'Recommending Approval (Admin Officer III / Division Chief)', office: 'Admin Officer III / Division Chief', roleId: 'ADMIN_OFFICER_III', desc: 'Review PR & attachments and record recommending approval (< ₱200k: Admin Officer III; ≥ ₱200k: Division Chief), then endorse to Budget Officer' },
  { step: 3, name: 'Budget Coding & Purpose Certification', office: 'Budget Officer', roleId: 'BUDGET_OFFICER', desc: 'Encode C.O.B/Trust, Expense Code, Charge To, Budget Limit & Purpose, then endorse to Division Chief (< ₱200k) or ORVP (≥ ₱200k)' },
  { step: 4, name: 'Assign PR Number & Recommend Approval', office: 'GSU', roleId: 'GSU', desc: 'Assign PR number and endorse to ORVP' },
  { step: 5, name: 'Approve Purchase Request', office: 'Office of the Regional Vice President (ORVP)', roleId: 'ORVP', desc: 'Executive review and approval of the Purchase Request, then endorse to End-User' },
  { step: 6, name: 'Record Approved PR', office: 'GSU', roleId: 'GSU', desc: 'Encode in monitoring Google Sheet and endorse to End-User' },
  { step: 7, name: 'Prepare Request for Quotation (RFQ)', office: 'End-Users', roleId: 'END_USER', desc: 'Prepare RFQ with TOR/TS; PhilGEPS posting if ABC > ₱50k' },
  { step: 8, name: 'Print RFQ & Physical Endorsement to Canvasser', office: 'GSU (Physical Endorsement)', roleId: 'GSU', desc: 'GSU prints the approved RFQ and physically endorses it to the Canvasser to deliver to suppliers (3-day compliance window)' },
  { step: 8.5, name: 'Encode Filled-Out RFQ (From Suppliers)', office: 'GSU', roleId: 'GSU', desc: 'Suppliers comply within 3 days and endorse filled-out RFQs to GSU; GSU encodes the supplier quotations and requirements' },
  { step: 9, name: 'Bid Opening & Abstract of Quotation (AOQ)', office: 'GSU', roleId: 'GSU', desc: 'GSU conducts bid opening, verifies documentary compliance (OSS & Tax returns), compiles AOQ, and endorses to PRO IX BAC' },
  { step: 10, name: 'BAC Review, Winning Bidder Selection & NOA Recommendation', office: 'PRO IX BAC', roleId: 'PRO_IX_BAC', desc: 'PRO IX BAC reviews the AOQ, selects the Winning Bidder, and recommends issuance of Notice of Award to BAC Secretariat' },
  { step: 11, name: 'Prepare, Print & Endorse Notice of Award (NOA)', office: 'BAC Secretariat', roleId: 'BAC_SEC', desc: 'Prepare official NOA, print document, encode in monitoring sheet, and endorse to ORVP/HoPE for approval' },
  { step: 12, name: 'NOA Delivery & Posting', office: 'End-Users', roleId: 'END_USER', desc: 'Deliver NOA to winning supplier; PhilGEPS posting if ABC > ₱50k' },
  { step: 13, name: 'Prepare, Print & Physically Endorse Purchase Order (PO)', office: 'BAC Secretariat', roleId: 'BAC_SEC', desc: 'Prepare official PO, print document, and physically endorse to Budget Officer, Fund Management Section Head & ORVP for signature; ORVP acknowledges signature in the system and endorses to BAC Secretariat' },
  { step: 14, name: 'Prepare, Print & Endorse Notice to Proceed (NTP)', office: 'BAC Secretariat', roleId: 'BAC_SEC', desc: 'Prepare official NTP, print and endorse to ORVP for signature; ORVP acknowledges signature and endorses back to BAC Secretariat for supplier release to complete procurement' }
];

// Initial Demo Seed Records
const SEED_SUPPLIERS = [
  {
    id: 'SUP-001',
    name: 'Apex Infotech Solutions Inc.',
    contact: 'Carlos Tan (0917-889-1234)',
    email: 'sales@apexinfotech.ph',
    address: 'Veterans Ave., Zamboanga City',
    businessPermit: 'BP-ZAM-2026-9921',
    philgepsNo: 'PhilGEPS-PLAT-88421',
    taxReturn: 'ITR-2025-Verified',
    status: 'Active'
  },
  {
    id: 'SUP-002',
    name: 'Zamboanga Office Essentials & Furniture Corp.',
    contact: 'Luzviminda Cruz (0920-555-8765)',
    email: 'quotes@zoefurniture.com',
    address: 'Mayor Jaldon St., Zamboanga City',
    businessPermit: 'BP-ZAM-2026-4412',
    philgepsNo: 'PhilGEPS-RED-10928',
    taxReturn: 'ITR-2025-Verified',
    status: 'Active'
  },
  {
    id: 'SUP-003',
    name: 'Mindanao Premier System Solutions',
    contact: 'Engr. Ronald Diaz (0918-223-9081)',
    email: 'info@mpssolutions.ph',
    address: 'Gov. Camins Rd., Zamboanga City',
    businessPermit: 'BP-ZAM-2026-7810',
    philgepsNo: 'PhilGEPS-PLAT-33019',
    taxReturn: 'ITR-2025-Verified',
    status: 'Active'
  }
];

const SEED_RECORDS = [];

// Workflow Engine Class
class WorkflowStore {
  constructor() {
    this.initStore();
  }

  initStore() {
    if (!localStorage.getItem(STORAGE_KEYS.CURRENT_ROLE)) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_ROLE, 'END_USER');
    } else if (localStorage.getItem(STORAGE_KEYS.CURRENT_ROLE) === 'DRVP' || localStorage.getItem(STORAGE_KEYS.CURRENT_ROLE) === 'HOPE') {
      localStorage.setItem(STORAGE_KEYS.CURRENT_ROLE, 'ORVP');
    } else if (localStorage.getItem(STORAGE_KEYS.CURRENT_ROLE) === 'CANVASSER') {
      localStorage.setItem(STORAGE_KEYS.CURRENT_ROLE, 'GSU');
    }

    // One-time reset so the user starts with zero active procurement cases
    if (!localStorage.getItem('intelliproc_clean_slate_v1')) {
      localStorage.setItem(STORAGE_KEYS.PROCUREMENT_RECORDS, JSON.stringify([]));
      localStorage.setItem('intelliproc_clean_slate_v1', 'true');
    }

    const existingRecords = localStorage.getItem(STORAGE_KEYS.PROCUREMENT_RECORDS);
    if (!existingRecords) {
      localStorage.setItem(STORAGE_KEYS.PROCUREMENT_RECORDS, JSON.stringify(SEED_RECORDS));
    } else {
      let migrated = existingRecords;
      if (migrated.includes('DRVP')) migrated = migrated.replace(/DRVP/g, 'ORVP');
      if (migrated.includes('"currentStep":3.25')) migrated = migrated.replace(/"currentStep":3\.25/g, '"currentStep":2.5');
      try {
        const parsed = JSON.parse(migrated);
        if (Array.isArray(parsed)) {
          let changed = false;
          const migrateCode = (val) => {
            if (typeof val !== 'string') return val;
            return val.replace(/^(?:PROC|PR)-(\d{4}-\d+)$/i, 'PRO IX-$1');
          };
          parsed.forEach(rec => {
            if (!rec) return;
            const nextId = migrateCode(rec.id);
            if (nextId !== rec.id) { rec.id = nextId; changed = true; }
            const nextPr = migrateCode(rec.prNumber);
            if (nextPr !== rec.prNumber) { rec.prNumber = nextPr; changed = true; }
          });
          if (changed) migrated = JSON.stringify(parsed);
        }
      } catch (e) { }
      if (migrated !== existingRecords) {
        localStorage.setItem(STORAGE_KEYS.PROCUREMENT_RECORDS, migrated);
      }
    }

    if (!localStorage.getItem(STORAGE_KEYS.SUPPLIERS)) {
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(SEED_SUPPLIERS));
    }
  }

  getCurrentRole() {
    const session = this.getAuthSession();
    const roleId = (session && session.roleId) || localStorage.getItem(STORAGE_KEYS.CURRENT_ROLE) || 'END_USER';
    return ROLES[roleId] || ROLES.END_USER;
  }

  getAuthSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (!raw) return null;
      const session = JSON.parse(raw);
      if (session && session.roleId) {
        if (!ROLES[session.roleId]) {
          localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
          return null;
        }
        const matched = AUTH_ACCOUNTS.find(a => a.roleId === session.roleId);
        if (matched && session.home !== matched.home) {
          session.home = matched.home;
          localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
        }
      }
      return session;
    } catch (e) {
      return null;
    }
  }

  login(email, password) {
    const normalized = (email || '').trim().toLowerCase();
    const account = AUTH_ACCOUNTS.find(a => a.email.toLowerCase() === normalized && a.password === password);
    if (!account) return null;
    const session = {
      authenticated: true,
      email: account.email,
      roleId: account.roleId,
      home: account.home,
      loginAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
    this.setRole(account.roleId);
    return session;
  }

  logout() {
    localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  }

  setRole(roleId) {
    if (ROLES[roleId]) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_ROLE, roleId);
      window.dispatchEvent(new CustomEvent('roleChanged', { detail: ROLES[roleId] }));
    }
  }

  getRecords() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.PROCUREMENT_RECORDS)) || [];
    } catch (e) {
      return [];
    }
  }

  saveRecords(records) {
    try {
      localStorage.setItem(STORAGE_KEYS.PROCUREMENT_RECORDS, JSON.stringify(records));
    } catch (e) {
      // Strip heavy base64 attachmentDataUrls (files are persisted in IndexedDB) and retry
      const slim = (records || []).map(rec => {
        if (rec && rec.step2Data && rec.step2Data.attachmentDataUrls) {
          const copy = { ...rec, step2Data: { ...rec.step2Data } };
          delete copy.step2Data.attachmentDataUrls;
          return copy;
        }
        return rec;
      });
      localStorage.setItem(STORAGE_KEYS.PROCUREMENT_RECORDS, JSON.stringify(slim));
    }
    window.dispatchEvent(new CustomEvent('recordsUpdated'));
  }

  getRecordById(id) {
    const records = this.getRecords();
    return records.find(r => r.id === id);
  }

  saveRecord(record) {
    const records = this.getRecords();
    const idx = records.findIndex(r => r.id === record.id);
    if (idx >= 0) {
      records[idx] = record;
    } else {
      records.unshift(record);
    }
    this.saveRecords(records);
    return record;
  }

  getSuppliers() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIERS)) || [];
    } catch (e) {
      return [];
    }
  }

  saveSupplier(supplier) {
    const suppliers = this.getSuppliers();
    const idx = suppliers.findIndex(s => s.id === supplier.id);
    if (idx >= 0) {
      suppliers[idx] = supplier;
    } else {
      suppliers.push(supplier);
    }
    localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
  }

  addAuditHistory(recordId, step, office, action, remarks) {
    const record = this.getRecordById(recordId);
    if (!record) return;
    if (!record.history) record.history = [];
    const now = new Date();
    const timeStr = now.toISOString().replace('T', ' ').substring(0, 16);
    record.history.push({
      step,
      office,
      action,
      remarks: remarks || 'No remarks provided.',
      date: timeStr
    });
    this.saveRecord(record);
  }

  // Get tasks pending for the current active role
  getPendingTasksForRole(roleId) {
    const role = ROLES[roleId];
    if (!role) return [];
    const records = this.getRecords();
    return records.filter(r => !r.disapproved && role.steps.includes(r.currentStep));
  }

  // IndexedDB File Storage for Viewable Attachments (.docx, .xlsx, .pdf, images)
  _openFileDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('IntelliProcFilesDB', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('attachments')) {
          db.createObjectStore('attachments');
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async saveAttachmentFile(recordId, docKey, file) {
    try {
      const db = await this._openFileDb();
      const buffer = await file.arrayBuffer();
      const tx = db.transaction('attachments', 'readwrite');
      tx.objectStore('attachments').put({
        name: file.name,
        type: file.type,
        buffer: buffer
      }, `${recordId}__${docKey}`);
      return new Promise((res) => { tx.oncomplete = () => res(true); tx.onerror = () => res(false); });
    } catch (e) {
      return false;
    }
  }

  generateNextPrNumber() {
    const year = new Date().getFullYear();
    const prefix = `PRO IX-${year}-`;
    const allRecs = this.getRecords();
    let maxNum = 0;
    const re = new RegExp(`^(?:PRO\\s*IX|PROC|PR)-${year}-(\\d+)$`, 'i');
    allRecs.forEach(r => {
      [r.prNumber, r.id].forEach(val => {
        if (typeof val === 'string') {
          const m = val.trim().match(re);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxNum) maxNum = n;
          }
        }
      });
    });
    return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
  }

  isPoSigned(r) {
    return !!(r && !r.disapproved && (r.poApprovedByOrvp || (r.step13Data && r.step13Data.poApproved)));
  }

  getSignedPoAmount(r) {
    if (!r) return 0;
    return parseFloat(
      (r.step13Data && r.step13Data.totalAmount) ||
      (r.step11Data && r.step11Data.contractPrice) ||
      (r.step9Data && r.step9Data.winningPrice) ||
      r.abc
    ) || 0;
  }

  getSignedPoDeductionsForRecord(r, appItems = []) {
    const totalAmt = this.getSignedPoAmount(r);
    if (!r || totalAmt <= 0) return [];

    const findApp = (appId, appCode) => {
      if (!Array.isArray(appItems) || appItems.length === 0) return null;
      if (appId !== undefined && appId !== null && appId !== '') {
        const byId = appItems.find(a => String(a.id) === String(appId));
        if (byId) return byId;
      }
      if (appCode) {
        const byCode = appItems.find(a => a.code && a.code.toLowerCase() === String(appCode).toLowerCase());
        if (byCode) return byCode;
      }
      return null;
    };

    const poItems = Array.isArray(r.step13Data?.items) ? r.step13Data.items : [];
    const prItems = Array.isArray(r.step2Data?.lineItems) ? r.step2Data.lineItems : [];
    const entries = [];

    if (poItems.length > 0 && prItems.length > 0) {
      let mappedSum = 0;
      poItems.forEach((poIt, idx) => {
        const prIt = prItems[idx] || prItems[0];
        const amt = (Number(poIt.amount) > 0)
          ? Number(poIt.amount)
          : ((Number(poIt.qty) || 0) * (Number(poIt.unitCost) || 0));
        if (amt <= 0) return;
        const matched = findApp(prIt?.appId, prIt?.appCode);
        if (matched) {
          entries.push({ appId: matched.id, appCode: matched.code, office: matched.office, amount: amt });
          mappedSum += amt;
        }
      });
      if (entries.length > 0 && mappedSum > 0) {
        return entries;
      }
    }

    const fallbackApp = findApp(
      r.appItemId ?? prItems[0]?.appId,
      r.appCode || prItems[0]?.appCode
    );
    if (fallbackApp) {
      return [{ appId: fallbackApp.id, appCode: fallbackApp.code, office: fallbackApp.office, amount: totalAmt }];
    }

    const fallbackOffice = (r.step3Data?.chargeTo || r.requestingOffice || r.step2Data?.division || 'PRO IX').trim();
    const officeMatch = Array.isArray(appItems)
      ? appItems.find(a => a.office && a.office.toLowerCase() === fallbackOffice.toLowerCase())
      : null;
    return [{
      appId: officeMatch ? officeMatch.id : null,
      appCode: officeMatch ? officeMatch.code : '',
      office: officeMatch ? officeMatch.office : fallbackOffice,
      amount: totalAmt
    }];
  }

  getSignedPoBudgetLedger(appItems = []) {
    const TOTAL_FALLBACK = 12192824.04;
    const records = this.getRecords();
    const signedRecords = records.filter(r => this.isPoSigned(r));
    const byAppId = {};
    const byUnit = {};

    const totalBudget = (Array.isArray(appItems) && appItems.length > 0)
      ? appItems.reduce((sum, a) => sum + (Number(a.budget) || 0), 0)
      : TOTAL_FALLBACK;

    if (Array.isArray(appItems)) {
      appItems.forEach(a => {
        const office = a.office || 'General';
        if (!byUnit[office]) {
          byUnit[office] = { office, allocated: 0, baseRequested: 0, poDeducted: 0, remaining: 0, signedCount: 0 };
        }
        const baseReq = a._baseRequested !== undefined ? Number(a._baseRequested) : (Number(a.requested) || 0);
        byUnit[office].allocated += Number(a.budget) || 0;
        byUnit[office].baseRequested += baseReq;
      });
    }

    let totalDeductedOverall = 0;
    signedRecords.forEach(r => {
      const poAmt = this.getSignedPoAmount(r);
      totalDeductedOverall += poAmt;
      const itemDeductions = this.getSignedPoDeductionsForRecord(r, appItems);
      const touchedUnits = new Set();
      itemDeductions.forEach(d => {
        if (d.appId !== null && d.appId !== undefined) {
          byAppId[d.appId] = (byAppId[d.appId] || 0) + d.amount;
        }
        const unitKey = d.office || 'PRO IX';
        if (!byUnit[unitKey]) {
          byUnit[unitKey] = { office: unitKey, allocated: 0, baseRequested: 0, poDeducted: 0, remaining: 0, signedCount: 0 };
        }
        byUnit[unitKey].poDeducted += d.amount;
        touchedUnits.add(unitKey);
      });
      touchedUnits.forEach(u => { byUnit[u].signedCount += 1; });
    });

    Object.values(byUnit).forEach(u => {
      u.remaining = Math.max(0, u.allocated - u.baseRequested - u.poDeducted);
    });

    return {
      totalBudget,
      signedPoCount: signedRecords.length,
      totalDeductedOverall,
      remainingOverall: Math.max(0, totalBudget - totalDeductedOverall),
      byAppId,
      byUnit
    };
  }

  async getAttachmentFile(recordId, docKey) {
    try {
      const db = await this._openFileDb();
      const lookup = (key) => new Promise((res) => {
        const tx = db.transaction('attachments', 'readonly');
        const req = tx.objectStore('attachments').get(key);
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => res(null);
      });
      const direct = await lookup(`${recordId}__${docKey}`);
      if (direct) return direct;
      if (typeof recordId === 'string') {
        if (/^PRO\s*IX-/i.test(recordId)) {
          const asPr = await lookup(`${recordId.replace(/^PRO\s*IX-/i, 'PR-')}__${docKey}`);
          if (asPr) return asPr;
          const asProc = await lookup(`${recordId.replace(/^PRO\s*IX-/i, 'PROC-')}__${docKey}`);
          if (asProc) return asProc;
        } else if (recordId.startsWith('PR-')) {
          return await lookup(`${recordId.replace(/^PR-/, 'PROC-')}__${docKey}`);
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }
}

// Global instance
window.workflowStore = new WorkflowStore();
