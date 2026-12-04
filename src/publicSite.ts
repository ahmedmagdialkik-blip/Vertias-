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
  resolveInitialMode,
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

declare global {
  interface Window {
    __veritasApplyPublicData?: (payload: unknown) => void;
    __veritasSetPortalMode?: (isPortal: boolean, options?: { skipIntro?: boolean }) => void;
    __veritasReplayIntro?: () => void;
  }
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

function createEditorialTba(kicker: string, titleText: string, note: string, variant: 'committees' | 'schedule' | 'faq'): HTMLElement {
  if (variant === 'schedule') {
    const wrap = document.createElement('div');
    wrap.className = 'vm-schedule-tba-split';

    const meta = document.createElement('div');
    meta.className = 'vm-schedule-tba-meta';
    const s1 = document.createElement('span');
    s1.textContent = 'Day I – Day III';
    const s2 = document.createElement('span');
    s2.textContent = kicker || 'Provisional Timetable';
    meta.appendChild(s1);
    meta.appendChild(s2);

    const main = document.createElement('div');
    main.className = 'vm-schedule-tba-main';
    const k = document.createElement('p');
    k.className = 'vm-tba-kicker';
    k.textContent = kicker || 'Provisional Itinerary';
    const h3 = document.createElement('h3');
    h3.className = 'vm-tba-title';
    h3.textContent = titleText || 'Timetable To Be Announced';
    const p = document.createElement('p');
    p.className = 'vm-tba-prose';
    p.textContent = note;
    main.appendChild(k);
    main.appendChild(h3);
    main.appendChild(p);

    wrap.appendChild(meta);
    wrap.appendChild(main);
    return wrap;
  }

  if (variant === 'faq') {
    const wrap = document.createElement('div');
    wrap.className = 'vm-faq-tba-open';
    const k = document.createElement('p');
    k.className = 'vm-tba-kicker vm-tba-kicker--light';
    k.textContent = kicker || 'Editorial Handbook Pending';
    const h3 = document.createElement('h3');
    h3.className = 'vm-tba-title';
    h3.textContent = titleText || 'Frequently Asked Questions Forthcoming';
    const p = document.createElement('p');
    p.className = 'vm-tba-prose';
    p.textContent = note;
    wrap.appendChild(k);
    wrap.appendChild(h3);
    wrap.appendChild(p);
    return wrap;
  }

  const stage = document.createElement('div');
  stage.className = 'vm-editorial-tba';

  const left = document.createElement('div');
  left.className = 'vm-editorial-tba-display';
  const word = document.createElement('span');
  word.className = 'vm-tba-giant';
  word.textContent = 'TBA';
  const rule = document.createElement('span');
  rule.className = 'vm-tba-rule';
  rule.setAttribute('aria-hidden', 'true');
  left.appendChild(word);
  left.appendChild(rule);

  const right = document.createElement('div');
  right.className = 'vm-editorial-tba-copy';
  const h3 = document.createElement('h3');
  h3.className = 'vm-tba-title';
  h3.textContent = titleText || 'Councils & Study Guides Forthcoming';
  const p = document.createElement('p');
  p.className = 'vm-tba-prose';
  p.textContent = note;
  right.appendChild(h3);
  right.appendChild(p);

  stage.appendChild(left);
  stage.appendChild(right);
  return stage;
}

/* ============================================================================
   UNIFIED ANIMATED BACKGROUND (Globe + Drifting Laurel Leaves) + EMBLEM INTRO
   Restored & unified from veritas-intro_ed13e1d6.html without duplicate loops
   ============================================================================ */
function initOriginalBackdropAndIntro(): {
  setPortalPaused: (paused: boolean, skipIntro?: boolean) => void;
  replayIntro: () => void;
} {
  const canvas = document.getElementById('globe') as HTMLCanvasElement | null;
  const ctx = canvas ? canvas.getContext('2d') : null;
  const leavesHost = document.getElementById('leaves');
  const introEl = document.getElementById('veritasIntro');
  const stageEl = document.getElementById('introStage') as HTMLElement | null;
  const leftLaurel = document.getElementById('introLeftLaurel') as HTMLElement | null;
  const rightLaurel = document.getElementById('introRightLaurel') as HTMLElement | null;
  const centerStatue = document.getElementById('introCenterStatue') as HTMLElement | null;
  const ringOuter = document.getElementById('introRingOuter') as SVGCircleElement | null;
  const ringInner = document.getElementById('introRingInner') as SVGCircleElement | null;
  const captionEl = document.getElementById('introWordmark');
  const skipBtn = document.getElementById('skipIntroBtn') as HTMLButtonElement | null;
  const enterBtn = document.getElementById('enterSiteBtn') as HTMLButtonElement | null;
  const replayBtn = document.getElementById('replayIntroBtn') as HTMLButtonElement | null;
  const navLogoTarget = document.getElementById('navLogoTarget');
  const siteEl = document.getElementById('site');
  const navEl = document.getElementById('nav');

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneQuery = window.matchMedia('(max-width: 767px)');
  const finePointerQuery = window.matchMedia('(pointer: fine) and (hover: hover)');

  const ease = {
    io: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t: number) => 1 - Math.pow(1 - t, 3),
    sine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
    lin: (t: number) => t
  };

  interface LeafItem {
    el: HTMLDivElement;
    d: number;
    x: number;
    y: number;
    sp: number;
    ph: number;
    am: number;
    rt: number;
    rs: number;
    sc: number;
    opacity: number;
    targetOpacity: number;
  }

  const leaves: LeafItem[] = [];
  const buildLeaves = () => {
    if (!leavesHost) return;
    leavesHost.textContent = '';
    leaves.length = 0;
    const count = phoneQuery.matches ? 8 : 16;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;

    for (let i = 0; i < count; i++) {
      const w = (phoneQuery.matches ? 22 : 26) + Math.random() * (phoneQuery.matches ? 28 : 42);
      const d = Math.random();
      const el = document.createElement('div');
      el.className = 'leaf';
      el.innerHTML = `<svg width="${w.toFixed(1)}" height="${(w * 0.45).toFixed(1)}" viewBox="0 0 60 27" aria-hidden="true"><path d="M2 14C14 1 40 0 58 13 40 27 14 27 2 14Z" fill="#2F6B34"/><path d="M4 14H56" stroke="#BAB1A0" stroke-width="1" opacity=".62"/></svg>`;
      if (!phoneQuery.matches && d > 0.25) {
        el.style.filter = `blur(${(d * 1.9).toFixed(2)}px)`;
      }
      leavesHost.appendChild(el);
      const baseOp = 0.2 + d * 0.34;
      leaves.push({
        el,
        d,
        x: Math.random() * vw,
        y: Math.random() * vh,
        sp: 11 + Math.random() * 17,
        ph: Math.random() * Math.PI * 2,
        am: 26 + Math.random() * 44,
        rt: Math.random() * 360,
        rs: (Math.random() - 0.5) * 14,
        sc: 0.6 + d * 0.65,
        opacity: 0,
        targetOpacity: baseOp
      });
    }
  };
  buildLeaves();

  // Globe state synced across intro and homepage scroll
  const globeState = {
    x: 0.5,
    y: 0.5,
    R: 0.27,
    a: 0.22,
    rot: 0,
    boost: 0,
    free: true,
    Rpx: Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.58,
    arcDraw: 1,
    inkMix: 0 // 0 = cream stroke (dark surface), 1 = ink stroke (light surface / intro)
  };

  let mouseX = 0;
  let mouseY = 0;
  let lastScrollY = window.scrollY;
  let portalPaused = document.documentElement.classList.contains('is-portal-route');
  let introActive = false;
  let introLeaving = false;
  let introRafId = 0;
  let autoAdvanceTimer: number | null = null;
  let bgRafId = 0;
  let lastFrameTime = performance.now();
  let surfaceCheckAccum = 0;
  let targetInkMix = 1;

  const surfaceSections = Array.from(document.querySelectorAll<HTMLElement>('[data-surface]'));

  const detectCenterSurface = (): number => {
    if (introActive) return 1;
    const probeY = (window.innerHeight || 800) * 0.5;
    for (const sec of surfaceSections) {
      if (sec.hidden) continue;
      const rect = sec.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom >= probeY) {
        const surface = sec.dataset.surface;
        return surface === 'cream' || surface === 'taupe' ? 1 : 0;
      }
    }
    return 0;
  };

  const sizeCanvas = () => {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (globeState.free && !introActive) {
      globeState.Rpx = Math.max(w, h) * 0.56;
    }
  };
  sizeCanvas();

  const getStageSize = () => {
    if (stageEl) {
      const w = stageEl.getBoundingClientRect().width;
      if (w > 20) return w;
    }
    return Math.min(window.innerWidth || 1280, window.innerHeight || 800) * 0.76;
  };

  const drawGlobe = () => {
    if (!ctx) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    ctx.clearRect(0, 0, w, h);
    if (globeState.a <= 0.002) return;

    const S = globeState.free ? globeState.Rpx : getStageSize() * globeState.R;
    const X = w * globeState.x;
    const Y = h * globeState.y;
    const tilt = -0.38;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);

    // Smoothly interpolate between light-surface ink lines (#1A1217) and dark-surface cream/sage lines (#EDE6D6)
    const m = globeState.inkMix;
    const r = Math.round(237 + (26 - 237) * m);
    const g = Math.round(230 + (18 - 230) * m);
    const b = Math.round(214 + (23 - 214) * m);

    const project = (lat: number, lon: number): [number, number, number] => {
      const l = lon + globeState.rot;
      const cl = Math.cos(lat);
      const x = cl * Math.sin(l);
      const y = Math.sin(lat);
      const z = cl * Math.cos(l);
      return [X + x * S, Y - (y * ct - z * st) * S, y * st + z * ct];
    };

    const drawCurve = (fn: (t: number) => [number, number, number], maxSteps = 64) => {
      let prev: [number, number, number] | null = null;
      const limit = Math.max(2, Math.floor(maxSteps * globeState.arcDraw));
      for (let i = 0; i <= limit; i++) {
        const p = fn(i / maxSteps);
        if (prev) {
          const depthAlpha = ((p[2] + prev[2]) / 2 > 0 ? 0.56 : 0.16) * globeState.a;
          ctx.strokeStyle = `rgba(${r},${g},${b},${depthAlpha.toFixed(3)})`;
          ctx.lineWidth = m > 0.5 ? 1 : 1.05;
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
        }
        prev = p;
      }
    };

    // Latitude rings
    for (let k = -4; k <= 4; k++) {
      const lat = (k * Math.PI) / 10;
      drawCurve(t => project(lat, t * Math.PI * 2), 64);
    }
    // Longitude meridians
    for (let k = 0; k < 12; k++) {
      const lon = (k * Math.PI) / 6;
      drawCurve(t => project(-Math.PI / 2 + t * Math.PI, lon), 48);
    }

    // Crisp outer horizon ring drawing progressively in Step 1
    if (globeState.arcDraw > 0.02) {
      ctx.strokeStyle = `rgba(${r},${g},${b},${(0.36 * globeState.a).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(X, Y, S, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * globeState.arcDraw);
      ctx.stroke();
    }
  };

  const renderLeavesStaticOrStep = (dt: number, now: number, freezeMotion: boolean) => {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    leaves.forEach(l => {
      if (!freezeMotion) {
        l.y += l.sp * dt * (0.6 + l.d);
        l.rt += l.rs * dt;
        if (l.y > h + 60) {
          l.y = -60;
          l.x = Math.random() * w;
        }
      }
      const swayX = freezeMotion ? 0 : Math.sin(now / 2600 + l.ph) * l.am - mouseX * 52 * l.d;
      const swayY = freezeMotion ? 0 : -mouseY * 32 * l.d;
      const px = l.x + swayX;
      const py = l.y + swayY;
      l.el.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) rotate(${l.rt.toFixed(1)}deg) scale(${l.sc.toFixed(2)})`;
      const desiredOp = introActive && !introLeaving ? 0 : l.targetOpacity;
      l.opacity += (desiredOp - l.opacity) * (freezeMotion ? 1 : Math.min(1, dt * 3));
      l.el.style.opacity = l.opacity.toFixed(3);
    });
  };

  const stopBgLoop = () => {
    if (bgRafId) {
      cancelAnimationFrame(bgRafId);
      bgRafId = 0;
    }
  };

  const tickBackground = (now: number) => {
    bgRafId = 0;
    if (portalPaused || document.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (reduceMotionQuery.matches && !introActive) {
      globeState.inkMix = detectCenterSurface();
      globeState.a = 0.16;
      globeState.arcDraw = 1;
      drawGlobe();
      renderLeavesStaticOrStep(0, now, true);
      return;
    }

    // Update section contrast probe smoothly
    surfaceCheckAccum += dt;
    if (surfaceCheckAccum > 0.12) {
      surfaceCheckAccum = 0;
      targetInkMix = detectCenterSurface();
    }
    globeState.inkMix += (targetInkMix - globeState.inkMix) * Math.min(1, dt * 5);

    globeState.rot += (0.21 * dt + globeState.boost * 0.35);
    globeState.boost *= 0.93;
    drawGlobe();
    renderLeavesStaticOrStep(dt, now, reduceMotionQuery.matches);

    bgRafId = requestAnimationFrame(tickBackground);
  };

  const startBgLoop = () => {
    if (portalPaused || document.hidden || bgRafId) return;
    lastFrameTime = performance.now();
    bgRafId = requestAnimationFrame(tickBackground);
  };

  // --- Intro Sequence Helpers ---
  const clearIntroTimers = () => {
    if (introRafId) {
      cancelAnimationFrame(introRafId);
      introRafId = 0;
    }
    if (autoAdvanceTimer !== null) {
      window.clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  };

  const resetIntroVisuals = () => {
    if (leftLaurel) leftLaurel.style.setProperty('--p', '0%');
    if (rightLaurel) rightLaurel.style.setProperty('--p', '0%');
    if (centerStatue) {
      centerStatue.style.opacity = '0';
      centerStatue.style.clipPath = 'circle(0% at 50% 52%)';
      centerStatue.style.transform = 'scale(0.93)';
    }
    if (ringOuter) {
      ringOuter.style.strokeDashoffset = '680';
      ringOuter.style.opacity = '1';
    }
    if (ringInner) {
      ringInner.style.strokeDashoffset = '642';
      ringInner.style.opacity = '1';
    }
    if (stageEl) {
      stageEl.style.transform = 'translate3d(0px,0px,0) scale(1)';
      stageEl.style.opacity = '1';
    }
    captionEl?.classList.remove('is-visible');
    introEl?.classList.remove('is-leaving');
  };

  const finishIntroToSite = (immediate = false) => {
    if (!introActive && !document.documentElement.classList.contains('vm-intro-pending')) return;
    if (introLeaving && !immediate) return;
    introLeaving = true;
    clearIntroTimers();

    document.documentElement.classList.remove('vm-intro-pending');
    if (siteEl) {
      siteEl.style.visibility = 'visible';
      siteEl.style.opacity = '1';
    }
    if (navEl) {
      navEl.style.visibility = 'visible';
      navEl.style.opacity = '1';
    }

    if (immediate || reduceMotionQuery.matches) {
      introActive = false;
      introLeaving = false;
      document.documentElement.classList.remove('vm-intro-active');
      document.body.classList.add('site-ready');
      if (introEl) introEl.hidden = true;
      resetIntroVisuals();
      globeState.free = true;
      globeState.x = 0.5;
      globeState.y = 0.5;
      globeState.Rpx = Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.56;
      globeState.a = 0.2;
      globeState.arcDraw = 1;
      globeState.inkMix = detectCenterSurface();
      startBgLoop();
      window.dispatchEvent(new Event('intro:complete'));
      return;
    }

    // Continuous handoff animation: emblem shrinks cleanly toward nav crest while globe expands to viewport backdrop
    const stageRect = stageEl?.getBoundingClientRect();
    const targetRect = navLogoTarget?.getBoundingClientRect();
    const dx =
      stageRect && targetRect
        ? targetRect.left + targetRect.width / 2 - (stageRect.left + stageRect.width / 2)
        : 0;
    const dy =
      stageRect && targetRect
        ? targetRect.top + targetRect.height / 2 - (stageRect.top + stageRect.height / 2)
        : 0;
    const sc =
      stageRect && targetRect && stageRect.width > 0
        ? Math.max(0.06, targetRect.width / stageRect.width)
        : 0.08;

    const startRpx = getStageSize() * globeState.R;
    const endRpx = Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.56;
    const startA = globeState.a;
    const startY = globeState.y;
    const startTime = performance.now();
    const handoffDur = 1150;

    globeState.free = true;
    introEl?.classList.add('is-leaving');
    captionEl?.classList.remove('is-visible');

    const stepHandoff = (now: number) => {
      const p = Math.min(1, (now - startTime) / handoffDur);
      const e = ease.io(p);

      if (stageEl) {
        stageEl.style.transform = `translate3d(${(dx * e).toFixed(1)}px,${(dy * e).toFixed(1)}px,0) scale(${(1 + (sc - 1) * e).toFixed(4)})`;
        stageEl.style.opacity = String(Math.max(0, 1 - Math.max(0, (p - 0.35) / 0.65)));
      }
      globeState.Rpx = startRpx + (endRpx - startRpx) * e;
      globeState.y = startY + (0.5 - startY) * e;
      globeState.a = startA + (0.2 - startA) * e;
      globeState.inkMix = 1 + (detectCenterSurface() - 1) * e;

      if (p < 1) {
        introRafId = requestAnimationFrame(stepHandoff);
      } else {
        introActive = false;
        introLeaving = false;
        document.documentElement.classList.remove('vm-intro-active');
        document.body.classList.add('site-ready');
        if (introEl) introEl.hidden = true;
        resetIntroVisuals();
        window.dispatchEvent(new Event('intro:complete'));
      }
    };

    introRafId = requestAnimationFrame(stepHandoff);
  };

  const runIntroSequence = (isManualReplay = false) => {
    if (portalPaused || !introEl) {
      finishIntroToSite(true);
      return;
    }

    clearIntroTimers();
    resetIntroVisuals();

    introActive = true;
    introLeaving = false;
    document.documentElement.classList.remove('vm-intro-pending');
    document.documentElement.classList.add('vm-intro-active');
    introEl.hidden = false;

    const mobileStage = phoneQuery.matches;
    globeState.free = false;
    globeState.x = 0.5;
    globeState.y = mobileStage ? 0.42 : 0.46;
    globeState.R = 0.27;
    globeState.inkMix = 1;

    // If reduced motion is enabled and user triggers manual Replay Intro, show the clean emblem ceremony without intense sweeps
    if (reduceMotionQuery.matches && isManualReplay) {
      globeState.a = 0.48;
      globeState.arcDraw = 1;
      if (ringOuter) ringOuter.style.strokeDashoffset = '0';
      if (ringInner) ringInner.style.strokeDashoffset = '0';
      if (leftLaurel) leftLaurel.style.setProperty('--p', '118%');
      if (rightLaurel) rightLaurel.style.setProperty('--p', '118%');
      if (centerStatue) {
        centerStatue.style.opacity = '1';
        centerStatue.style.clipPath = 'circle(75% at 50% 52%)';
        centerStatue.style.transform = 'scale(1)';
      }
      captionEl?.classList.add('is-visible');
      drawGlobe();
      enterBtn?.focus();
      return;
    }

    startBgLoop();

    const startTime = performance.now();
    // 6-step timeline matching original veritas-intro (~5.4s formation -> caption -> enter/auto-handoff):
    // 0.0–1.3s: Circular globe outline draws itself & wireframe fades in
    // 0.6–2.9s: Two green laurel branches grow smoothly upward
    // 1.8–3.9s: Original Statue of Liberty & crest reveal cleanly from center
    // 3.6–4.4s: Complete emblem locks + VERITAS MUN wordmark & CTA appear
    // ~6.2s: Auto-transitions into the homepage unless user clicks Enter or Skip first
    const stepIntro = (now: number) => {
      if (!introActive || introLeaving) return;
      const t = (now - startTime) / 1000;

      // 1. Circular globe outline + wireframe draw
      const pGlobeDraw = Math.min(1, Math.max(0, t / 1.35));
      const eGlobeDraw = ease.io(pGlobeDraw);
      globeState.arcDraw = eGlobeDraw;
      globeState.a =
        t < 3.1
          ? 0.88 * ease.sine(Math.min(1, t / 1.4))
          : 0.88 - 0.44 * ease.sine(Math.min(1, (t - 3.1) / 1.4));

      if (ringOuter) {
        ringOuter.style.strokeDashoffset = (680 * (1 - eGlobeDraw)).toFixed(1);
      }
      if (ringInner) {
        const pInner = ease.io(Math.min(1, Math.max(0, (t - 0.12) / 1.35)));
        ringInner.style.strokeDashoffset = (642 * (1 - pInner)).toFixed(1);
      }

      // 2. Twin green laurel branches growing upward
      if (leftLaurel) {
        const pLeft = ease.io(Math.min(1, Math.max(0, (t - 0.55) / 2.25)));
        leftLaurel.style.setProperty('--p', `${(pLeft * 118).toFixed(1)}%`);
      }
      if (rightLaurel) {
        const pRight = ease.io(Math.min(1, Math.max(0, (t - 0.75) / 2.25)));
        rightLaurel.style.setProperty('--p', `${(pRight * 118).toFixed(1)}%`);
      }

      // 3 & 4. Statue of Liberty artwork & complete emblem reveal
      if (centerStatue && t >= 1.75) {
        const pCenterOp = ease.lin(Math.min(1, (t - 1.75) / 1.0));
        const pCenterClip = ease.io(Math.min(1, (t - 1.75) / 2.0));
        const pCenterScale = ease.out(Math.min(1, (t - 1.75) / 2.3));
        centerStatue.style.opacity = pCenterOp.toFixed(3);
        centerStatue.style.clipPath = `circle(${(pCenterClip * 75).toFixed(1)}% at 50% 52%)`;
        centerStatue.style.transform = `scale(${(0.93 + 0.07 * pCenterScale).toFixed(4)})`;
      }

      // 5. VERITAS MUN wordmark & Enter CTA appear
      if (t >= 3.6 && captionEl && !captionEl.classList.contains('is-visible')) {
        captionEl.classList.add('is-visible');
      }

      if (t < 4.5) {
        introRafId = requestAnimationFrame(stepIntro);
      } else {
        // Complete formation
        if (!autoAdvanceTimer) {
          autoAdvanceTimer = window.setTimeout(() => {
            finishIntroToSite(false);
          }, 1900);
        }
      }
    };

    introRafId = requestAnimationFrame(stepIntro);
  };

  // Event listeners for controls & environment
  skipBtn?.addEventListener('click', () => finishIntroToSite(false));
  enterBtn?.addEventListener('click', () => finishIntroToSite(false));
  replayBtn?.addEventListener('click', () => {
    runIntroSequence(true);
  });

  window.addEventListener('keydown', e => {
    if (!introActive) return;
    if (e.key === 'Escape' || e.key === 'Enter') {
      finishIntroToSite(false);
    }
  });

  window.addEventListener(
    'scroll',
    () => {
      const sy = window.scrollY;
      globeState.boost = Math.min(0.06, globeState.boost + Math.abs(sy - lastScrollY) * 0.00055);
      lastScrollY = sy;
    },
    { passive: true }
  );

  window.addEventListener(
    'pointermove',
    e => {
      if (!finePointerQuery.matches || e.pointerType === 'touch') return;
      mouseX = e.clientX / (window.innerWidth || 1) - 0.5;
      mouseY = e.clientY / (window.innerHeight || 1) - 0.5;
    },
    { passive: true }
  );

  window.addEventListener(
    'resize',
    () => {
      sizeCanvas();
      if (leaves.length !== (phoneQuery.matches ? 8 : 16)) {
        buildLeaves();
      }
      if (reduceMotionQuery.matches && !portalPaused) {
        drawGlobe();
      }
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopBgLoop();
    } else if (!portalPaused) {
      startBgLoop();
    }
  });

  // Initial Startup Decision via shared resolveInitialMode
  const initialMode = portalPaused
    ? 'site'
    : resolveInitialMode(window.location.search, reduceMotionQuery.matches);

  if (!portalPaused) {
    if (initialMode === 'intro') {
      const startIntro = () => runIntroSequence(false);
      if (document.fonts && typeof document.fonts.ready?.then === 'function') {
        Promise.race([
          document.fonts.ready,
          new Promise(resolve => window.setTimeout(resolve, 1200))
        ]).then(startIntro);
      } else {
        startIntro();
      }
    } else {
      finishIntroToSite(true);
      startBgLoop();
    }
  }

  return {
    setPortalPaused: (nextPaused: boolean, skipIntro = false) => {
      portalPaused = nextPaused;
      if (nextPaused) {
        clearIntroTimers();
        stopBgLoop();
        introActive = false;
        document.documentElement.classList.remove('vm-intro-pending', 'vm-intro-active');
        if (introEl) introEl.hidden = true;
      } else {
        if (skipIntro) {
          finishIntroToSite(true);
        }
        startBgLoop();
      }
    },
    replayIntro: () => {
      if (portalPaused) return;
      runIntroSequence(true);
    }
  };
}

