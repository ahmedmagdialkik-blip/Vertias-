import type {
  AboutContent,
  CommitteeItem,
  FaqItem,
  FullSiteContent,
  HeroContent,
  RegisterItem,
  ScheduleItem,
  SiteSettings,
  TbaSectionContent,
  TeamCardRow
} from './types/database';
import {
  DEFAULT_APPLICATION_SETTINGS,
  formatTrackStatusLabel,
  normalizeApplicationSettings,
  type ApplicationSettings,
  type CommitteeRecord
} from './utils/committeesAndSettingsLogic';
import {
  DEFAULT_EB_DEPARTMENTS,
  DEFAULT_EB_MEMBERS,
  groupEbByDepartment,
  type EbDepartmentRecord,
  type EbMemberRecord
} from './utils/executiveBoardLogic';
import {
  computeHeroLetterLift,
  computeScrollProgress,
  computeStatueTilt,
  resolveBgVideoPlaybackMode,
  resolveResponsiveBgVideoSrc,
  shouldApplyScrubSeek
} from './utils/veritasLogic';

export interface PublicScheduleDayRow {
  id: string;
  day_number?: number;
  title?: string;
  date_label?: string;
  sort_order?: number;
}

export interface PublicScheduleSessionRow {
  id: string;
  day_id?: string | null;
  start_time?: string;
  end_time?: string;
  title?: string;
  location?: string;
  description?: string;
  sort_order?: number;
}

export interface PublicFaqRow {
  id: string;
  question?: string;
  answer?: string;
  category?: string;
  sort_order?: number;
}

export interface PublicSitePayload {
  content?: FullSiteContent;
  teamCards?: TeamCardRow[];
  committees?: CommitteeRecord[];
  ebDepartments?: EbDepartmentRecord[];
  ebMembers?: EbMemberRecord[];
  scheduleDays?: PublicScheduleDayRow[];
  scheduleSessions?: PublicScheduleSessionRow[];
  faqs?: PublicFaqRow[];
}

function safeHref(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function createTbaStage(subtitle: string, note: string): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'tba-stage';

  const left = document.createElement('div');
  left.className = 'tba-left';

  const word = document.createElement('p');
  word.className = 'tba-word';
  word.textContent = 'TBA';

  const rule = document.createElement('div');
  rule.className = 'tba-rule';
  rule.setAttribute('aria-hidden', 'true');

  left.appendChild(word);
  left.appendChild(rule);

  const right = document.createElement('div');
  right.className = 'tba-right';

  const sub = document.createElement('p');
  sub.className = 'tba-sub';
  sub.textContent = subtitle || 'To be announced.';

  const p = document.createElement('p');
  p.className = 'tba-note';
  p.textContent = note;

  right.appendChild(sub);
  right.appendChild(p);

  stage.appendChild(left);
  stage.appendChild(right);
  return stage;
}

