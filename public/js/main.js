/**
 * IntelliProc Shared Components & State
 * Enhanced with Multi-Role Switching and Comprehensive 14-Step Navigation
 */

// Initialize Header & Sidebar using workflowStore
function renderSidebar(activePage = 'dashboard') {
  const sidebarContainer = document.getElementById('sidebar-container');
  if (!sidebarContainer) return;

  const isPagesDir = window.location.pathname.includes('/pages/');
  const rootPath = isPagesDir ? '../' : './';
  const pagesPath = isPagesDir ? './' : 'pages/';

  // Enforce authentication across all sites
  const session = window.workflowStore ? window.workflowStore.getAuthSession() : null;
  if (!session || !session.authenticated) {
    window.location.href = `${rootPath}index.html`;
    return;
  }

  const ROLE_ALLOWED_PAGES = {
    END_USER: ['dashboard', 'step1', 'procurement-request', 'step7', 'my-prs', 'workflow-tracker'],
    BUDGET_OFFICER: ['dashboard', 'budget-officer', 'my-prs', 'workflow-tracker'],
    ADMIN_OFFICER_III: ['dashboard', 'admin-officer', 'my-prs', 'workflow-tracker'],
    DIVISION_CHIEF: ['dashboard', 'head-officer', 'my-prs', 'workflow-tracker'],
    GSU: ['dashboard', 'gsu-desk', 'encode-rfq', 'step7', 'step9', 'my-prs', 'workflow-tracker'],
    ORVP: ['dashboard', 'drvp-approval', 'orvp-noa-approval', 'orvp-po-approval', 'orvp-ntp-approval', 'my-prs', 'workflow-tracker'],
    PRO_IX_BAC: ['dashboard', 'bac-review', 'step9', 'my-prs', 'workflow-tracker'],
    BAC_SEC: ['dashboard', 'bac-sec', 'bac-po', 'bac-signed-docs', 'bac-signed-noa', 'bac-signed-po', 'step12', 'step14', 'step9', 'upload-app', 'my-prs', 'workflow-tracker']
  };

  const ROLE_HOME_PAGES = {
    END_USER: `${rootPath}dashboard.html`,
    BUDGET_OFFICER: `${rootPath}dashboard.html`,
    ADMIN_OFFICER_III: `${rootPath}dashboard.html`,
    DIVISION_CHIEF: `${rootPath}dashboard.html`,
    GSU: `${rootPath}dashboard.html`,
    ORVP: `${rootPath}dashboard.html`,
    PRO_IX_BAC: `${rootPath}dashboard.html`,
    BAC_SEC: `${rootPath}dashboard.html`
  };

  const currentRole = window.workflowStore ? window.workflowStore.getCurrentRole() : {
    id: 'END_USER',
    name: 'Engr. Maria Santos',
    title: 'End-User / Requester',
    office: 'Information Technology Office (PRO IX)',
    avatar: 'MS'
  };

  const allowedPages = ROLE_ALLOWED_PAGES[currentRole.id] || ['dashboard'];
  if (!allowedPages.includes(activePage)) {
    alert(`Access Denied: Your signed-in role (${currentRole.title}) is not authorized to access this page.`);
    window.location.href = ROLE_HOME_PAGES[currentRole.id] || `${rootPath}dashboard.html`;
    return;
  }

  // Get pending count for this role
  const pendingCount = window.workflowStore ? window.workflowStore.getPendingTasksForRole(currentRole.id).length : 0;

  // Role-specific navigation sections so each role only sees its accessible pages
  const ROLE_NAV_CONFIG = {
    END_USER: {
      sectionLabel: 'End-User Workspace',
      items: [
        // { page: 'step1', href: `${pagesPath}market-study.html`, badge: 'PP', label: 'Pre-Procurement & Study' },
        { page: 'procurement-request', href: `${pagesPath}procurement-request.html`, badge: 'PR', label: 'Prepare & Endorse PR' },
        { page: 'step7', href: `${pagesPath}rfq.html`, badge: 'RFQ', label: 'Prepare RFQ' }
      ]
    },
    BUDGET_OFFICER: {
      sectionLabel: 'Budget Officer Desk',
      items: [
        { page: 'budget-officer', href: `${pagesPath}budget-officer.html`, badge: 'BO', label: 'Budget Coding & Purpose' }
      ]
    },
    ADMIN_OFFICER_III: {
      sectionLabel: 'Admin Officer III Desk',
      items: [
        { page: 'admin-officer', href: `${pagesPath}admin-officer.html`, badge: 'AO3', label: 'Admin Officer III Desk' }
      ]
    },
    DIVISION_CHIEF: {
      sectionLabel: 'Division Chief Desk',
      items: [
        { page: 'head-officer', href: `${pagesPath}head-officer.html`, badge: 'DC', label: 'Division Chief Approval' }
      ]
    },
    GSU: {
      sectionLabel: 'GSU Procurement Desk',
      items: [
        { page: 'gsu-desk', href: `${pagesPath}gsu-desk.html`, badge: 'GSU', label: 'GSU Desk (PR & RFQ)' },
        { page: 'encode-rfq', href: `${pagesPath}encode-rfq.html`, badge: 'ENC', label: 'Encode Filled-Out RFQ' },
        { page: 'step9', href: `${pagesPath}bid-opening.html`, badge: 'AOQ', label: 'Bid Opening & AOQ' }
      ]
    },
    ORVP: {
      sectionLabel: 'ORVP Approval Pages',
      items: [
        { page: 'drvp-approval', href: `${pagesPath}orvp-pr-approval.html`, badge: 'PR', label: 'PR Approval' },
        { page: 'orvp-noa-approval', href: `${pagesPath}orvp-noa-approval.html`, badge: 'NOA', label: 'NOA Approval' },
        { page: 'orvp-po-approval', href: `${pagesPath}orvp-po-approval.html`, badge: 'PO', label: 'PO Approval' },
        { page: 'orvp-ntp-approval', href: `${pagesPath}orvp-ntp-approval.html`, badge: 'NTP', label: 'NTP Approval' }
      ]
    },
    PRO_IX_BAC: {
      sectionLabel: 'Bids & Awards Committee',
      items: [
        { page: 'bac-review', href: `${pagesPath}bac-review.html`, badge: 'BAC', label: 'PRO IX BAC Review' }
      ]
    },
    BAC_SEC: {
      sectionLabel: 'BAC Secretariat Desk',
      items: [
        { page: 'bac-sec', href: `${pagesPath}bac-sec.html`, badge: 'NOA', label: 'Notice of Award (NOA)' },
        { page: 'step12', href: `${pagesPath}noa-delivery.html`, badge: 'DEL', label: 'NOA Delivery & Conforme' },
        { page: 'bac-po', href: `${pagesPath}bac-po.html`, badge: 'PO', label: 'Purchase Order (PO)' },
        { page: 'step14', href: `${pagesPath}notice-to-proceed.html`, badge: 'NTP', label: 'Notice to Proceed' },
        { page: 'bac-signed-docs', href: `${pagesPath}bac-signed-docs.html`, badge: 'PRT', label: 'Signed Docs (Print)' },
        { page: 'upload-app', href: `${rootPath}upload-app.html`, badge: 'APP', label: 'Upload APP Excel' }
      ]
    }
  };

  const activeRoleNav = ROLE_NAV_CONFIG[currentRole.id] || ROLE_NAV_CONFIG.END_USER;
  const roleNavHtml = `
    <span class="nav-section-label">${activeRoleNav.sectionLabel}</span>
    ${activeRoleNav.items.map(item => `
      <a href="${item.href}" class="nav-item ${activePage === item.page ? 'active' : ''}">
        <span class="step-badge-num">${item.badge}</span>
        ${item.label}
      </a>
    `).join('')}
  `;

  sidebarContainer.innerHTML = `
    <aside class="sidebar" id="appSidebar">
      <div class="sidebar-header">
        <div class="brand-badge">IP</div>
        <div class="brand-text">
          <span class="brand-title">IntelliProc</span>
          <span class="brand-subtitle">PROCUREMENT</span>
        </div>
      </div>

      <nav class="sidebar-nav">
        <span class="nav-section-label">Procurement Workspace</span>
        
        <a href="${rootPath}dashboard.html" class="nav-item ${activePage === 'dashboard' ? 'active' : ''}">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="2"/>
            <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="2"/>
            <rect x="14" y="14" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="2"/>
            <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="2"/>
          </svg>
          Dashboard
        </a>

        ${roleNavHtml}

        <span class="nav-section-label">Records & System</span>

        <a href="${pagesPath}my-prs.html" class="nav-item ${activePage === 'my-prs' ? 'active' : ''}">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
          </svg>
          All Procurement Records
        </a>
      </nav>

      <div class="sidebar-footer">
        <div class="user-profile-widget">
          <div class="user-profile-info">
            <div class="avatar">${currentRole.avatar}</div>
            <div class="user-details">
              <span class="user-name" title="${currentRole.name}">${currentRole.name}</span>
              <span class="user-role">${currentRole.office}</span>
            </div>
          </div>
          <button class="logout-btn" id="sidebarLogoutBtn" title="Sign Out">
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
            </svg>
          </button>
        </div>
      </div>
    </aside>
    <div class="sidebar-backdrop" id="sidebarBackdrop"></div>
  `;

  initSidebarInteractions();
}