function initScrollBackgroundVideo(): { setPaused: (paused: boolean) => void } {
  const maybeVideo = document.getElementById('bgVideo') as HTMLVideoElement | null;
  if (!maybeVideo) {
    return { setPaused: () => {} };
  }
  const video: HTMLVideoElement = maybeVideo;

  const LERP_FACTOR = 0.08;
  const MIN_TIME_DELTA_SEC = 0.016;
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
    } else if (!document.hidden) {
      offset += 16 * dt;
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

  drawer?.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
    link.addEventListener('click', () => {
      if (!link.getAttribute('href')?.startsWith('#')) {
        setDrawerOpen(false);
      }
    });
  });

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
      wordSpan.className = wi > 0 ? 'hero-word hero-word--offset' : 'hero-word';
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

function buildSecretariatFigure(card: TeamCardRow, className: string): HTMLElement {
  const fig = document.createElement('figure');
  fig.className = className;

  const img = document.createElement('img');
  const cleanUrl = safeHref(card.photo_url);
  if (cleanUrl) {
    img.src = cleanUrl;
  } else {
    fig.classList.add('is-missing');
  }
  img.alt = card.full_name ? `${card.full_name}${card.title ? ` — ${card.title}` : ''}` : 'Secretariat officer';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => fig.classList.add('is-missing'));

  const fallback = document.createElement('span');
  fallback.className = 'secretariat-photo-fallback';
  fallback.textContent = card.full_name || 'Secretariat Portrait';

  fig.appendChild(img);
  fig.appendChild(fallback);
  return fig;
}