function initScrollBackgroundVideo(): { setPaused: (paused: boolean) => void } {
  const maybeVideo = document.getElementById('bgVideo') as HTMLVideoElement | null;
  if (!maybeVideo) {
    return { setPaused: () => {} };
  }
  const video: HTMLVideoElement = maybeVideo;

  // CHANGE SMOOTHING: ~0.08 lerp smoothing inside requestAnimationFrame
  const LERP_FACTOR = 0.08;
  const MIN_TIME_DELTA_SEC = 0.016;
  // CHANGE VIDEO FILE NAMES: fallback URLs if data attributes are absent
  const DEFAULT_DESKTOP_VIDEO = '/assets/aistudio/Statue_of_Liberty_torch_ignites_f42923cf_ff77abed_scrub.mp4';
  const DEFAULT_MOBILE_VIDEO = '/assets/aistudio/Statue_of_Liberty_torch_ignites_f42923cf_819c889c_6518446a_scrub.mp4';

  const desktopSrc = video.dataset.desktopSrc || video.getAttribute('src') || DEFAULT_DESKTOP_VIDEO;
  const mobileSrc = video.dataset.mobileSrc || DEFAULT_MOBILE_VIDEO;

  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.loop = false;
  video.autoplay = false;
  video.removeAttribute('loop');
  video.removeAttribute('autoplay');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';
  video.pause();

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneVideoQuery = window.matchMedia('(max-width: 767px)');
  const footerEl = document.querySelector<HTMLElement>('.site-footer');
  const getMode = () => resolveBgVideoPlaybackMode(phoneVideoQuery.matches, reduceMotionQuery.matches);

  let paused = document.documentElement.classList.contains('is-portal-route');
  let activeSrc = '';
  let metadataReady = false;
  let decoderPrimed = false;
  let isPriming = false;
  let duration = 0;
  let targetTime = 0;
  let smoothedTime = 0;
  let lastAppliedTime = -1;
  let targetFooterFade = 1;
  let smoothedFade = 1;
  let lastAppliedFade = 1;
  let rafId = 0;

  const computeTargetTime = (): number => {
    if (!metadataReady || duration <= 0) return 0;
    const progress = computeScrollProgress(
      window.scrollY,
      document.documentElement.scrollHeight,
      window.innerHeight
    );
    return progress * duration;
  };

  const computeFooterFade = (): number => {
    if (!footerEl) return 1;
    const vh = Math.max(1, window.innerHeight);
    const footerTop = footerEl.getBoundingClientRect().top;
    // Fade out completely before the footer enters the bottom of the viewport
    const fadeStart = vh * 1.15;
    const fadeEnd = vh * 0.92;
    if (footerTop >= fadeStart) return 1;
    if (footerTop <= fadeEnd) return 0;
    return (footerTop - fadeEnd) / (fadeStart - fadeEnd);
  };

  const stopRaf = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const scheduleFrame = () => {
    if (document.hidden || paused || !metadataReady || rafId) return;
    rafId = requestAnimationFrame(tick);
  };

  const primeMobileDecoder = () => {
    if (decoderPrimed || isPriming || paused || document.hidden) return;
    if (getMode() === 'reduced-motion') return;
    if (typeof video.play !== 'function') {
      decoderPrimed = true;
      return;
    }
    isPriming = true;
    const playPromise = video.play();
    const finishPrime = () => {
      isPriming = false;
      decoderPrimed = true;
      video.pause();
      if (metadataReady) {
        targetTime = computeTargetTime();
        smoothedTime = targetTime;
        lastAppliedTime = -1;
        scheduleFrame();
      }
    };
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(finishPrime).catch(() => {
        isPriming = false;
      });
    } else {
      finishPrime();
    }
  };

  const tick = () => {
    rafId = 0;
    if (document.hidden || paused || !metadataReady) return;

    const mode = getMode();

    // Smooth footer fade-out on all viewports
    const fadeDiff = targetFooterFade - smoothedFade;
    if (Math.abs(fadeDiff) < 0.005 || mode === 'reduced-motion') {
      smoothedFade = targetFooterFade;
    } else {
      smoothedFade += fadeDiff * LERP_FACTOR;
    }
    if (Math.abs(smoothedFade - lastAppliedFade) > 0.01) {
      video.style.opacity = smoothedFade.toFixed(3);
      lastAppliedFade = smoothedFade;
    }

    const fadeNeedsMore = Math.abs(targetFooterFade - smoothedFade) >= 0.005;

    if (mode === 'reduced-motion') {
      video.pause();
      // Show a single still frame when reduced motion is preferred
      if (!video.seeking && lastAppliedTime < 0) {
        const stillTime = Math.min(Math.max(0, duration - 0.001), 0.001);
        video.currentTime = stillTime;
        lastAppliedTime = stillTime;
      }
      return;
    }

    if (!isPriming && !video.paused) {
      video.pause();
    }

    const timeDiff = targetTime - smoothedTime;
    if (Math.abs(timeDiff) < 0.001) {
      smoothedTime = targetTime;
    } else {
      smoothedTime += timeDiff * LERP_FACTOR;
    }

    const maxSeek = Math.max(0, duration - 0.001);
    const clampedTime = Math.min(maxSeek, Math.max(0, smoothedTime));

    if (shouldApplyScrubSeek(video.seeking, video.readyState, clampedTime, lastAppliedTime, MIN_TIME_DELTA_SEC)) {
      video.currentTime = clampedTime;
      lastAppliedTime = clampedTime;
    }

    const timeNeedsMore = Math.abs(targetTime - smoothedTime) >= 0.001;
    const seekPending = Math.abs(clampedTime - lastAppliedTime) > MIN_TIME_DELTA_SEC;

    if (timeNeedsMore || fadeNeedsMore || seekPending) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onMetadataReady = () => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    metadataReady = true;
    duration = video.duration;
    lastAppliedTime = -1;
    video.pause();
    targetFooterFade = computeFooterFade();
    smoothedFade = targetFooterFade;
    video.style.opacity = smoothedFade.toFixed(3);
    lastAppliedFade = smoothedFade;

    if (getMode() === 'scroll-scrub') {
      targetTime = computeTargetTime();
      smoothedTime = targetTime;
      if (phoneVideoQuery.matches) {
        primeMobileDecoder();
      }
    } else {
      targetTime = 0.001;
      smoothedTime = 0.001;
    }
    scheduleFrame();
  };

  const syncVideoSource = (): boolean => {
    const desiredSrc = resolveResponsiveBgVideoSrc(phoneVideoQuery.matches, desktopSrc, mobileSrc);
    if (activeSrc === desiredSrc) {
      return false;
    }
    activeSrc = desiredSrc;
    metadataReady = false;
    decoderPrimed = false;
    isPriming = false;
    duration = 0;
    lastAppliedTime = -1;
    stopRaf();
    video.pause();

    if (video.getAttribute('src') !== desiredSrc) {
      video.setAttribute('src', desiredSrc);
      video.load();
    } else if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
      onMetadataReady();
    }
    return true;
  };

  const onScrollOrResize = () => {
    if (syncVideoSource()) return;
    if (document.hidden || paused) return;
    if (phoneVideoQuery.matches && !decoderPrimed) {
      primeMobileDecoder();
    }
    if (!metadataReady) return;
    targetFooterFade = computeFooterFade();
    if (getMode() === 'scroll-scrub') {
      targetTime = computeTargetTime();
    }
    scheduleFrame();
  };

  const onGesturePrime = () => {
    if (phoneVideoQuery.matches && !decoderPrimed && !paused && !document.hidden) {
      primeMobileDecoder();
    }
  };

  video.addEventListener('loadedmetadata', onMetadataReady);
  video.addEventListener('seeked', () => {
    if (!document.hidden && !paused && metadataReady) {
      scheduleFrame();
    }
  });
  syncVideoSource();

  video.addEventListener('play', () => {
    if (!isPriming) {
      video.pause();
    }
  });

  window.addEventListener('scroll', onScrollOrResize, { passive: true });
  window.addEventListener('resize', onScrollOrResize, { passive: true });
  window.addEventListener('touchstart', onGesturePrime, { passive: true });
  window.addEventListener('pointerdown', onGesturePrime, { passive: true });

  if (typeof phoneVideoQuery.addEventListener === 'function') {
    phoneVideoQuery.addEventListener('change', () => {
      syncVideoSource();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopRaf();
      video.pause();
    } else if (!paused && metadataReady) {
      targetFooterFade = computeFooterFade();
      if (getMode() === 'scroll-scrub') {
        targetTime = computeTargetTime();
      }
      scheduleFrame();
    }
  });

  const onEnvironmentChange = () => {
    if (!metadataReady || paused) return;
    targetFooterFade = computeFooterFade();
    if (getMode() === 'reduced-motion') {
      stopRaf();
      video.pause();
    } else {
      targetTime = computeTargetTime();
    }
    scheduleFrame();
  };

  if (typeof reduceMotionQuery.addEventListener === 'function') {
    reduceMotionQuery.addEventListener('change', onEnvironmentChange);
  }

  return {
    setPaused: (nextPaused: boolean) => {
      paused = nextPaused;
      if (paused) {
        stopRaf();
        video.pause();
      } else if (metadataReady) {
        targetFooterFade = computeFooterFade();
        if (getMode() === 'scroll-scrub') {
          targetTime = computeTargetTime();
          if (phoneVideoQuery.matches && !decoderPrimed) {
            primeMobileDecoder();
          }
        }
        scheduleFrame();
      }
    }
  };
}