function renderTopbar() {
  const topbarContainer = document.getElementById('topbar-container');
  if (!topbarContainer) return;

  const currentRole = window.workflowStore ? window.workflowStore.getCurrentRole() : {
    name: 'Engr. Maria Santos',
    office: 'Information Technology Office (PRO IX)',
    title: 'End-User'
  };

  const requests = window.workflowStore ? window.workflowStore.getServerRequests() : [];
  const returnedPrs = currentRole.id === 'END_USER' ? requests.filter(r => r.status === 'RETURNED') : [];
  const pendingForRole = window.workflowStore ? window.workflowStore.getPendingTasksForRole(currentRole.id || 'END_USER') : [];
  const notices = window.workflowStore ? window.workflowStore.getServerNotifications() : { unread: 0, data: [] };
  const hasAlerts = returnedPrs.length > 0 || pendingForRole.length > 0 || notices.unread > 0;

  window.openNotificationCenter = function () {
    const lines = [];
    if (returnedPrs.length > 0) {
      lines.push(`⚠ RETURNED PRs (${returnedPrs.length}):`);
      returnedPrs.forEach(r => lines.push(`• ${r.ref} — ${r.department}`));
    }
    if (pendingForRole.length > 0) {
      if (lines.length > 0) lines.push('');
      lines.push(`📋 PENDING TASKS FOR ${currentRole.title.toUpperCase()} (${pendingForRole.length}):`);
      pendingForRole.forEach(r => lines.push(`• ${r.ref}: ${r.statusLabel} (${r.department})`));
    }
    if (notices.data.length > 0) {
      if (lines.length > 0) lines.push('');
      lines.push(`🔔 RECENT UPDATES (${notices.unread} unread):`);
      notices.data.slice(0, 10).forEach(n => lines.push(`${n.read ? '•' : '●'} ${n.title}`));
    }
    if (notices.unread > 0 && window.IntelliProcApi) {
      window.IntelliProcApi.request('POST', 'api/notifications/read')
        .then(response => (response.ok ? response.json() : null))
        .then(payload => {
          if (!payload) return;
          const cache = JSON.parse(localStorage.getItem('intelliproc_server_cache') || 'null');
          if (cache) {
            cache.notifications = payload;
            localStorage.setItem('intelliproc_server_cache', JSON.stringify(cache));
          }
          document.querySelectorAll('.notification-badge').forEach(dot => dot.remove());
        })
        .catch(() => {});
    }
    if (lines.length === 0) {
      alert('Notification Center: No new notifications or pending actions.');
    } else {
      alert('Notification Center\n\n' + lines.join('\n'));
    }
  };

  topbarContainer.innerHTML = `
    <header class="topbar">
      <div class="workspace-badge-container">
        <button class="mobile-menu-btn" id="mobileMenuToggle" aria-label="Toggle menu">
          <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
          </svg>
        </button>
        <div class="workspace-badge">
          <span class="status-dot"></span>
          <span>PRO IX Zamboanga – Procurement Portal</span>
        </div>
        <div class="role-pill-badge">
          <span style="color: var(--color-gold); font-size: 0.75rem;">★</span>
          <span>${currentRole.title}</span>
        </div>
      </div>

      <div class="topbar-right">
        <div class="topbar-chip">
          <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
          <span>FY 2026 Procurement Cycle</span>
        </div>

        <button class="icon-button" title="Procurement Notifications" onclick="openNotificationCenter()">
          ${hasAlerts ? '<span class="notification-badge"></span>' : ''}
          <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
          </svg>
        </button>

        <a href="https://www.gppb.gov.ph" target="_blank" class="icon-button" title="GPPB Procurement Manual Reference">
          <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
          </svg>
        </a>
      </div>
    </header>
  `;
}