function renderSecretariat(cards?: TeamCardRow[]) {
  const host = document.getElementById('secretariatGrid');
  if (!host || !Array.isArray(cards) || cards.length === 0) return;
  host.textContent = '';

  const [leadCard, ...restCards] = cards;

  // Lead Asymmetric Photograph-and-Text Plate
  const lead = document.createElement('article');
  lead.className = 'vm-sec-lead';

  lead.appendChild(buildSecretariatFigure(leadCard, 'vm-sec-plate'));

  const leadText = document.createElement('div');
  leadText.className = 'vm-sec-lead-text';

  const figBar = document.createElement('div');
  figBar.className = 'vm-sec-figure-bar';
  const ord = document.createElement('span');
  ord.className = 'vm-sec-ordinal';
  ord.textContent = 'Plate 01';
  const rule = document.createElement('span');
  rule.className = 'vm-sec-rule';
  rule.setAttribute('aria-hidden', 'true');
  figBar.appendChild(ord);
  figBar.appendChild(rule);

  const leadName = document.createElement('h3');
  leadName.className = 'vm-sec-lead-name';
  leadName.textContent = leadCard.full_name || '';

  const leadRole = document.createElement('p');
  leadRole.className = 'vm-sec-lead-role';
  leadRole.textContent = leadCard.title || '';

  const leadQuote = document.createElement('p');
  leadQuote.className = 'vm-sec-lead-quote';
  leadQuote.textContent = '“Principled administration, academic integrity, and disciplined execution across every chamber.”';

  const leadCap = document.createElement('p');
  leadCap.className = 'vm-sec-lead-caption';
  leadCap.textContent =
    'Oversees conference standards, executive directorate coordination, and parliamentary impartiality for every delegate delegation.';

  leadText.appendChild(figBar);
  leadText.appendChild(leadName);
  leadText.appendChild(leadRole);
  leadText.appendChild(leadQuote);
  leadText.appendChild(leadCap);
  lead.appendChild(leadText);
  host.appendChild(lead);

  if (restCards.length > 0) {
    const diptych = document.createElement('div');
    diptych.className = 'vm-sec-diptych';

    restCards.forEach((card, idx) => {
      const article = document.createElement('article');
      const isElevated = idx % 2 === 0;
      article.className = `vm-sec-portrait ${isElevated ? 'vm-sec-portrait--elevated' : 'vm-sec-portrait--offset'}`;

      const fig = buildSecretariatFigure(
        card,
        `vm-sec-plate ${isElevated ? 'vm-sec-plate--tall' : 'vm-sec-plate--portrait'}`
      );
      article.appendChild(fig);

      const cap = document.createElement('div');
      cap.className = 'vm-sec-caption';

      const plateOrd = document.createElement('span');
      plateOrd.className = 'vm-sec-ordinal';
      plateOrd.textContent = `Plate ${String(idx + 2).padStart(2, '0')}`;

      const name = document.createElement('h3');
      name.className = 'vm-sec-name';
      name.textContent = card.full_name || '';

      const role = document.createElement('p');
      role.className = 'vm-sec-role';
      role.textContent = card.title || '';

      cap.appendChild(plateOrd);
      cap.appendChild(name);
      cap.appendChild(role);
      article.appendChild(cap);
      diptych.appendChild(article);
    });

    host.appendChild(diptych);
  }
}