function initHeroLetterLift() {
  const heroTitle = document.querySelector('.hero-title') as HTMLElement | null;
  const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!heroTitle || !finePointer.matches || reduceMotion.matches) return;

  const clearLift = () => {
    heroTitle.querySelectorAll<HTMLElement>('.hero-char').forEach(ch => {
      ch.style.setProperty('--liftY', '0px');
      ch.classList.remove('is-lifted');
    });
  };

  heroTitle.addEventListener(
    'pointermove',
    e => {
      if (e.pointerType === 'touch' || reduceMotion.matches) return;
      heroTitle.querySelectorAll<HTMLElement>('.hero-char').forEach(ch => {
        const rect = ch.getBoundingClientRect();
        const res = computeHeroLetterLift(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          e.clientX,
          e.clientY,
          120,
          10,
          false
        );
        ch.style.setProperty('--liftY', `${res.liftY}px`);
        ch.classList.toggle('is-lifted', res.glow > 0.25);
      });
    },
    { passive: true }
  );

  heroTitle.addEventListener('pointerleave', clearLift);
}

function initHeroStatueTilt() {
  const stage = document.getElementById('heroVisual');
  const statue = document.getElementById('heroStatue') as HTMLElement | null;
  const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!stage || !statue) return;

  const resetTilt = () => {
    statue.style.setProperty('--statueTiltX', '0deg');
    statue.style.setProperty('--statueTiltY', '0deg');
  };

  stage.addEventListener(
    'pointermove',
    e => {
      if (!finePointer.matches || reduceMotion.matches || e.pointerType === 'touch') return;
      const rect = stage.getBoundingClientRect();
      const { tiltX, tiltY } = computeStatueTilt(
        e.clientX,
        e.clientY,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        rect.width / 2,
        rect.height / 2,
        6,
        reduceMotion.matches
      );
      statue.style.setProperty('--statueTiltX', `${tiltX}deg`);
      statue.style.setProperty('--statueTiltY', `${tiltY}deg`);
    },
    { passive: true }
  );

  stage.addEventListener('pointerleave', resetTilt);
}

function initMarquee() {
  const tracks = Array.from(document.querySelectorAll<HTMLElement>('.marquee-track'));
  if (tracks.length === 0) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let offset = 0;
  let last = performance.now();

  function step(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (reduceMotion.matches || document.documentElement.classList.contains('is-portal-route')) {
      tracks.forEach(tr => {
        tr.style.transform = 'translate3d(0,0,0)';
      });
    } else {
      offset += 14 * dt;
      tracks.forEach(tr => {
        const group = tr.firstElementChild as HTMLElement | null;
        const loopWidth = group ? group.getBoundingClientRect().width : 0;
        if (loopWidth > 0) {
          tr.style.transform = `translate3d(-${(offset % loopWidth).toFixed(2)}px,0,0)`;
        }
      });
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function initNavigationAndProgress() {
  const menuBtn = document.getElementById('navMenuBtn') as HTMLButtonElement | null;
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileNavBackdrop');
  const progressBar = document.getElementById('scrollProgress');
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.vm-nav-links a[href^="#"]'));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const menuLabel = menuBtn?.querySelector<HTMLElement>('.vm-menu-label') ?? null;

  const setDrawerOpen = (open: boolean, options?: { restoreFocus?: boolean }) => {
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
    if (!open && wasOpen && options?.restoreFocus) {
      menuBtn.focus();
    }
  };

  menuBtn?.addEventListener('click', () => {
    const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
    setDrawerOpen(!isOpen);
  });

  backdrop?.addEventListener('click', () => setDrawerOpen(false, { restoreFocus: true }));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') setDrawerOpen(false, { restoreFocus: true });
  });
  window.addEventListener(
    'resize',
    () => {
      if (window.innerWidth >= 1024) setDrawerOpen(false);
    },
    { passive: true }
  );

  // Close drawer when navigating via drawer actions (e.g. /login) as well as section anchors
  drawer?.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
    link.addEventListener('click', () => {
      if (!link.getAttribute('href')?.startsWith('#')) {
        setDrawerOpen(false);
      }
    });
  });

  // Smooth anchor scroll + drawer dismissal
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', e => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector<HTMLElement>(href);
      if (!target) return;
      e.preventDefault();
      setDrawerOpen(false);
      target.classList.add('is-visible');
      target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    });
  });

  const sections = navLinks
    .map(link => {
      const href = link.getAttribute('href');
      const sec = href ? document.querySelector<HTMLElement>(href) : null;
      return sec ? { link, sec } : null;
    })
    .filter((entry): entry is { link: HTMLAnchorElement; sec: HTMLElement } => Boolean(entry));

  const syncScroll = () => {
    if (document.documentElement.classList.contains('is-portal-route')) return;
    const progress = computeScrollProgress(
      window.scrollY,
      document.documentElement.scrollHeight,
      window.innerHeight
    );
    if (progressBar) {
      progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    const probeY = window.innerHeight * 0.34;
    let active: { link: HTMLAnchorElement; sec: HTMLElement } | null = null;
    if (window.scrollY > 90) {
      for (const entry of sections) {
        if (entry.sec.hidden) continue;
        const rect = entry.sec.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > 80) {
          active = entry;
        }
      }
    }
    sections.forEach(entry => {
      const isActive = entry === active;
      entry.link.classList.toggle('is-active', isActive);
      if (isActive) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    });
  };

  window.addEventListener('scroll', syncScroll, { passive: true });
  window.addEventListener('resize', syncScroll, { passive: true });
  syncScroll();
}

