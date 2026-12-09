// Lightweight interaction controller for standalone public SEO pages and custom 404.
// Handles mobile navigation drawer, FAQ accordion toggles, and reading progress without heavy animations.

function initSubpageControls() {
  const menuBtn = document.getElementById('navMenuBtn') as HTMLButtonElement | null;
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileNavBackdrop');
  const menuLabel = menuBtn?.querySelector<HTMLElement>('.vm-menu-label') ?? null;
  const progressBar = document.getElementById('scrollProgress');

  const setDrawerOpen = (open: boolean, restoreFocus = false) => {
    if (!menuBtn || !drawer || !backdrop) return;
    const wasOpen = menuBtn.getAttribute('aria-expanded') === 'true';
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (menuLabel) {
      menuLabel.textContent = open ? 'Close' : 'Menu';
    }
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('vm-drawer-open', open);
    if (!open && wasOpen && restoreFocus) {
      menuBtn.focus();
    }
  };

  menuBtn?.addEventListener('click', () => {
    const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
    setDrawerOpen(!isOpen);
  });

  backdrop?.addEventListener('click', () => setDrawerOpen(false, true));

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') setDrawerOpen(false, true);
  });

  window.addEventListener(
    'resize',
    () => {
      if (window.innerWidth >= 1024) setDrawerOpen(false);
    },
    { passive: true }
  );

  drawer?.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
    link.addEventListener('click', () => setDrawerOpen(false));
  });

  // Progressive enhancement for FAQ accordion triggers on subpages
  document.querySelectorAll<HTMLButtonElement>('.vm-faq-trigger').forEach(btn => {
    const card = btn.closest('.vm-faq-item');
    const icon = btn.querySelector('.vm-faq-icon');
    btn.addEventListener('click', () => {
      if (!card) return;
      const nextOpen = !card.classList.contains('is-open');
      card.classList.toggle('is-open', nextOpen);
      btn.setAttribute('aria-expanded', String(nextOpen));
      if (icon) icon.textContent = nextOpen ? '−' : '+';
    });
  });

  if (progressBar) {
    const updateProgress = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - (window.innerHeight || 800));
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
  }
}

initSubpageControls();
