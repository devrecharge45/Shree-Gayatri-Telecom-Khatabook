/**
 * Khatabook Pro - Client-Side Interactivity (Zero CDN)
 */
(() => {
  'use strict';

  // Helper function to open modal by ID
  function openModal(modalId) {
    if (!modalId) return;
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      const autofocusEl = modal.querySelector('input:not([type="hidden"]), select, textarea');
      if (autofocusEl) {
        setTimeout(() => autofocusEl.focus(), 60);
      }
    }
  }

  // Helper function to close modal element
  function closeModal(modal) {
    if (modal) {
      modal.classList.remove('active');
    }
  }

  // Helper to get active Ledger/Passbook Filter Form on the current page
  function getActiveFilterForm() {
    return (
      document.getElementById('ledgerFilterForm') || document.getElementById('passbookFilterForm')
    );
  }

  // Sync HTML5 min/max constraints between From Date and To Date inputs
  function syncDateRangeConstraints(form) {
    if (!form) return;
    const startInput = form.querySelector('input[name="startDate"]');
    const endInput = form.querySelector('input[name="endDate"]');
    if (!startInput || !endInput) return;

    endInput.min = startInput.value || '';
    startInput.max = endInput.value || '';
  }

  // Validate that To Date is not less than From Date
  function validateFilterDateRange(form, options) {
    if (!form) return true;
    const reportNative = Boolean(options && options.reportNative);
    const startInput = form.querySelector('input[name="startDate"]');
    const endInput = form.querySelector('input[name="endDate"]');
    if (!startInput || !endInput) return true;

    const errorEl =
      form.querySelector('#dateFilterError') || document.getElementById('dateFilterError');
    const drawer = document.getElementById('ledgerFilterDrawer');
    const startVal = (startInput.value || '').trim();
    const endVal = (endInput.value || '').trim();
    const isInvalid = Boolean(startVal && endVal && endVal < startVal);

    if (isInvalid) {
      const msg = 'To Date cannot be less than From Date.';
      endInput.setCustomValidity(msg);
      endInput.classList.add('is-invalid');
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.style.display = 'flex';
      }
      if (drawer) {
        drawer.classList.add('open');
      }
      if (reportNative && typeof endInput.reportValidity === 'function') {
        endInput.reportValidity();
      }
      return false;
    }

    endInput.setCustomValidity('');
    endInput.classList.remove('is-invalid');
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.style.display = 'none';
    }
    return true;
  }

  // Keep PDF and Excel report links synchronized with current filter inputs
  function syncReportLinks() {
    const reportLinks = document.querySelectorAll('a[data-report-link="true"]');
    if (!reportLinks.length) return;

    const form = getActiveFilterForm();
    if (!form) return;

    const params = new URLSearchParams();
    const startInput = form.querySelector('input[name="startDate"]');
    const endInput = form.querySelector('input[name="endDate"]');
    const typeInput = form.querySelector('input[name="type"]');
    const searchInput = form.querySelector('input[name="search"]');

    if (startInput && startInput.value.trim()) params.set('startDate', startInput.value.trim());
    if (endInput && endInput.value.trim()) params.set('endDate', endInput.value.trim());
    if (typeInput && typeInput.value.trim()) params.set('type', typeInput.value.trim());
    if (searchInput && searchInput.value.trim()) params.set('search', searchInput.value.trim());

    const queryStr = params.toString();
    reportLinks.forEach((link) => {
      const baseHref =
        link.getAttribute('data-base-href') || link.getAttribute('href').split('?')[0];
      link.setAttribute('href', queryStr ? `${baseHref}?${queryStr}` : baseHref);
    });
  }

  // Show floating toast notification (top-right on desktop, top full-width on mobile)
  function showToast(message, variant) {
    if (!message) return;
    const type = variant || 'warning';

    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'toast-icon');
    icon.setAttribute('width', '18');
    icon.setAttribute('height', '18');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2.2');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('stroke-linejoin', 'round');
    icon.innerHTML =
      '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>';

    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-message';
    msgSpan.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Close notification');
    closeBtn.innerHTML = '&times;';

    const dismiss = () => {
      if (!toast.parentNode) return;
      toast.classList.add('toast-hiding');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 200);
    };

    closeBtn.addEventListener('click', dismiss);

    toast.appendChild(icon);
    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    setTimeout(dismiss, 4500);
  }

  // Returns true if user edited filter inputs without submitting yet
  function hasUnappliedFilterChanges(form) {
    if (!form) return false;
    const startVal = (form.querySelector('input[name="startDate"]')?.value || '').trim();
    const endVal = (form.querySelector('input[name="endDate"]')?.value || '').trim();
    const typeVal = (form.querySelector('input[name="type"]')?.value || '').trim();
    const searchVal = (form.querySelector('input[name="search"]')?.value || '').trim();

    return (
      startVal !== (form.getAttribute('data-applied-start') || '') ||
      endVal !== (form.getAttribute('data-applied-end') || '') ||
      typeVal !== (form.getAttribute('data-applied-type') || '') ||
      searchVal !== (form.getAttribute('data-applied-search') || '')
    );
  }

  // Checks if report has entries before triggering PDF/Excel download
  async function handleReportDownloadClick(reportLink) {
    const form = getActiveFilterForm();
    syncReportLinks();

    document.querySelectorAll('.dropdown-menu.show').forEach((menu) => {
      menu.classList.remove('show');
    });

    if (form && !validateFilterDateRange(form, { reportNative: true })) {
      showToast('To Date cannot be less than From Date.', 'error');
      return;
    }

    const href = reportLink.getAttribute('href');
    if (!href) return;

    if (form && !hasUnappliedFilterChanges(form)) {
      const totalCount = parseInt(form.getAttribute('data-total-count') || '0', 10);
      if (totalCount === 0) {
        const hasFilters = Boolean(
          (form.getAttribute('data-applied-start') || '').trim() ||
          (form.getAttribute('data-applied-end') || '').trim() ||
          (form.getAttribute('data-applied-type') || '').trim() ||
          (form.getAttribute('data-applied-search') || '').trim()
        );
        showToast(
          hasFilters
            ? 'No transactions found for the selected filter. Nothing to download.'
            : 'No transactions recorded yet. Add an entry before downloading a report.',
          'warning'
        );
        return;
      }
    }

    if (reportLink.dataset.checking === '1') return;
    reportLink.dataset.checking = '1';

    try {
      const checkUrl = `${href}${href.includes('?') ? '&' : '?'}check=1`;
      const response = await fetch(checkUrl, {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin'
      });
      const contentType = response.headers.get('content-type') || '';

      if (response.ok && contentType.includes('application/json')) {
        const data = await response.json();
        if (data && data.hasData === false) {
          showToast(
            data.message || 'No transactions found for the selected filter. Nothing to download.',
            'warning'
          );
          return;
        }
      }
      window.location.assign(href);
    } catch {
      window.location.assign(href);
    } finally {
      delete reportLink.dataset.checking;
    }
  }

  // Global event delegation for modal & UI triggers
  document.addEventListener('click', (e) => {
    // 0. Validate & check 0-entry reports before downloading PDF/Excel
    const reportLink = e.target.closest('a[data-report-link="true"]');
    if (reportLink) {
      e.preventDefault();
      handleReportDownloadClick(reportLink);
      return;
    }

    // 1. Open Modal Trigger
    const openTrigger = e.target.closest('[data-open-modal]');
    if (openTrigger) {
      e.preventDefault();
      const modalId = openTrigger.getAttribute('data-open-modal');

      // Special handling for Edit Transaction Modal to pre-fill data
      if (modalId === 'editTxModal') {
        const partyId = openTrigger.getAttribute('data-party-id');
        const txId = openTrigger.getAttribute('data-tx-id');
        const txType = openTrigger.getAttribute('data-tx-type');
        const txAmount = openTrigger.getAttribute('data-tx-amount');
        const txDate = openTrigger.getAttribute('data-tx-date');
        const txNotes = openTrigger.getAttribute('data-tx-notes');
        const txRef = openTrigger.getAttribute('data-tx-ref');

        const editForm = document.getElementById('editTxForm');
        if (editForm) {
          editForm.action = `/parties/${partyId}/transactions/${txId}/edit`;
        }

        const typeSelect = document.getElementById('edit_tx_type');
        if (typeSelect && txType) typeSelect.value = txType;

        const amountInput = document.getElementById('edit_tx_amount');
        if (amountInput && txAmount) amountInput.value = txAmount;

        const dateInput = document.getElementById('edit_tx_date');
        if (dateInput && txDate) dateInput.value = txDate;

        const notesInput = document.getElementById('edit_tx_notes');
        if (notesInput) notesInput.value = txNotes || '';

        const refInput = document.getElementById('edit_tx_ref');
        if (refInput) refInput.value = txRef || '';
      }

      openModal(modalId);
      return;
    }

    // 2. Close Modal Trigger
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      e.preventDefault();
      const modal = closeBtn.closest('.modal-overlay');
      closeModal(modal);
      return;
    }

    // 3. Click on Modal Overlay Backdrop (outside modal-content)
    if (e.target.classList.contains('modal-overlay')) {
      closeModal(e.target);
      return;
    }

    // 4. Dropdown Menu Toggle (e.g., Download Report)
    const dropdownToggle = e.target.closest('[data-toggle="dropdown"]');
    if (dropdownToggle) {
      e.preventDefault();
      e.stopPropagation();
      const parent = dropdownToggle.closest('.dropdown');
      if (parent) {
        const menu = parent.querySelector('.dropdown-menu');
        if (menu) menu.classList.toggle('show');
      }
      return;
    }

    // Close any open dropdowns when clicking anywhere outside
    document.querySelectorAll('.dropdown-menu.show').forEach((menu) => {
      menu.classList.remove('show');
    });

    // 5. Flash Alert Dismissal
    const alertClose = e.target.closest('.alert-close');
    if (alertClose) {
      const alert = alertClose.closest('.alert');
      if (alert) alert.remove();
    }

    // 6. Ledger Filter Drawer Toggle
    const filterToggleBtn = e.target.closest('#toggleFilterDrawerBtn');
    if (filterToggleBtn) {
      e.preventDefault();
      const drawer = document.getElementById('ledgerFilterDrawer');
      if (drawer) {
        drawer.classList.toggle('open');
      }
      return;
    }

    // 7. Ledger Party Details Accordion Toggle (Mobile)
    const partyAccordionBtn = e.target.closest('#togglePartyAccordionBtn');
    if (partyAccordionBtn) {
      e.preventDefault();
      const accordion = document.getElementById('partyDetailsAccordion');
      if (accordion) {
        const isOpen = accordion.classList.toggle('open');
        partyAccordionBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        partyAccordionBtn.classList.toggle('active', isOpen);
      }
      return;
    }
  });

  // Auto-submit filter forms on page limit dropdown change & sync date constraints
  document.addEventListener('input', (e) => {
    const target = e.target;
    if (!target) return;

    const form = target.form;
    if (form && (form.id === 'ledgerFilterForm' || form.id === 'passbookFilterForm')) {
      if (target.name === 'startDate' || target.name === 'endDate') {
        syncDateRangeConstraints(form);
        validateFilterDateRange(form, { reportNative: false });
      }
      syncReportLinks();
    }
  });

  document.addEventListener('change', (e) => {
    const target = e.target;
    if (!target) return;

    const form = target.form;
    if (form && (form.id === 'ledgerFilterForm' || form.id === 'passbookFilterForm')) {
      if (target.name === 'startDate' || target.name === 'endDate') {
        syncDateRangeConstraints(form);
        validateFilterDateRange(form, { reportNative: false });
        syncReportLinks();
      } else if (target.name === 'search') {
        syncReportLinks();
      }
    }

    if (target.id === 'ledgerLimitSelect' || target.id === 'passbookLimitSelect') {
      if (target.form) {
        if (!validateFilterDateRange(target.form, { reportNative: true })) {
          return;
        }
        target.form.submit();
      }
    }
  });

  // Close modals & dropdowns with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.active').forEach((modal) => {
        closeModal(modal);
      });
      document.querySelectorAll('.dropdown-menu.show').forEach((menu) => {
        menu.classList.remove('show');
      });
    }
  });

  // Initialize date constraints and report download links on load
  const initialFilterForm = getActiveFilterForm();
  if (initialFilterForm) {
    syncDateRangeConstraints(initialFilterForm);
    validateFilterDateRange(initialFilterForm, { reportNative: false });
    syncReportLinks();
  }

  // Universal Form Submit Interceptor:
  // 1. Validates filter date range (To Date >= From Date)
  // 2. Checks confirmation (data-confirm)
  // 3. Disables submit button & displays animated loading spinner to prevent multiple submissions
  document.addEventListener('submit', (e) => {
    const form = e.target;

    if (form && (form.id === 'ledgerFilterForm' || form.id === 'passbookFilterForm')) {
      if (!validateFilterDateRange(form, { reportNative: true })) {
        e.preventDefault();
        return;
      }
    }

    // Check data-confirm attribute
    const confirmMessage = form.getAttribute('data-confirm');
    if (confirmMessage) {
      if (!window.confirm(confirmMessage)) {
        e.preventDefault();
        return;
      }
    }

    // Prevent multiple submissions by adding loading state
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      if (submitBtn.classList.contains('btn-loading') || submitBtn.disabled) {
        e.preventDefault();
        return;
      }

      submitBtn.classList.add('btn-loading');
      submitBtn.disabled = true;

      // Prepend animated spinner
      const spinner = document.createElement('span');
      spinner.className = 'btn-spinner';
      submitBtn.prepend(spinner);

      // Re-enable after timeout as a safety fallback in case browser cancels navigation
      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.classList.remove('btn-loading');
        if (spinner && spinner.parentNode) {
          spinner.parentNode.removeChild(spinner);
        }
      }, 8000);
    }
  });

  // Register Service Worker for PWA (if supported)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => console.log('ServiceWorker registered:', reg.scope))
        .catch((err) => console.log('ServiceWorker registration notice:', err));
    });
  }
})();