function renderHero(hero?: HeroContent) {
  if (!hero) return;
  const titleEl = document.querySelector('.hero-title');
  if (titleEl && hero.title) {
    titleEl.setAttribute('aria-label', hero.title);
    titleEl.textContent = '';
    const words = String(hero.title).trim().split(/\s+/);
    words.forEach((word, wi) => {
      const wordSpan = document.createElement('span');
      wordSpan.className = 'hero-word';
      wordSpan.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < word.length; i++) {
        const chSpan = document.createElement('span');
        chSpan.className = 'hero-char';
        chSpan.textContent = word[i];
        wordSpan.appendChild(chSpan);
      }
      titleEl.appendChild(wordSpan);
      if (wi < words.length - 1) titleEl.appendChild(document.createTextNode(' '));
    });
  }
  const tagEl = document.querySelector('.hero-tag');
  if (tagEl && hero.tagline) {
    tagEl.textContent = hero.tagline;
  }
}

function renderAbout(about?: AboutContent) {
  const host = document.getElementById('aboutProse');
  if (!host || !about || !Array.isArray(about.paragraphs) || about.paragraphs.length === 0) return;
  host.textContent = '';
  about.paragraphs.forEach((text, idx) => {
    const p = document.createElement('p');
    if (idx === 0) p.className = 'dropcap';
    p.textContent = text;
    host.appendChild(p);
  });
}

function renderSecretariat(cards?: TeamCardRow[]) {
  const grid = document.getElementById('secretariatGrid');
  if (!grid || !Array.isArray(cards) || cards.length === 0) return;
  grid.textContent = '';

  cards.forEach((card, idx) => {
    const article = document.createElement('article');
    article.className = 'secretariat-card';

    const fig = document.createElement('figure');
    fig.className = 'secretariat-photo-frame';

    const img = document.createElement('img');
    const cleanUrl = safeHref(card.photo_url);
    if (cleanUrl) {
      img.src = cleanUrl;
    } else {
      fig.classList.add('is-missing');
    }
    img.alt = card.full_name || 'Secretariat member';
    img.loading = 'lazy';
    img.addEventListener('error', () => fig.classList.add('is-missing'));

    const fallback = document.createElement('span');
    fallback.className = 'secretariat-photo-fallback';
    fallback.textContent = card.full_name || 'Secretariat Portrait';

    fig.appendChild(img);
    fig.appendChild(fallback);

    const meta = document.createElement('div');
    meta.className = 'secretariat-meta';

    const ordinal = document.createElement('span');
    ordinal.className = 'secretariat-ordinal';
    ordinal.textContent = String(idx + 1).padStart(2, '0');

    const name = document.createElement('h3');
    name.className = 'secretariat-name';
    name.textContent = card.full_name || '';

    const role = document.createElement('p');
    role.className = 'secretariat-role';
    role.textContent = card.title || '';

    meta.appendChild(ordinal);
    meta.appendChild(name);
    meta.appendChild(role);

    article.appendChild(fig);
    article.appendChild(meta);
    grid.appendChild(article);
  });
}

