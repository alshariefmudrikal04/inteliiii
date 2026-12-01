/**
 * IntelliProc Navigation & Global Event Listeners
 */

document.addEventListener('DOMContentLoaded', () => {
  // Global modal handlers
  const modalTriggers = document.querySelectorAll('[data-modal-target]');
  modalTriggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = trigger.getAttribute('data-modal-target');
      const modal = document.getElementById(targetId);
      if (modal) {
        modal.classList.add('active');
      }
    });
  });

  const modalCloses = document.querySelectorAll('[data-modal-close]');
  modalCloses.forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal-overlay');
      if (modal) {
        modal.classList.remove('active');
      }
    });
  });

  // Notification close handler
  const notificationCloseBtns = document.querySelectorAll('.notification-banner-close');
  notificationCloseBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const banner = btn.closest('.notification-banner');
      if (banner) {
        banner.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
        banner.style.opacity = '0';
        banner.style.transform = 'translateY(-10px)';
        setTimeout(() => banner.remove(), 200);
      }
    });
  });
});