// The notification dot follows the records once the server has answered.
window.addEventListener('intelliprocData', () => {
  if (document.querySelector('#topbar-container .topbar')) renderTopbar();
});

function initSidebarInteractions() {
  const toggleBtn = document.getElementById('mobileMenuToggle');
  const sidebar = document.getElementById('appSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const logoutBtn = document.getElementById('sidebarLogoutBtn');
  const roleSelect = document.getElementById('demoRoleSelect');

  if (toggleBtn && sidebar && backdrop) {
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('show');
      backdrop.classList.toggle('active');
    });

    backdrop.addEventListener('click', () => {
      sidebar.classList.remove('show');
      backdrop.classList.remove('active');
    });
  }

  if (roleSelect && window.workflowStore) {
    roleSelect.addEventListener('change', (e) => {
      const nextRole = e.target.value;
      window.workflowStore.setRole(nextRole);
      const isPagesDir = window.location.pathname.includes('/pages/');
      const rootPath = isPagesDir ? '../' : './';
      const pagesPath = isPagesDir ? './' : 'pages/';
      const roleHomeMap = {
        END_USER: `${rootPath}dashboard.html`,
        BUDGET_OFFICER: `${rootPath}dashboard.html`,
        ADMIN_OFFICER_III: `${rootPath}dashboard.html`,
        DIVISION_CHIEF: `${rootPath}dashboard.html`,
        GSU: `${rootPath}dashboard.html`,
        ORVP: `${rootPath}dashboard.html`,
        PRO_IX_BAC: `${rootPath}dashboard.html`,
        BAC_SEC: `${rootPath}dashboard.html`
      };
      window.location.href = roleHomeMap[nextRole] || `${rootPath}dashboard.html`;
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      if (window.workflowStore && window.workflowStore.logout) {
        window.workflowStore.logout();
      }
      const isPagesDir = window.location.pathname.includes('/pages/');
      window.location.href = isPagesDir ? '../index.html' : './index.html';
    });
  }
}