function renderConferenceInfo(
  registerSec?: TbaSectionContent<RegisterItem>,
  settings?: SiteSettings
) {
  const grid = document.getElementById('conferenceInfoGrid');
  if (!grid) return;

  const hasPublishedInfo =
    registerSec &&
    registerSec.showTba === false &&
    Array.isArray(registerSec.items) &&
    registerSec.items.length > 0;

  grid.textContent = '';

  const appendCard = (label: string, title: string, body: string, metaText: string, linkUrl?: string, linkLabel?: string) => {
    const card = document.createElement('article');
    card.className = 'vm-info-card';

    const top = document.createElement('div');
    const lbl = document.createElement('p');
    lbl.className = 'vm-info-label';
    lbl.textContent = label;

    const h3 = document.createElement('h3');
    h3.className = 'vm-info-title';
    h3.textContent = title;

    const p = document.createElement('p');
    p.className = 'vm-info-body';
    p.textContent = body;

    top.appendChild(lbl);
    top.appendChild(h3);
    top.appendChild(p);

    const bottom = document.createElement('div');
    bottom.className = 'vm-info-meta';
    const cleanLink = safeHref(linkUrl);
    if (cleanLink) {
      const a = document.createElement('a');
      a.className = 'vm-info-link';
      a.href = cleanLink;
      if (cleanLink.startsWith('http')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      a.textContent = (linkLabel || 'Open link').trim();
      bottom.appendChild(a);
    } else {
      bottom.textContent = metaText;
    }

    card.appendChild(top);
    card.appendChild(bottom);
    grid.appendChild(card);
  };

  // Card 1: Format & Procedure
  appendCard(
    'Protocol 01',
    'Parliamentary Format & Debate',
    'Delegates convene across structured General Assemblies, specialized bodies, and fast-moving crisis councils guided by Veritas Rules of Procedure, formal position papers, and collaborative resolution drafting.',
    'In-Person Diplomatic Sessions'
  );

  // Card 2: Published registration / venue dispatch or official TBA bulletin
  if (hasPublishedInfo && registerSec) {
    registerSec.items.forEach((item, idx) => {
      appendCard(
        `Dispatch ${String(idx + 2).padStart(2, '0')}`,
        item.title || 'Conference Bulletin',
        item.details || '',
        'Official Conference Notice',
        item.linkUrl,
        item.linkLabel
      );
    });
  } else {
    const subtitle =
      registerSec && registerSec.tbaSubtitle && registerSec.tbaSubtitle !== 'To be announced.'
        ? registerSec.tbaSubtitle
        : 'Official conference dates, host venue rooms, and delegate handbook materials will be published prior to opening ceremonies.';
    appendCard(
      'Logistics 02',
      'Dates, Venue & Delegate Registration',
      subtitle,
      'Venue & Dates: To Be Announced'
    );
  }

  // Card 3: Secretariat correspondence & portal
  const email = settings?.contact_email?.trim() || '';
  const emailCard = document.createElement('article');
  emailCard.className = 'vm-info-card';
  const cTop = document.createElement('div');
  const cLbl = document.createElement('p');
  cLbl.className = 'vm-info-label';
  cLbl.textContent = 'Correspondence';
  const cTitle = document.createElement('h3');
  cTitle.className = 'vm-info-title';
  cTitle.textContent = 'Secretariat Inquiries & Team Portal';
  const cBody = document.createElement('p');
  cBody.className = 'vm-info-body';
  cBody.textContent = email
    ? `For delegation inquiries, institutional partnerships, or advisor coordination, reach the Secretariat directly at ${email}.`
    : 'Department leads and Executive Board members may sign in to manage conference operations, schedules, and applications.';
  cTop.appendChild(cLbl);
  cTop.appendChild(cTitle);
  cTop.appendChild(cBody);

  const cBottom = document.createElement('div');
  cBottom.className = 'vm-info-meta';
  if (email) {
    const mailLink = document.createElement('a');
    mailLink.className = 'vm-info-link';
    mailLink.href = `mailto:${email}`;
    mailLink.textContent = email;
    cBottom.appendChild(mailLink);
  } else {
    const portalLink = document.createElement('a');
    portalLink.className = 'vm-info-link';
    portalLink.href = '/login';
    portalLink.textContent = 'Access Team Portal';
    cBottom.appendChild(portalLink);
  }
  emailCard.appendChild(cTop);
  emailCard.appendChild(cBottom);
  grid.appendChild(emailCard);
}

function renderCommittees(
  committees?: CommitteeRecord[],
  fallbackSec?: TbaSectionContent<CommitteeItem>
) {
  const body = document.getElementById('committeesBody');
  if (!body) return;
  body.textContent = '';

  const enabled = Array.isArray(committees)
    ? committees
        .filter(item => item && item.enabled !== false && String(item.name || '').trim().length > 0)
        .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    : null;

  if (enabled !== null) {
    if (enabled.length === 0) {
      body.appendChild(
        createTbaStage(
          fallbackSec?.tbaSubtitle || 'Committees & agendas to be announced.',
          'Councils, specialized agencies, and study guides are finalized by the Executive Board and published here once confirmed.'
        )
      );
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'vm-committees-grid';

    enabled.forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'vm-committee-card';

      const top = document.createElement('div');
      top.className = 'vm-committee-top';

      const num = document.createElement('span');
      num.className = 'vm-committee-index';
      num.textContent = `Council ${String(idx + 1).padStart(2, '0')}`;
      top.appendChild(num);

      const safeLogo = safeHref(item.image_url);
      if (safeLogo) {
        const img = document.createElement('img');
        img.className = 'committee-logo';
        img.src = safeLogo;
        img.alt = `${item.name || 'Committee'} emblem`;
        img.loading = 'lazy';
        top.appendChild(img);
      }

      const h3 = document.createElement('h3');
      h3.className = 'vm-committee-title';
      h3.textContent = item.name || '';

      card.appendChild(top);
      card.appendChild(h3);

      const metaParts = [item.abbreviation, item.chamber, item.difficulty]
        .map(v => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      if (metaParts.length > 0) {
        const meta = document.createElement('p');
        meta.className = 'vm-committee-meta';
        meta.textContent = metaParts.join(' · ');
        card.appendChild(meta);
      }

      const desc = String(item.description || '').trim();
      if (desc) {
        const p = document.createElement('p');
        p.className = 'vm-committee-body';
        p.textContent = desc;
        card.appendChild(p);
      }

      if (Array.isArray(item.topics) && item.topics.length > 0) {
        const topicsLine = document.createElement('p');
        topicsLine.className = 'vm-committee-topics';
        topicsLine.textContent = `Agenda: ${item.topics.join(' · ')}`;
        card.appendChild(topicsLine);
      }

      grid.appendChild(card);
    });

    body.appendChild(grid);
    return;
  }

  // Fallback to legacy site_content.committees if committees table hasn't responded
  if (
    fallbackSec &&
    fallbackSec.showTba === false &&
    Array.isArray(fallbackSec.items) &&
    fallbackSec.items.length > 0
  ) {
    const grid = document.createElement('div');
    grid.className = 'vm-committees-grid';

    fallbackSec.items.forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'vm-committee-card';

      const top = document.createElement('div');
      top.className = 'vm-committee-top';
      const num = document.createElement('span');
      num.className = 'vm-committee-index';
      num.textContent = `Council ${String(idx + 1).padStart(2, '0')}`;
      top.appendChild(num);

      const h3 = document.createElement('h3');
      h3.className = 'vm-committee-title';
      h3.textContent = item.name || '';

      card.appendChild(top);
      card.appendChild(h3);

      if (item.details) {
        const p = document.createElement('p');
        p.className = 'vm-committee-body';
        p.textContent = item.details;
        card.appendChild(p);
      }
      grid.appendChild(card);
    });

    body.appendChild(grid);
    return;
  }

  body.appendChild(
    createTbaStage(
      fallbackSec?.tbaSubtitle || 'To be announced.',
      'Councils, specialized agencies, and study guides are curated by the Secretariat and will appear here upon release.'
    )
  );
}