function renderConferenceInfo(
  registerSec?: TbaSectionContent<RegisterItem>,
  settings?: SiteSettings
) {
  const host = document.getElementById('conferenceInfoGrid');
  if (!host) return;

  const hasPublishedInfo =
    registerSec &&
    registerSec.showTba === false &&
    Array.isArray(registerSec.items) &&
    registerSec.items.length > 0;

  host.textContent = '';

  const appendRow = (indexText: string, title: string, body: string, metaText: string, linkUrl?: string, linkLabel?: string) => {
    const row = document.createElement('article');
    row.className = 'vm-dossier-row';

    const idxCol = document.createElement('div');
    idxCol.className = 'vm-dossier-row-idx';
    idxCol.textContent = indexText;

    const mainCol = document.createElement('div');
    mainCol.className = 'vm-dossier-row-main';

    const h3 = document.createElement('h3');
    h3.className = 'vm-dossier-row-title';
    h3.textContent = title;

    const p = document.createElement('p');
    p.className = 'vm-dossier-row-body';
    p.textContent = body;

    const meta = document.createElement('p');
    meta.className = 'vm-dossier-row-meta';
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
      meta.appendChild(a);
    } else {
      meta.textContent = metaText;
    }

    mainCol.appendChild(h3);
    mainCol.appendChild(p);
    mainCol.appendChild(meta);

    row.appendChild(idxCol);
    row.appendChild(mainCol);
    host.appendChild(row);
  };

  appendRow(
    'Protocol 01',
    'Parliamentary Format & Debate',
    'Delegates convene across structured General Assemblies, specialized bodies, and fast-moving crisis councils guided by Veritas Rules of Procedure, formal position papers, and collaborative resolution drafting.',
    'In-Person Diplomatic Sessions'
  );

  if (hasPublishedInfo && registerSec) {
    registerSec.items.forEach((item, idx) => {
      appendRow(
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
    appendRow(
      'Logistics 02',
      'Dates, Venue & Delegate Registration',
      subtitle,
      'Venue & Dates: To Be Announced'
    );
  }

  const email = settings?.contact_email?.trim() || '';
  if (email) {
    appendRow(
      'Dispatch 03',
      'Secretariat Inquiries & Team Portal',
      `For delegation inquiries, institutional partnerships, or advisor coordination, reach the Secretariat directly at ${email}.`,
      email,
      `mailto:${email}`,
      email
    );
  } else {
    appendRow(
      'Dispatch 03',
      'Secretariat Inquiries & Team Portal',
      'Department leads and Executive Board members may sign in to manage conference operations, schedules, and applications.',
      'Access Team Portal',
      '/login',
      'Access Team Portal'
    );
  }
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

  const renderEditorialList = (items: CommitteeRecord[]) => {
    const wrap = document.createElement('div');
    wrap.className = 'vm-comm-monograph';

    const [featured, ...rest] = items;

    // Featured Lead Council Monograph
    const featEl = document.createElement('article');
    featEl.className = 'vm-comm-feature';

    const featHead = document.createElement('div');
    featHead.className = 'vm-comm-feature-head';

    const featNum = document.createElement('span');
    featNum.className = 'vm-comm-num';
    featNum.textContent = '01';
    featHead.appendChild(featNum);

    const safeLogo = safeHref(featured.image_url);
    if (safeLogo) {
      const img = document.createElement('img');
      img.className = 'vm-comm-logo';
      img.src = safeLogo;
      img.alt = `${featured.name} emblem`;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      featHead.appendChild(img);
    }

    const featMeta = document.createElement('div');
    featMeta.className = 'vm-comm-feature-main';

    const featParts = [featured.abbreviation, featured.chamber, featured.difficulty]
      .map(v => (typeof v === 'string' ? v.trim() : ''))
      .filter(Boolean);
    if (featParts.length > 0) {
      const metaP = document.createElement('p');
      metaP.className = 'vm-comm-meta';
      metaP.textContent = featParts.join(' · ');
      featMeta.appendChild(metaP);
    }

    const featTitle = document.createElement('h3');
    featTitle.className = 'vm-comm-feature-title';
    featTitle.textContent = featured.name;
    featMeta.appendChild(featTitle);

    const featDesc = String(featured.description || '').trim();
    if (featDesc) {
      const p = document.createElement('p');
      p.className = 'vm-comm-desc';
      p.textContent = featDesc;
      featMeta.appendChild(p);
    }

    if (Array.isArray(featured.topics) && featured.topics.length > 0) {
      const topics = document.createElement('p');
      topics.className = 'vm-comm-topics';
      topics.textContent = `Agenda: ${featured.topics.join(' · ')}`;
      featMeta.appendChild(topics);
    }

    featEl.appendChild(featHead);
    featEl.appendChild(featMeta);
    wrap.appendChild(featEl);

    if (rest.length > 0) {
      const ledger = document.createElement('div');
      ledger.className = 'vm-comm-ledger';

      rest.forEach((item, idx) => {
        const row = document.createElement('article');
        row.className = 'vm-comm-row';

        const num = document.createElement('span');
        num.className = 'vm-comm-row-num';
        num.textContent = String(idx + 2).padStart(2, '0');

        const titleCol = document.createElement('div');
        titleCol.className = 'vm-comm-row-title-col';

        const rowParts = [item.abbreviation, item.chamber, item.difficulty]
          .map(v => (typeof v === 'string' ? v.trim() : ''))
          .filter(Boolean);
        if (rowParts.length > 0) {
          const metaP = document.createElement('p');
          metaP.className = 'vm-comm-meta';
          metaP.textContent = rowParts.join(' · ');
          titleCol.appendChild(metaP);
        }

        const title = document.createElement('h3');
        title.className = 'vm-comm-row-title';
        title.textContent = item.name;
        titleCol.appendChild(title);

        const bodyCol = document.createElement('div');
        bodyCol.className = 'vm-comm-row-body-col';

        const desc = String(item.description || '').trim();
        if (desc) {
          const p = document.createElement('p');
          p.className = 'vm-comm-desc';
          p.textContent = desc;
          bodyCol.appendChild(p);
        }
        if (Array.isArray(item.topics) && item.topics.length > 0) {
          const topics = document.createElement('p');
          topics.className = 'vm-comm-topics';
          topics.textContent = `Agenda: ${item.topics.join(' · ')}`;
          bodyCol.appendChild(topics);
        }

        const rowLogo = safeHref(item.image_url);
        if (rowLogo) {
          const logoImg = document.createElement('img');
          logoImg.className = 'vm-comm-logo vm-comm-logo--sm';
          logoImg.src = rowLogo;
          logoImg.alt = `${item.name} emblem`;
          logoImg.loading = 'lazy';
          logoImg.referrerPolicy = 'no-referrer';
          titleCol.appendChild(logoImg);
        }

        row.appendChild(num);
        row.appendChild(titleCol);
        row.appendChild(bodyCol);
        ledger.appendChild(row);
      });

      wrap.appendChild(ledger);
    }

    body.appendChild(wrap);
  };

  if (enabled !== null) {
    if (enabled.length === 0) {
      body.appendChild(
        createEditorialTba(
          'Councils Pending',
          fallbackSec?.tbaSubtitle || 'Councils & Study Guides Forthcoming',
          'Committee portfolios, chamber allocations, and background guides are currently under final editorial review and will be published upon Secretariat release.',
          'committees'
        )
      );
      return;
    }
    renderEditorialList(enabled);
    return;
  }

  if (
    fallbackSec &&
    fallbackSec.showTba === false &&
    Array.isArray(fallbackSec.items) &&
    fallbackSec.items.length > 0
  ) {
    renderEditorialList(
      fallbackSec.items.map((item, idx) => ({
        id: `fallback-${idx}`,
        name: item.name || '',
        description: item.details || '',
        image_url: '',
        sort_order: idx,
        enabled: true
      }))
    );
    return;
  }

  body.appendChild(
    createEditorialTba(
      'Councils Pending',
      fallbackSec?.tbaSubtitle || 'Councils & Study Guides Forthcoming',
      'Committee portfolios, chamber allocations, and background guides are currently under final editorial review and will be published upon Secretariat release.',
      'committees'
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
      createEditorialTba(
        'Provisional Itinerary',
        secData.tbaSubtitle || 'Timetable To Be Announced',
        'Delegate accreditation windows, Opening Ceremony addresses, committee debate blocks, and Closing Plenary schedules will appear here ahead of gavel.',
        'schedule'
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
      createEditorialTba(
        'Editorial Handbook Pending',
        secData?.tbaSubtitle || 'Frequently Asked Questions Forthcoming',
        'Detailed guidance covering delegate attire standards, research citations, award criteria, and registration timelines will be released here shortly.',
        'faq'
      )
    );
    return;
  }

  const list = document.createElement('div');
  list.className = 'vm-faq-ledger';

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
    list.appendChild(card);
  });

  body.appendChild(list);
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

  const broadsheet = document.createElement('div');
  broadsheet.className = 'vm-eb-broadsheet';

  groups.forEach((group, idx) => {
    const deptId = `eb-dept-${idx}`;
    const isSecretariatLead = idx === 0;
    const deptEl = document.createElement('section');
    deptEl.id = deptId;
    deptEl.className = isSecretariatLead ? 'eb-dept vm-eb-masthead' : 'eb-dept vm-eb-dept-folio';
    deptEl.setAttribute('aria-label', group.department.name);

    const headEl = document.createElement('div');
    headEl.className = 'eb-dept-head';

    const numEl = document.createElement('span');
    numEl.className = 'vm-eb-dept-num';
    numEl.setAttribute('aria-hidden', 'true');
    numEl.textContent = String(idx + 1).padStart(2, '0');

    const titleEl = document.createElement('h3');
    titleEl.className = 'eb-dept-title';
    titleEl.textContent = group.department.name;

    headEl.appendChild(numEl);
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

    if (isSecretariatLead) {
      host.appendChild(deptEl);
    } else {
      broadsheet.appendChild(deptEl);
    }

    if (dropdownMenu) {
      const menuItemLi = document.createElement('li');
      menuItemLi.setAttribute('role', 'none');

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.setAttribute('role', 'menuitem');
      menuBtn.className = 'vm-dept-dropdown-item';

      const itemName = document.createElement('span');
      itemName.textContent = `${String(idx + 1).padStart(2, '0')} · ${group.department.name}`;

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

  if (broadsheet.children.length > 0) {
    host.appendChild(broadsheet);
  }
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
    trackRoman: string;
    heading: string;
    subtitle: string;
    note: string;
    href: string;
    open: boolean;
    buttonText: string;
  }> = [];

  if (settings.volunteer.visible) {
    tracks.push({
      key: 'volunteer',
      trackRoman: 'Track I',
      heading: 'Volunteer',
      subtitle: 'Committee Operations & Conference Runners',
      note: 'Join the operations, runner, and committee coordination teams keeping every council chamber organized, punctual, and responsive.',
      href: '/apply?track=volunteers',
      open: settings.volunteer.open,
      buttonText: settings.volunteer.button_text
    });
  }

  if (settings.security.visible) {
    tracks.push({
      key: 'security',
      trackRoman: 'Track II',
      heading: 'Security',
      subtitle: 'Venue Protocol & Delegate Accreditation',
      note: 'Uphold venue access standards, escort protocols, diplomatic order, and calm floor logistics throughout all conference sessions.',
      href: '/apply?track=security',
      open: settings.security.open,
      buttonText: settings.security.button_text
    });
  }

  if (settings.press.visible) {
    tracks.push({
      key: 'press',
      trackRoman: 'Track III',
      heading: 'Press',
      subtitle: 'Editorial Photography & Conference Dispatch',
      note: 'Document council debate, portrait sittings, and editorial coverage across committees and plenary ceremonies.',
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

  tracksHost.className = 'vm-apply-folios';
  tracksHost.textContent = '';

  tracks.forEach((track, idx) => {
    const statusLabel = formatTrackStatusLabel(track.open);
    const polarity = track.key === 'security' ? 'vm-apply-folio--cream' : idx === 0 ? 'vm-apply-folio--ink' : 'vm-apply-folio--press';

    const folio = document.createElement('article');
    folio.className = `vm-apply-folio ${polarity} ${track.open ? 'is-open' : 'is-closed'}`;

    const headCol = document.createElement('div');
    headCol.className = 'vm-apply-folio-head';

    const roman = document.createElement('span');
    roman.className = 'vm-apply-track-roman';
    roman.textContent = track.trackRoman;

    const title = document.createElement('h3');
    title.className = 'vm-apply-folio-title';
    title.textContent = track.heading;

    const sub = document.createElement('p');
    sub.className = 'vm-apply-folio-sub';
    sub.textContent = track.subtitle;

    headCol.appendChild(roman);
    headCol.appendChild(title);
    headCol.appendChild(sub);

    const bodyCol = document.createElement('div');
    bodyCol.className = 'vm-apply-folio-body';

    const metaRow = document.createElement('div');
    metaRow.className = 'vm-apply-status-line';

    const statusText = document.createElement('span');
    statusText.className = `vm-apply-status ${track.open ? 'is-open' : 'is-closed'}`;
    statusText.textContent = `Status: ${statusLabel}`;

    const rule = document.createElement('span');
    rule.className = 'vm-apply-rule';
    rule.setAttribute('aria-hidden', 'true');

    metaRow.appendChild(statusText);
    metaRow.appendChild(rule);

    const note = document.createElement('p');
    note.className = 'vm-apply-folio-note';
    note.textContent = track.note;

    const actions = document.createElement('div');
    actions.className = 'vm-apply-folio-actions';

    if (track.open) {
      const link = document.createElement('a');
      link.className = 'vm-btn-primary vm-btn-cta-lg';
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

    bodyCol.appendChild(metaRow);
    bodyCol.appendChild(note);
    bodyCol.appendChild(actions);

    folio.appendChild(headCol);
    folio.appendChild(bodyCol);
    tracksHost.appendChild(folio);
  });
}

function renderSiteSettings(settings?: SiteSettings, hero?: HeroContent) {
  if (!settings) return;
  if (settings.site_name) {
    document.title = settings.site_name;
    const navBrand = document.querySelector('.vm-brand-text');
    if (navBrand) navBrand.textContent = settings.site_name;
    const footerBrand = document.querySelector('.vm-footer-brand-block h2');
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
  const backdropAndIntroCtrl = initOriginalBackdropAndIntro();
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

  let wasPortalRoute = document.documentElement.classList.contains('is-portal-route');
  window.__veritasSetPortalMode = (isPortal: boolean, options?: { skipIntro?: boolean }) => {
    const returningFromPortal = wasPortalRoute && !isPortal;
    wasPortalRoute = isPortal;
    document.documentElement.classList.toggle('is-portal-route', isPortal);
    bgVideoCtrl.setPaused(isPortal);
    backdropAndIntroCtrl.setPortalPaused(isPortal, Boolean(returningFromPortal && options?.skipIntro));
  };

  window.__veritasReplayIntro = () => {
    backdropAndIntroCtrl.replayIntro();
  };
}

initPublicSite();