// Currency Formatter
function formatCurrency(amount) {
  return '₱' + Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// Strict Endorsement Stage Gating Helpers
function formatStepLabel(step) {
  if (Array.isArray(step)) return step.map(formatStepLabel).join(' / ');
  if (step === 2.5 || step === 3.25) return 'Admin Officer III – Recommending Approval (Administrative Services Section)';
  if (step === 2.75) return 'Division Chief – Recommending Approval (Management Services Division)';
  if (step === 3.5) return 'Division Chief Approval';
  if (step === 7.5) return 'GSU RFQ Approval';
  if (step === 11.5) return 'ORVP Approval of NOA (Office of the Regional Vice President)';
  if (step === 13.5) return 'ORVP Signature Acknowledgement of PO (Office of the Regional Vice President)';
  if (step === 14.5) return 'ORVP Signature Acknowledgement of NTP (Office of the Regional Vice President)';
  if (step === 14.75) return 'Signed NTP Endorsed to BAC Secretariat (Print & Release)';
  const found = typeof WORKFLOW_STEPS !== 'undefined' ? WORKFLOW_STEPS.find(s => s.step === step) : null;
  return found ? `${found.name} (${found.office})` : 'Procurement Stage';
}

function canActOnStep(record, expectedStep) {
  if (!record || record.disapproved) return false;
  if (Array.isArray(expectedStep)) {
    return expectedStep.some(s => canActOnStep(record, s));
  }
  if (expectedStep === 14 && record.status === 'Completed') return false;
  if (Number(expectedStep) === 13 && Number(record.currentStep) === 12 && (record.noaApprovedByOrvp || record.step11Data?.noaApproved)) {
    return true;
  }
  return Number(record.currentStep) === Number(expectedStep);
}

function enforceStepGate(record, expectedStep, buttonSelectors = []) {
  const allowed = canActOnStep(record, expectedStep);
  const selectors = Array.isArray(buttonSelectors) ? buttonSelectors : [buttonSelectors];
  selectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(btn => {
      btn.disabled = !allowed;
      btn.style.opacity = allowed ? '' : '0.5';
      btn.style.cursor = allowed ? '' : 'not-allowed';
      btn.title = allowed ? '' : 'Locked until this document is endorsed to your desk.';
    });
  });

  let banner = document.getElementById('stepGateNoticeBanner');
  if (!banner) {
    const container = document.querySelector('.page-container');
    const header = document.querySelector('.page-header-row');
    if (container && header) {
      banner = document.createElement('div');
      banner.id = 'stepGateNoticeBanner';
      header.insertAdjacentElement('afterend', banner);
    }
  }
  if (banner) {
    if (!record) {
      banner.style.display = 'block';
      banner.innerHTML = `
        <div class="notification-banner" style="background: #FFFBEB; border-color: #FDE68A; color: #92400E;">
          <div class="notification-banner-content">
            <strong>No Endorsed Document Available:</strong> Wait until a procurement case is endorsed to <strong>${formatStepLabel(expectedStep)}</strong> before taking action.
          </div>
        </div>
      `;
    } else if (!allowed) {
      banner.style.display = 'block';
      const curLabel = formatStepLabel(record.currentStep);
      const reason = record.status === 'Completed'
        ? 'This procurement case is already <strong>Completed</strong>.'
        : `This document is currently at <strong>${curLabel} – ${record.status}</strong> and has not been endorsed to <strong>${formatStepLabel(expectedStep)}</strong> yet.`;
      banner.innerHTML = `
        <div class="notification-banner" style="background: #FFFBEB; border-color: #FDE68A; color: #92400E;">
          <div class="notification-banner-content">
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" style="color: #D97706;">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
            </svg>
            <div>
              <strong>Action Locked (Read-Only):</strong> ${reason} You cannot endorse or move it until it is endorsed to your desk.
            </div>
          </div>
        </div>
      `;
    } else {
      banner.style.display = 'none';
    }
  }
  return allowed;
}

window.formatStepLabel = formatStepLabel;
window.canActOnStep = canActOnStep;
window.enforceStepGate = enforceStepGate;