function renderSchedule(
  secData?: TbaSectionContent<ScheduleItem>,
  scheduleDays?: PublicScheduleDayRow[],
  scheduleSessions?: PublicScheduleSessionRow[]
) {
  const body = document.getElementById('scheduleBody');
  if (!body) return;

  const hasTableRows =
    Array.isArray(scheduleSessions) && scheduleSessions.some(s => String(s.title || '').trim().length > 0);

  if (hasTableRows && scheduleSessions) {
    body.textContent = '';
    const dayMap = new Map<string, PublicScheduleDayRow>();
    if (Array.isArray(scheduleDays)) {
      scheduleDays.forEach(d => {
        if (d && d.id) dayMap.set(d.id, d);
      });
    }

    const activeDayIds = Array.from(
      new Set(
        scheduleSessions
          .filter(s => String(s.title || '').trim().length > 0 && s.day_id && dayMap.has(s.day_id))
          .map(s => s.day_id as string)
      )
    );

    let selectedDayId = 'all';
    const list = document.createElement('div');
    list.className = 'vm-schedule-list';

    const renderRows = () => {
      list.textContent = '';
      scheduleSessions.forEach(item => {
        if (!String(item.title || '').trim()) return;
        if (selectedDayId !== 'all' && item.day_id !== selectedDayId) return;

        const row = document.createElement('article');
        row.className = 'vm-schedule-row';

        const day = item.day_id ? dayMap.get(item.day_id) : undefined;
        const dayLabel = day ? [day.title, day.date_label].filter(Boolean).join(' · ') : '';
        const timeRange = [item.start_time, item.end_time].filter(Boolean).join(' – ');
        const timeLabel = [dayLabel, timeRange].filter(Boolean).join(' · ') || 'Session';

        const time = document.createElement('p');
        time.className = 'vm-schedule-time';
        time.textContent = timeLabel;

        const copy = document.createElement('div');
        const title = document.createElement('h3');
        title.className = 'vm-schedule-title';
        title.textContent = item.title || '';
        copy.appendChild(title);

        const detailParts = [item.location, item.description]
          .map(v => (typeof v === 'string' ? v.trim() : ''))
          .filter(Boolean);
        if (detailParts.length > 0) {
          const details = document.createElement('p');
          details.className = 'vm-schedule-details';
          details.textContent = detailParts.join(' — ');
          copy.appendChild(details);
        }

        row.appendChild(time);
        row.appendChild(copy);
        list.appendChild(row);
      });
    };

    if (activeDayIds.length > 1) {
      const tabBar = document.createElement('div');
      tabBar.className = 'vm-schedule-tabs';
      tabBar.setAttribute('role', 'tablist');
      tabBar.setAttribute('aria-label', 'Filter schedule by conference day');

      const tabOptions: Array<{ id: string; label: string }> = [
        { id: 'all', label: 'All Days' },
        ...activeDayIds.map(id => {
          const d = dayMap.get(id)!;
          return {
            id,
            label: [d.title || `Day ${d.day_number ?? ''}`.trim(), d.date_label].filter(Boolean).join(' · ')
          };
        })
      ];

      const buttons: HTMLButtonElement[] = [];
      tabOptions.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vm-schedule-tab' + (opt.id === selectedDayId ? ' is-active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(opt.id === selectedDayId));
        btn.textContent = opt.label;
        btn.addEventListener('click', () => {
          selectedDayId = opt.id;
          buttons.forEach(b => {
            const active = b === btn;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-selected', String(active));
          });
          renderRows();
        });
        buttons.push(btn);
        tabBar.appendChild(btn);
      });

      body.appendChild(tabBar);
    }

    renderRows();
    body.appendChild(list);
    return;
  }

  if (!secData) return;
  body.textContent = '';

  const showTba = secData.showTba !== false || !Array.isArray(secData.items) || secData.items.length === 0;
  if (showTba) {
    body.appendChild(
      createTbaStage(
        secData.tbaSubtitle || 'To be announced.',
        'The conference timetable—covering delegate check-in, Opening Ceremony, committee blocks, and Closing Plenary—will be released ahead of the session.'
      )
    );
    return;
  }

  const list = document.createElement('div');
  list.className = 'vm-schedule-list';

  secData.items.forEach(item => {
    const row = document.createElement('article');
    row.className = 'vm-schedule-row';

    const time = document.createElement('p');
    time.className = 'vm-schedule-time';
    time.textContent = item.dateTime || 'Session';

    const copy = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'vm-schedule-title';
    title.textContent = item.title || '';
    copy.appendChild(title);

    if (item.details) {
      const details = document.createElement('p');
      details.className = 'vm-schedule-details';
      details.textContent = item.details;
      copy.appendChild(details);
    }

    row.appendChild(time);
    row.appendChild(copy);
    list.appendChild(row);
  });

  body.appendChild(list);
}

function renderFaq(secData?: TbaSectionContent<FaqItem>, faqRows?: PublicFaqRow[]) {
  const body = document.getElementById('faqBody');
  if (!body) return;

  const normalizedRows: FaqItem[] = Array.isArray(faqRows)
    ? faqRows
        .map(row => ({
          question: String(row.question || '').trim(),
          answer: String(row.answer || '').trim()
        }))
        .filter(item => item.question.length > 0 && item.answer.length > 0)
    : [];

  const items: FaqItem[] =
    normalizedRows.length > 0
      ? normalizedRows
      : secData && secData.showTba === false && Array.isArray(secData.items)
        ? secData.items.filter(it => (it.question || '').trim().length > 0)
        : [];

  body.textContent = '';

  if (items.length === 0) {
    body.appendChild(
      createTbaStage(
        secData?.tbaSubtitle || 'To be announced.',
        'Frequently asked questions covering delegate dress code, position paper deadlines, and conference procedures will be published shortly.'
      )
    );
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'vm-faq-grid';

  items.forEach((item, idx) => {
    const card = document.createElement('article');
    card.className = 'vm-faq-item' + (idx === 0 ? ' is-open' : '');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'vm-faq-trigger';
    trigger.setAttribute('aria-expanded', idx === 0 ? 'true' : 'false');

    const q = document.createElement('span');
    q.className = 'vm-faq-q';
    q.textContent = item.question || '';

    const icon = document.createElement('span');
    icon.className = 'vm-faq-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = idx === 0 ? '−' : '+';

    trigger.appendChild(q);
    trigger.appendChild(icon);

    const panel = document.createElement('div');
    panel.className = 'vm-faq-panel';
    const inner = document.createElement('div');
    inner.className = 'vm-faq-panel-inner';
    const a = document.createElement('p');
    a.className = 'vm-faq-a';
    a.textContent = item.answer || '';
    inner.appendChild(a);
    panel.appendChild(inner);

    trigger.addEventListener('click', () => {
      const nextOpen = !card.classList.contains('is-open');
      card.classList.toggle('is-open', nextOpen);
      trigger.setAttribute('aria-expanded', String(nextOpen));
      icon.textContent = nextOpen ? '−' : '+';
    });

    card.appendChild(trigger);
    card.appendChild(panel);
    grid.appendChild(card);
  });

  body.appendChild(grid);
}

let closeEbDropdownFn: ((restoreFocus?: boolean) => void) | null = null;

function initEbDropdown() {
  const container = document.getElementById('ebDeptDropdown');
  const btn = document.getElementById('ebDropdownBtn') as HTMLButtonElement | null;
  const menu = document.getElementById('ebDropdownMenu');
  if (!container || !btn || !menu) return;

  const setOpen = (open: boolean, restoreFocus = false) => {
    btn.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    container.classList.toggle('is-open', open);
    if (!open && restoreFocus) {
      btn.focus();
    }
  };
  closeEbDropdownFn = (restoreFocus = false) => setOpen(false, restoreFocus);

  btn.addEventListener('click', () => {
    const isOpen = btn.getAttribute('aria-expanded') === 'true';
    setOpen(!isOpen);
    if (!isOpen) {
      const firstItem = menu.querySelector<HTMLButtonElement>('button[role="menuitem"]');
      firstItem?.focus();
    }
  });

  btn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      if (btn.getAttribute('aria-expanded') !== 'true') {
        e.preventDefault();
        setOpen(true);
        menu.querySelector<HTMLButtonElement>('button[role="menuitem"]')?.focus();
      }
    }
  });

  menu.addEventListener('keydown', e => {
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false, true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  });

  document.addEventListener('click', e => {
    if (!container.contains(e.target as Node)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') {
      setOpen(false, true);
    }
  });
}

function renderExecutiveBoard(departments?: EbDepartmentRecord[], members?: EbMemberRecord[]) {
  const host = document.getElementById('ebDirectory');
  const dropdownMenu = document.getElementById('ebDropdownMenu');
  if (!host) return;
  const deptList = Array.isArray(departments) && departments.length > 0 ? departments : DEFAULT_EB_DEPARTMENTS;
  const memberList = Array.isArray(members) && members.length > 0 ? members : DEFAULT_EB_MEMBERS;
  const groups = groupEbByDepartment(deptList, memberList, { includeEmpty: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  host.textContent = '';
  if (dropdownMenu) {
    dropdownMenu.textContent = '';
  }

  groups.forEach((group, idx) => {
    const deptId = `eb-dept-${idx}`;
    const deptEl = document.createElement('section');
    deptEl.id = deptId;
    deptEl.className = 'eb-dept' + (idx === 0 ? ' eb-dept--lead' : '');
    deptEl.setAttribute('aria-label', group.department.name);

    const headEl = document.createElement('div');
    headEl.className = 'eb-dept-head';

    const titleEl = document.createElement('h3');
    titleEl.className = 'eb-dept-title';
    titleEl.textContent = group.department.name;

    headEl.appendChild(titleEl);
    deptEl.appendChild(headEl);

    const listEl = document.createElement('ul');
    listEl.className = 'eb-member-list';

    group.members.forEach(member => {
      const li = document.createElement('li');
      li.className = 'eb-member-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'eb-member-name';
      nameSpan.textContent = member.full_name;

      const roleSpan = document.createElement('span');
      roleSpan.className = 'eb-member-role';
      roleSpan.textContent = member.role;

      li.appendChild(nameSpan);
      li.appendChild(roleSpan);
      listEl.appendChild(li);
    });

    deptEl.appendChild(listEl);
    host.appendChild(deptEl);

    if (dropdownMenu) {
      const menuItemLi = document.createElement('li');
      menuItemLi.setAttribute('role', 'none');

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.setAttribute('role', 'menuitem');
      menuBtn.className = 'vm-dept-dropdown-item';

      const itemName = document.createElement('span');
      itemName.textContent = group.department.name;

      const itemCount = document.createElement('span');
      itemCount.className = 'vm-dept-dropdown-count';
      itemCount.textContent = String(group.members.length);

      menuBtn.appendChild(itemName);
      menuBtn.appendChild(itemCount);

      menuBtn.addEventListener('click', () => {
        closeEbDropdownFn?.(false);
        const ebSection = document.getElementById('executive-board');
        ebSection?.classList.add('is-visible');
        deptEl.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      });

      menuItemLi.appendChild(menuBtn);
      dropdownMenu.appendChild(menuItemLi);
    }
  });
}

function renderApplications(rawSettings?: ApplicationSettings) {
  const applySection = document.getElementById('apply');
  const tracksHost = document.getElementById('applyTracks');
  const descEl = document.getElementById('applyDescription');
  const navApplyLinks = Array.from(document.querySelectorAll<HTMLElement>('a[href="#apply"]'));

  if (!applySection || !tracksHost) return;
  const settings = normalizeApplicationSettings(rawSettings ?? DEFAULT_APPLICATION_SETTINGS);

  const tracks: Array<{
    key: 'volunteer' | 'security' | 'press';
    title: string;
    note: string;
    href: string;
    open: boolean;
    buttonText: string;
  }> = [];

  if (settings.volunteer.visible) {
    tracks.push({
      key: 'volunteer',
      title: 'Volunteer Applications',
      note: 'Join the operations, runner, and committee support teams keeping every council session seamless.',
      href: '/apply?track=volunteers',
      open: settings.volunteer.open,
      buttonText: settings.volunteer.button_text
    });
  }

  if (settings.security.visible) {
    tracks.push({
      key: 'security',
      title: 'Security Applications',
      note: 'Uphold venue access standards, delegate coordination, and calm conference logistics across sessions.',
      href: '/apply?track=security',
      open: settings.security.open,
      buttonText: settings.security.button_text
    });
  }

  if (settings.press.visible) {
    tracks.push({
      key: 'press',
      title: 'Press Application',
      note: 'Capture conference photography, video coverage, and editorial dispatches across every council session.',
      href: '/apply?track=press',
      open: settings.press.open,
      buttonText: settings.press.button_text
    });
  }

  const noneVisible = tracks.length === 0;
  applySection.hidden = noneVisible;
  navApplyLinks.forEach(link => {
    link.hidden = noneVisible;
  });
  if (noneVisible) return;

  if (descEl && settings.description.trim()) {
    descEl.textContent = settings.description.trim();
  }

  tracksHost.className = tracks.length === 1 ? 'vm-apply-grid vm-apply-grid--single' : 'vm-apply-grid';
  tracksHost.textContent = '';

  tracks.forEach(track => {
    const statusLabel = formatTrackStatusLabel(track.open);
    const card = document.createElement('article');
    card.className = `vm-apply-card ${track.open ? 'is-open' : 'is-closed'}`;

    const topBlock = document.createElement('div');
    const headerRow = document.createElement('div');
    headerRow.className = 'vm-apply-card-top';

    const title = document.createElement('h3');
    title.className = 'vm-apply-track-name';
    title.textContent = track.title;

    const status = document.createElement('span');
    status.className = `vm-apply-status ${track.open ? 'is-open' : 'is-closed'}`;
    status.textContent = `Status: ${statusLabel}`;

    headerRow.appendChild(title);
    headerRow.appendChild(status);

    const note = document.createElement('p');
    note.className = 'vm-apply-card-note';
    note.textContent = track.note;

    topBlock.appendChild(headerRow);
    topBlock.appendChild(note);

    const actions = document.createElement('div');
    actions.className = 'vm-apply-card-actions';

    if (track.open) {
      const link = document.createElement('a');
      link.className = 'vm-btn-primary';
      link.href = track.href;
      link.textContent = track.buttonText;
      actions.appendChild(link);
    } else {
      const closedBtn = document.createElement('button');
      closedBtn.type = 'button';
      closedBtn.className = 'vm-btn-disabled';
      closedBtn.disabled = true;
      closedBtn.textContent = `${track.buttonText} (${statusLabel})`;
      actions.appendChild(closedBtn);
    }

    card.appendChild(topBlock);
    card.appendChild(actions);
    tracksHost.appendChild(card);
  });
}

function renderSiteSettings(settings?: SiteSettings, hero?: HeroContent) {
  if (!settings) return;
  if (settings.site_name) {
    document.title = settings.site_name;
    const navBrand = document.querySelector('.vm-brand-text');
    if (navBrand) navBrand.textContent = settings.site_name;
    const footerBrand = document.querySelector('.footer-brand h2');
    if (footerBrand) footerBrand.textContent = settings.site_name;
    const wordmark = document.querySelector('.footer-wordmark');
    if (wordmark) wordmark.textContent = settings.site_name.toUpperCase();
  }
  const footerTagline = document.querySelector('.vm-footer-tagline');
  if (footerTagline && hero?.tagline) {
    footerTagline.textContent = hero.tagline;
  }
  const footerContact = document.getElementById('footerContactLink') as HTMLAnchorElement | null;
  if (footerContact) {
    const email = settings.contact_email?.trim() || '';
    if (email) {
      footerContact.href = `mailto:${email}`;
      footerContact.textContent = email;
      footerContact.hidden = false;
    } else {
      footerContact.hidden = true;
    }
  }
}

function initSectionReveal() {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('.vm-reveal'));
  if (targets.length === 0) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceMotion.matches || typeof IntersectionObserver === 'undefined') {
    targets.forEach(el => el.classList.add('is-visible'));
    return;
  }

  document.documentElement.classList.add('vm-anim-ready');

  const revealVisible = () => {
    const vh = window.innerHeight || 800;
    targets.forEach(el => {
      if (el.classList.contains('is-visible')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > -40) {
        el.classList.add('is-visible');
      }
    });
  };

  const io = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px -4% 0px', threshold: 0.01 }
  );

  targets.forEach(el => io.observe(el));
  window.addEventListener('scroll', revealVisible, { passive: true });
  window.addEventListener('hashchange', revealVisible);
  revealVisible();
}

export function initPublicSite() {
  const bgVideoCtrl = initScrollBackgroundVideo();
  initHeroStatueTilt();
  initHeroLetterLift();
  initMarquee();
  initNavigationAndProgress();
  initEbDropdown();
  initSectionReveal();

  // Render default EB & Application cards immediately before network response resolves
  renderExecutiveBoard(DEFAULT_EB_DEPARTMENTS, DEFAULT_EB_MEMBERS);
  renderApplications(DEFAULT_APPLICATION_SETTINGS);

  window.__veritasApplyPublicData = (rawPayload: unknown) => {
    const payload = (rawPayload || {}) as PublicSitePayload;
    const content = payload.content;
    if (content) {
      renderHero(content.hero);
      renderAbout(content.about);
      renderConferenceInfo(content.register, content.settings);
      if (!Array.isArray(payload.committees)) {
        renderCommittees(undefined, content.committees);
      }
      renderSchedule(content.schedule, payload.scheduleDays, payload.scheduleSessions);
      renderFaq(content.faq, payload.faqs);
      if (content.application_settings) {
        renderApplications(content.application_settings);
      }
      renderSiteSettings(content.settings, content.hero);
    } else {
      if (Array.isArray(payload.scheduleDays) || Array.isArray(payload.scheduleSessions)) {
        renderSchedule(undefined, payload.scheduleDays, payload.scheduleSessions);
      }
      if (Array.isArray(payload.faqs)) {
        renderFaq(undefined, payload.faqs);
      }
    }
    if (Array.isArray(payload.committees)) {
      renderCommittees(payload.committees, content?.committees);
    }
    if (Array.isArray(payload.ebDepartments) && Array.isArray(payload.ebMembers)) {
      renderExecutiveBoard(payload.ebDepartments, payload.ebMembers);
    }
    if (payload.teamCards) {
      renderSecretariat(payload.teamCards);
    }
  };

  window.__veritasSetPortalMode = (isPortal: boolean) => {
    document.documentElement.classList.toggle('is-portal-route', isPortal);
    bgVideoCtrl.setPaused(isPortal);
  };
}

initPublicSite();
