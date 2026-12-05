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
  computeExperienceGlobeFocus,
  computeMagneticButtonOffset,
  computeNormalizedPointer,
  computeScrollBackgroundState,
  computeScrollProgress,
  computeStatueTilt,
  resolveBgVideoPlaybackMode,
  resolveInitialMode,
  resolveResponsiveBgVideoSrc,
  SCROLL_BG_PALETTE,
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
  const atmosphereEl = document.getElementById('introAtmosphere') as HTMLElement | null;
  const stageEl = document.getElementById('introStage') as HTMLElement | null;
  const leftLaurel = document.getElementById('introLeftLaurel') as HTMLElement | null;
  const rightLaurel = document.getElementById('introRightLaurel') as HTMLElement | null;
  const statueWrap = document.getElementById('introStatueWrap') as HTMLElement | null;
  const torchGlow = document.getElementById('introTorchGlow') as HTMLElement | null;
  const centerStatue = document.getElementById('introCenterStatue') as HTMLElement | null;
  const sheenEl = document.getElementById('introSheen') as HTMLElement | null;
  const ringOuter = document.getElementById('introRingOuter') as SVGCircleElement | null;
  const ringInner = document.getElementById('introRingInner') as SVGCircleElement | null;
  const archLinesGroup = document.getElementById('introArchLines') as SVGGElement | null;
  const archShapes = archLinesGroup
    ? Array.from(archLinesGroup.querySelectorAll<SVGGeometryElement>('.vm-intro-arch-line'))
    : [];
  const archLengths = archShapes.map(shape => {
    try {
      const len = typeof shape.getTotalLength === 'function' ? shape.getTotalLength() : 580;
      return Number.isFinite(len) && len > 0 ? len : 580;
    } catch {
      return 580;
    }
  });
  const captionEl = document.getElementById('introWordmark') as HTMLElement | null;
  const replayBtn = document.getElementById('replayIntroBtn') as HTMLButtonElement | null;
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
      const w = (phoneQuery.matches ? 16 : 18) + Math.random() * (phoneQuery.matches ? 12 : 18);
      const d = Math.random();
      const el = document.createElement('div');
      el.className = 'leaf';
      el.innerHTML = `<svg width="${w.toFixed(1)}" height="${(w * 0.45).toFixed(1)}" viewBox="0 0 60 27" aria-hidden="true"><path d="M2 14C14 1 40 0 58 13 40 27 14 27 2 14Z" fill="#2F6B34"/><path d="M4 14H56" stroke="#BAB1A0" stroke-width="1" opacity=".52"/></svg>`;
      if (!phoneQuery.matches && d > 0.25) {
        el.style.filter = `blur(${(d * 1.6).toFixed(2)}px)`;
      }
      leavesHost.appendChild(el);
      const baseOp = 0.11 + d * 0.16;
      leaves.push({
        el,
        d,
        x: Math.random() * vw,
        y: Math.random() * vh,
        sp: 9 + Math.random() * 13,
        ph: Math.random() * Math.PI * 2,
        am: 20 + Math.random() * 34,
        rt: Math.random() * 360,
        rs: (Math.random() - 0.5) * 11,
        sc: 0.58 + d * 0.48,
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
    R: 0.275,
    a: 0.22,
    rot: 0,
    boost: 0,
    free: true,
    Rpx: Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.58,
    arcDraw: 1,
    inkMix: 0 // 0 = cream stroke (dark surface & intro), 1 = ink stroke (light surface)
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
  let targetInkMix = 0;

  const surfaceSections = Array.from(document.querySelectorAll<HTMLElement>('[data-surface]'));

  const detectCenterSurface = (): number => {
    if (introActive && !introLeaving) return 0;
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
    return Math.min(window.innerWidth || 1280, window.innerHeight || 800) * 0.74;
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

    // Crisp outer horizon ring drawing progressively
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
      const desiredOp = introActive && !introLeaving ? l.targetOpacity * 0.45 : l.targetOpacity;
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

    globeState.rot += 0.21 * dt + globeState.boost * 0.35;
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

  // --- Shared Cinematic Intro Sequence Helpers ---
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
    if (atmosphereEl) {
      atmosphereEl.style.opacity = '0';
      atmosphereEl.style.transform = 'scale(0.84)';
    }
    if (leftLaurel) leftLaurel.style.setProperty('--p', '0%');
    if (rightLaurel) rightLaurel.style.setProperty('--p', '0%');
    if (statueWrap) {
      statueWrap.style.opacity = '1';
      statueWrap.style.transform = 'scale(1)';
    }
    if (torchGlow) {
      torchGlow.style.opacity = '0';
      torchGlow.style.transform = 'scale(0.65)';
    }
    if (centerStatue) {
      centerStatue.style.opacity = '0';
      centerStatue.style.clipPath = 'inset(100% 0% 0% 0%)';
      centerStatue.style.transform = 'scale(0.95)';
    }
    if (sheenEl) {
      sheenEl.style.opacity = '0';
      sheenEl.style.setProperty('--sheen-x', '-120');
    }
    if (ringOuter) {
      ringOuter.style.strokeDashoffset = '742';
      ringOuter.style.opacity = '1';
    }
    if (ringInner) {
      ringInner.style.strokeDashoffset = '692';
      ringInner.style.opacity = '1';
    }
    if (archLinesGroup) {
      archLinesGroup.style.opacity = '0';
    }
    archShapes.forEach((shape, idx) => {
      const len = archLengths[idx] || 580;
      shape.style.strokeDasharray = len.toFixed(1);
      shape.style.strokeDashoffset = len.toFixed(1);
    });
    if (stageEl) {
      stageEl.style.transform = 'translate3d(0px,0px,0) scale(0.97)';
      stageEl.style.opacity = '1';
    }
    if (captionEl) {
      captionEl.style.opacity = '';
      captionEl.style.transform = '';
      captionEl.classList.remove('is-visible');
    }
    if (introEl) {
      introEl.style.opacity = '1';
      introEl.classList.remove('is-leaving');
    }
  };

  const finishIntroToSite = (immediate = false) => {
    if (!introActive && !document.documentElement.classList.contains('vm-intro-pending')) return;
    if (introLeaving && !immediate) return;
    introLeaving = true;
    clearIntroTimers();

    document.documentElement.classList.remove('vm-intro-pending');

    if (immediate || reduceMotionQuery.matches) {
      introActive = false;
      introLeaving = false;
      document.documentElement.classList.remove('vm-intro-active');
      document.body.classList.add('site-ready');
      if (siteEl) {
        siteEl.style.visibility = 'visible';
        siteEl.style.opacity = '1';
      }
      if (navEl) {
        navEl.style.visibility = 'visible';
        navEl.style.opacity = '1';
      }
      if (introEl) {
        introEl.hidden = true;
        introEl.style.opacity = '';
      }
      resetIntroVisuals();
      globeState.free = true;
      globeState.x = 0.5;
      globeState.y = 0.5;
      globeState.Rpx = Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.56;
      globeState.a = 0.2;
      globeState.arcDraw = 1;
      globeState.inkMix = detectCenterSurface();
      startBgLoop();
      if (lastRunWasManualReplay && replayBtn && document.body.contains(replayBtn)) {
        replayBtn.focus({ preventScroll: true });
      }
      lastRunWasManualReplay = false;
      window.dispatchEvent(new Event('intro:complete'));
      return;
    }

    // Unified 60fps cross-fade handoff: emblem expands slightly, backdrop dissolves, hero glides in
    const startRpx = getStageSize() * globeState.R;
    const endRpx = Math.max(window.innerWidth || 1280, window.innerHeight || 800) * 0.56;
    const startA = globeState.a;
    const startY = globeState.y;
    const startTime = performance.now();
    const handoffDur = 1250;
    let heroTriggered = false;

    globeState.free = true;
    introEl?.classList.add('is-leaving');
    if (siteEl) {
      siteEl.style.visibility = 'visible';
      siteEl.style.opacity = '0';
    }
    if (navEl) {
      navEl.style.visibility = 'visible';
      navEl.style.opacity = '0';
    }

    const stepHandoff = (now: number) => {
      const p = Math.min(1, (now - startTime) / handoffDur);
      const e = ease.io(p);
      const fadeOutOverlay = ease.io(Math.min(1, Math.max(0, (p - 0.14) / 0.86)));
      const fadeInSite = ease.out(Math.min(1, Math.max(0, (p - 0.22) / 0.72)));

      if (stageEl) {
        stageEl.style.transform = `translate3d(0px,0px,0) scale(${(1 + 0.14 * e).toFixed(4)})`;
        stageEl.style.opacity = (1 - ease.out(Math.min(1, p / 0.85))).toFixed(3);
      }
      if (captionEl) {
        const capFade = ease.out(Math.min(1, p / 0.6));
        captionEl.style.opacity = (1 - capFade).toFixed(3);
        captionEl.style.transform = `translateY(${(-10 * capFade).toFixed(1)}px)`;
      }
      if (introEl) {
        introEl.style.opacity = (1 - fadeOutOverlay).toFixed(3);
      }
      if (siteEl) {
        siteEl.style.opacity = fadeInSite.toFixed(3);
      }
      if (navEl) {
        navEl.style.opacity = fadeInSite.toFixed(3);
      }

      if (!heroTriggered && p >= 0.42) {
        heroTriggered = true;
        window.dispatchEvent(new Event('intro:complete'));
      }

      globeState.Rpx = startRpx + (endRpx - startRpx) * e;
      globeState.y = startY + (0.5 - startY) * e;
      globeState.a = startA + (0.2 - startA) * e;
      globeState.inkMix = detectCenterSurface() * e;

      if (p < 1) {
        introRafId = requestAnimationFrame(stepHandoff);
      } else {
        introActive = false;
        introLeaving = false;
        document.documentElement.classList.remove('vm-intro-active');
        document.body.classList.add('site-ready');
        if (siteEl) siteEl.style.opacity = '';
        if (navEl) navEl.style.opacity = '';
        if (introEl) {
          introEl.hidden = true;
          introEl.style.opacity = '';
        }
        resetIntroVisuals();
        if (lastRunWasManualReplay && replayBtn && document.body.contains(replayBtn)) {
          replayBtn.focus({ preventScroll: true });
        }
        lastRunWasManualReplay = false;
      }
    };

    introRafId = requestAnimationFrame(stepHandoff);
  };

  let lastRunWasManualReplay = false;

  const runIntroSequence = (isManualReplay = false) => {
    lastRunWasManualReplay = isManualReplay;
    if (portalPaused || !introEl) {
      finishIntroToSite(true);
      return;
    }

    clearIntroTimers();
    introActive = true;
    introLeaving = false;
    document.documentElement.classList.remove('vm-intro-pending');
    document.documentElement.classList.add('vm-intro-active');
    introEl.hidden = false;
    resetIntroVisuals();
    // Force reflow so wordmark / caption transitions reset cleanly across repeated replays
    void introEl.offsetWidth;

    const mobileStage = phoneQuery.matches;
    globeState.free = false;
    globeState.x = 0.5;
    globeState.y = mobileStage ? 0.41 : 0.44;
    globeState.R = 0.275;
    globeState.a = 0;
    globeState.arcDraw = 0;
    globeState.inkMix = 0;
    targetInkMix = 0;

    // Reduced-motion ceremony for manual Replay Intro (auto-exits without requiring a click)
    if (reduceMotionQuery.matches && isManualReplay) {
      if (atmosphereEl) {
        atmosphereEl.style.opacity = '1';
        atmosphereEl.style.transform = 'scale(1)';
      }
      globeState.a = 0.45;
      globeState.arcDraw = 1;
      if (ringOuter) ringOuter.style.strokeDashoffset = '0';
      if (ringInner) ringInner.style.strokeDashoffset = '0';
      if (archLinesGroup) archLinesGroup.style.opacity = '0.75';
      archShapes.forEach(shape => {
        shape.style.strokeDashoffset = '0';
      });
      if (leftLaurel) leftLaurel.style.setProperty('--p', '118%');
      if (rightLaurel) rightLaurel.style.setProperty('--p', '118%');
      if (torchGlow) {
        torchGlow.style.opacity = '0.55';
        torchGlow.style.transform = 'scale(1)';
      }
      if (centerStatue) {
        centerStatue.style.opacity = '1';
        centerStatue.style.clipPath = 'inset(0% 0% 0% 0%)';
        centerStatue.style.transform = 'scale(1)';
      }
      captionEl?.classList.add('is-visible');
      drawGlobe();
      autoAdvanceTimer = window.setTimeout(() => {
        finishIntroToSite(true);
      }, 2200);
      return;
    }

    startBgLoop();

    const startTime = performance.now();
    // 6.85s Choreography ("The Emblem Comes to Life") + 1.25s cross-fade handoff (~8.1s total):
    // 0.0–1.4s: Atmospheric lighting blooms + outer circular outline draws itself
    // 0.8–2.8s: Inner ring, fine architectural lines & 3D meridian globe wireframe draw
    // 2.05–4.3s: Twin green laurel branches grow symmetrically from opposite sides
    // 3.5–5.3s: Original cream Statue of Liberty artwork rises through smooth vertical mask + torch glow
    // 5.0–6.2s: Restrained specular highlight sweeps once across completed emblem
    // 5.4–6.85s: VERITAS MUN wordmark reveals smoothly while stage gently breathes, then auto-crossfades
    const stepIntro = (now: number) => {
      if (!introActive || introLeaving) return;
      const t = (now - startTime) / 1000;

      // Subtle continuous breath on the whole emblem stage
      if (stageEl) {
        const pStage = ease.out(Math.min(1, t / 6.85));
        stageEl.style.transform = `translate3d(0px,0px,0) scale(${(0.97 + 0.03 * pStage).toFixed(4)})`;
      }

      // Stage 1: Atmospheric lighting & outer ring outline
      if (atmosphereEl) {
        const pAtm = ease.out(Math.min(1, t / 1.4));
        atmosphereEl.style.opacity = pAtm.toFixed(3);
        atmosphereEl.style.transform = `scale(${(0.84 + 0.16 * pAtm).toFixed(4)})`;
      }
      if (ringOuter) {
        const pOuter = ease.io(Math.min(1, Math.max(0, (t - 0.15) / 1.5)));
        ringOuter.style.strokeDashoffset = (742 * (1 - pOuter)).toFixed(1);
      }

      // Stage 2: Globe wireframe, inner ring, and fine architectural coordinates
      const pGlobeDraw = ease.io(Math.min(1, Math.max(0, (t - 0.8) / 1.9)));
      globeState.arcDraw = pGlobeDraw;
      globeState.a =
        t < 0.75
          ? 0
          : t < 4.5
            ? 0.68 * ease.sine(Math.min(1, (t - 0.75) / 1.5))
            : 0.68 - 0.26 * ease.sine(Math.min(1, (t - 4.5) / 1.4));

      if (ringInner) {
        const pInner = ease.io(Math.min(1, Math.max(0, (t - 0.85) / 1.45)));
        ringInner.style.strokeDashoffset = (692 * (1 - pInner)).toFixed(1);
      }
      if (archLinesGroup && t >= 1.1) {
        const pArch = ease.io(Math.min(1, (t - 1.1) / 1.6));
        archLinesGroup.style.opacity = (0.82 * Math.min(1, pArch * 1.4)).toFixed(3);
        archShapes.forEach((shape, idx) => {
          const len = archLengths[idx] || 580;
          shape.style.strokeDashoffset = (len * (1 - pArch)).toFixed(1);
        });
      }

      // Stage 3: Twin green laurel branches grow symmetrically
      if (leftLaurel && t >= 2.05) {
        const pLeft = ease.io(Math.min(1, (t - 2.05) / 2.2));
        leftLaurel.style.setProperty('--p', `${(pLeft * 118).toFixed(1)}%`);
      }
      if (rightLaurel && t >= 2.2) {
        const pRight = ease.io(Math.min(1, (t - 2.2) / 2.2));
        rightLaurel.style.setProperty('--p', `${(pRight * 118).toFixed(1)}%`);
      }

      // Stage 4: Original Statue of Liberty artwork emerges via smooth masking + torch radiance
      if (centerStatue && t >= 3.5) {
        const pStatueMask = ease.io(Math.min(1, (t - 3.5) / 1.8));
        const pStatueOp = ease.out(Math.min(1, (t - 3.5) / 1.1));
        const topInset = Math.max(0, 100 * (1 - pStatueMask));
        centerStatue.style.opacity = pStatueOp.toFixed(3);
        centerStatue.style.clipPath = `inset(${topInset.toFixed(1)}% 0% 0% 0%)`;
        centerStatue.style.transform = `scale(${(0.95 + 0.05 * pStatueMask).toFixed(4)})`;
      }
      if (torchGlow && t >= 4.2) {
        const pTorch = ease.sine(Math.min(1, (t - 4.2) / 1.2));
        const pulse = t > 5.4 ? 0.56 + 0.08 * Math.sin((t - 5.4) * 2.6) : 0.64 * pTorch;
        torchGlow.style.opacity = pulse.toFixed(3);
        torchGlow.style.transform = `scale(${(0.65 + 0.35 * pTorch).toFixed(3)})`;
      }

      // Stage 5: Restrained highlight sweep across completed emblem
      if (sheenEl && t >= 5.05 && t <= 6.35) {
        const pSheen = (t - 5.05) / 1.25;
        const clamped = Math.min(1, Math.max(0, pSheen));
        const bell = Math.sin(clamped * Math.PI);
        sheenEl.style.opacity = (0.85 * bell).toFixed(3);
        sheenEl.style.setProperty('--sheen-x', (-115 + 230 * ease.io(clamped)).toFixed(1));
      } else if (sheenEl && t > 6.35) {
        sheenEl.style.opacity = '0';
      }

      // Stage 6: VERITAS MUN wordmark reveals smoothly (no button gate)
      if (t >= 5.35 && captionEl && !captionEl.classList.contains('is-visible')) {
        captionEl.classList.add('is-visible');
      }

      if (t < 6.85) {
        introRafId = requestAnimationFrame(stepIntro);
      } else {
        finishIntroToSite(false);
      }
    };

    introRafId = requestAnimationFrame(stepIntro);
  };

  // Shared controller wiring for automatic play & repeated manual Replay Intro
  replayBtn?.addEventListener('click', () => {
    runIntroSequence(true);
  });

  window.addEventListener('keydown', e => {
    if (!introActive) return;
    if (e.key === 'Escape') {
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
          new Promise(resolve => window.setTimeout(resolve, 250))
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
        introLeaving = false;
        lastRunWasManualReplay = false;
        document.documentElement.classList.remove('vm-intro-pending', 'vm-intro-active');
        if (siteEl) siteEl.style.opacity = '';
        if (navEl) navEl.style.opacity = '';
        if (introEl) {
          introEl.hidden = true;
          introEl.style.opacity = '';
        }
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
    if (footerTop <= fadeEnd) return 0.45;
    const t = (footerTop - fadeEnd) / (fadeStart - fadeEnd);
    return 0.45 + t * 0.55;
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

function initAmbientLightingAndHeroChoreography() {
  const rootStyle = document.documentElement.style;
  const heroSection = document.getElementById('top');
  const heroVisual = document.getElementById('heroVisual');
  const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const markHeroEntered = () => {
    if (!heroSection) return;
    heroSection.classList.add('is-hero-entered');
    heroSection.querySelectorAll<HTMLElement>('.hero-char').forEach((ch, idx) => {
      ch.style.transitionDelay = reduceMotion.matches ? '0ms' : `${Math.min(420, idx * 36)}ms`;
    });
    window.setTimeout(() => {
      heroSection.querySelectorAll<HTMLElement>('.hero-char').forEach(ch => {
        ch.style.transitionDelay = '0ms';
      });
    }, 850);
  };

  if (
    (!document.documentElement.classList.contains('vm-intro-pending') &&
      !document.documentElement.classList.contains('vm-intro-active')) ||
    reduceMotion.matches
  ) {
    markHeroEntered();
  }
  window.addEventListener('intro:complete', markHeroEntered);

  // Subtle smoothed cursor-responsive lighting & foreground/background hero parallax
  let targetNx = 0;
  let targetNy = 0;
  let targetXPct = 50;
  let targetYPct = 38;
  let curNx = 0;
  let curNy = 0;
  let curXPct = 50;
  let curYPct = 38;
  let rafId = 0;

  const applyVars = () => {
    rootStyle.setProperty('--mx', `${curXPct.toFixed(2)}%`);
    rootStyle.setProperty('--my', `${curYPct.toFixed(2)}%`);
    rootStyle.setProperty('--hero-px', `${(-curNx * 6).toFixed(2)}px`);
    rootStyle.setProperty('--hero-py', `${(-curNy * 4).toFixed(2)}px`);
    rootStyle.setProperty('--statue-px', `${(curNx * 10).toFixed(2)}px`);
    rootStyle.setProperty('--statue-py', `${(curNy * 8).toFixed(2)}px`);
    if (heroVisual) {
      heroVisual.style.setProperty('--hero-aura-x', `${(50 + curNx * 14).toFixed(1)}%`);
      heroVisual.style.setProperty('--hero-aura-y', `${(44 + curNy * 12).toFixed(1)}%`);
    }
  };

  const stepAmbient = () => {
    rafId = 0;
    if (reduceMotion.matches || document.documentElement.classList.contains('is-portal-route')) return;
    const ease = 0.12;
    curNx += (targetNx - curNx) * ease;
    curNy += (targetNy - curNy) * ease;
    curXPct += (targetXPct - curXPct) * ease;
    curYPct += (targetYPct - curYPct) * ease;
    applyVars();

    if (
      Math.abs(targetNx - curNx) > 0.002 ||
      Math.abs(targetNy - curNy) > 0.002 ||
      Math.abs(targetXPct - curXPct) > 0.05 ||
      Math.abs(targetYPct - curYPct) > 0.05
    ) {
      rafId = requestAnimationFrame(stepAmbient);
    }
  };

  const kickAmbient = () => {
    if (!rafId && finePointer.matches && !reduceMotion.matches && !document.hidden) {
      rafId = requestAnimationFrame(stepAmbient);
    }
  };

  window.addEventListener(
    'pointermove',
    e => {
      if (!finePointer.matches || reduceMotion.matches || e.pointerType === 'touch') return;
      const ptr = computeNormalizedPointer(
        e.clientX,
        e.clientY,
        window.innerWidth || 1280,
        window.innerHeight || 800,
        reduceMotion.matches
      );
      targetNx = ptr.nx;
      targetNy = ptr.ny;
      targetXPct = ptr.xPct;
      targetYPct = ptr.yPct;
      kickAmbient();
    },
    { passive: true }
  );

  document.addEventListener('mouseleave', () => {
    targetNx = 0;
    targetNy = 0;
    targetXPct = 50;
    targetYPct = 38;
    kickAmbient();
  });
}

function initMagneticButtons() {
  const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!finePointer.matches || reduceMotion.matches) return;

  const buttons = Array.from(
    document.querySelectorAll<HTMLElement>('.vm-magnetic, .vm-btn-primary, .vm-btn-secondary, .vm-nav-cta')
  );

  buttons.forEach(btn => {
    if (btn.dataset.magneticBound === '1') return;
    btn.dataset.magneticBound = '1';

    btn.addEventListener('pointermove', e => {
      if (!finePointer.matches || reduceMotion.matches || e.pointerType === 'touch') return;
      if ((btn as HTMLButtonElement).disabled) return;
      const rect = btn.getBoundingClientRect();
      const offset = computeMagneticButtonOffset(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        rect.width,
        rect.height,
        e.clientX,
        e.clientY,
        4,
        14,
        reduceMotion.matches
      );
      btn.style.setProperty('--mag-x', `${offset.x}px`);
      btn.style.setProperty('--mag-y', `${offset.y}px`);
    });

    const reset = () => {
      btn.style.setProperty('--mag-x', '0px');
      btn.style.setProperty('--mag-y', '0px');
    };
    btn.addEventListener('pointerleave', reset);
    btn.addEventListener('blur', reset);
  });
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
        3.5,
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

  document.addEventListener('click', e => {
    const targetNode = e.target as HTMLElement | null;
    const anchor = targetNode?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href === '#') return;
    const target = document.querySelector<HTMLElement>(href);
    if (!target) return;
    e.preventDefault();
    setDrawerOpen(false);
    target.classList.add('is-visible');
    target.querySelectorAll<HTMLElement>('.vm-eb-dept-folio').forEach(folio => {
      folio.classList.add('is-dept-visible');
    });
    target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
  });

  const storyTicks = Array.from(document.querySelectorAll<HTMLAnchorElement>('#storyRail .vm-story-tick[data-story-section]'));
  const storySections = storyTicks
    .map(tick => {
      const secId = tick.dataset.storySection;
      const sec = secId ? document.getElementById(secId) : null;
      return sec ? { tick, sec } : null;
    })
    .filter((entry): entry is { tick: HTMLAnchorElement; sec: HTMLElement } => Boolean(entry));

  const surfaceSections = Array.from(document.querySelectorAll<HTMLElement>('[data-surface]'));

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

    // Smooth surface contrast & atmospheric mood transition across dark ink <-> cream <-> taupe sections
    if (surfaceSections.length > 0) {
      const focalY = window.scrollY + window.innerHeight * 0.48;
      const anchors = surfaceSections
        .filter(sec => !sec.hidden)
        .map(sec => {
          const rect = sec.getBoundingClientRect();
          const centerY = window.scrollY + rect.top + rect.height * 0.5;
          const s = sec.dataset.surface;
          const rgb =
            s === 'cream'
              ? SCROLL_BG_PALETTE.cream
              : s === 'taupe'
                ? SCROLL_BG_PALETTE.taupe
                : SCROLL_BG_PALETTE.ink;
          return { centerY, rgb };
        })
        .sort((a, b) => a.centerY - b.centerY);

      const bgState = computeScrollBackgroundState(focalY, anchors);
      document.body.classList.toggle('is-light-surface', !bgState.isDark);
      document.documentElement.style.setProperty(
        '--ambient-alpha',
        bgState.isDark ? '0.14' : '0.07'
      );
      document.documentElement.style.setProperty(
        '--ambient-wash',
        `rgba(${bgState.rgb[0]}, ${bgState.rgb[1]}, ${bgState.rgb[2]}, ${bgState.isDark ? '0.16' : '0.09'})`
      );
    }

    const probeY = window.innerHeight * 0.36;
    let activeNav: { link: HTMLAnchorElement; sec: HTMLElement } | null = null;
    if (window.scrollY > 90) {
      for (const entry of sections) {
        if (entry.sec.hidden) continue;
        const rect = entry.sec.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > 80) {
          activeNav = entry;
        }
      }
    }
    sections.forEach(entry => {
      const isActive = entry === activeNav;
      entry.link.classList.toggle('is-active', isActive);
      if (isActive) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    });

    // Update desktop floating Story Rail chapter highlight
    let activeStory = storySections[0] || null;
    for (const entry of storySections) {
      if (entry.sec.hidden) continue;
      const rect = entry.sec.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom > 80) {
        activeStory = entry;
      }
    }
    storySections.forEach(entry => {
      const isActive = entry === activeStory;
      entry.tick.classList.toggle('is-active', isActive);
      if (isActive) entry.tick.setAttribute('aria-current', 'location');
      else entry.tick.removeAttribute('aria-current');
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

function renderSecretariat(cards?: TeamCardRow[]) {
  const host = document.getElementById('secretariatGrid');
  if (!host) return;

  const DEFAULT_PHOTOS = {
    sg: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_9.00.13_AM__1__294445e1.jpeg',
    deputy: '/assets/aistudio/WhatsApp_Image_2026-10-21_at_5.27.20_PM__3__1145c352.jpeg',
    usg: '/assets/aistudio/WhatsApp_Image_2026-11-03_at_9.48.11_AM__2__b371837c.jpeg'
  };

  const fallbackOfficers = [
    {
      num: '02',
      name: 'Laya Shahwan',
      role: 'Deputy Secretary General',
      variant: 'deputy',
      photoUrl: DEFAULT_PHOTOS.deputy
    },
    {
      num: '01',
      name: 'Laila Mohammad',
      role: 'Secretary General',
      variant: 'sg',
      photoUrl: DEFAULT_PHOTOS.sg
    },
    {
      num: '03',
      name: 'Zain Rawa sheda',
      role: 'Under-Secretary General',
      variant: 'usg',
      photoUrl: DEFAULT_PHOTOS.usg
    }
  ];

  const officers = Array.isArray(cards) && cards.length > 0
    ? (() => {
        const normalizeRole = (r?: string) => (r || '').toLowerCase();
        const sg = cards.find(c => normalizeRole(c.title).includes('secretary general') && !normalizeRole(c.title).includes('deputy') && !normalizeRole(c.title).includes('under')) || cards[0];
        const dsg = cards.find(c => normalizeRole(c.title).includes('deputy')) || cards[1];
        const usg = cards.find(c => normalizeRole(c.title).includes('under')) || cards[2];
        const ordered: Array<{ num: string; name: string; role: string; variant: string; photoUrl: string }> = [];
        if (dsg) {
          ordered.push({
            num: '02',
            name: dsg.full_name || 'Laya Shahwan',
            role: dsg.title || 'Deputy Secretary General',
            variant: 'deputy',
            photoUrl: safeHref(dsg.photo_url) || DEFAULT_PHOTOS.deputy
          });
        }
        if (sg) {
          ordered.push({
            num: '01',
            name: sg.full_name || 'Laila Mohammad',
            role: sg.title || 'Secretary General',
            variant: 'sg',
            photoUrl: safeHref(sg.photo_url) || DEFAULT_PHOTOS.sg
          });
        }
        if (usg) {
          ordered.push({
            num: '03',
            name: usg.full_name || 'Zain Rawa sheda',
            role: usg.title || 'Under-Secretary General',
            variant: 'usg',
            photoUrl: safeHref(usg.photo_url) || DEFAULT_PHOTOS.usg
          });
        }
        return ordered.length >= 3 ? ordered : fallbackOfficers;
      })()
    : fallbackOfficers;

  host.className = 'vm-sec-trio';
  host.textContent = '';

  const memberArticles: HTMLElement[] = [];

  officers.forEach(officer => {
    const article = document.createElement('article');
    article.className = `vm-sec-member vm-sec-member--${officer.variant}`;
    article.tabIndex = 0;
    article.setAttribute('role', 'button');
    article.setAttribute('aria-pressed', 'false');
    article.setAttribute('aria-label', `${officer.name}, ${officer.role}`);

    const top = document.createElement('div');
    top.className = 'vm-sec-member-top';

    const num = document.createElement('span');
    num.className = 'vm-sec-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = officer.num;

    const sep = document.createElement('span');
    sep.className = 'vm-sec-sep';
    sep.setAttribute('aria-hidden', 'true');

    top.appendChild(num);
    top.appendChild(sep);

    if (officer.variant === 'sg') {
      const rank = document.createElement('span');
      rank.className = 'vm-sec-rank';
      rank.textContent = 'Head of Secretariat';
      top.appendChild(rank);
    }

    article.appendChild(top);

    const safePhoto = safeHref(officer.photoUrl);
    if (safePhoto) {
      const frame = document.createElement('figure');
      frame.className = 'vm-sec-portrait-frame vm-reveal-mask';

      const img = document.createElement('img');
      img.className = 'vm-sec-portrait';
      img.src = safePhoto;
      img.alt = `${officer.name} — ${officer.role}`;
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        frame.classList.add('is-missing');
      });

      frame.appendChild(img);
      article.appendChild(frame);
    }

    const meta = document.createElement('div');
    meta.className = 'vm-sec-member-meta';

    const nameEl = document.createElement('h3');
    nameEl.className = 'vm-sec-member-name';
    nameEl.textContent = officer.name;

    const roleEl = document.createElement('p');
    roleEl.className = 'vm-sec-member-role';
    roleEl.textContent = officer.role;

    const roleBar = document.createElement('span');
    roleBar.className = 'vm-sec-role-bar';
    roleBar.setAttribute('aria-hidden', 'true');

    meta.appendChild(nameEl);
    meta.appendChild(roleEl);
    meta.appendChild(roleBar);
    article.appendChild(meta);

    const toggleFocus = () => {
      const next = !article.classList.contains('is-focused');
      memberArticles.forEach(el => {
        el.classList.remove('is-focused');
        el.setAttribute('aria-pressed', 'false');
      });
      if (next) {
        article.classList.add('is-focused');
        article.setAttribute('aria-pressed', 'true');
      }
    };

    article.addEventListener('click', toggleFocus);
    article.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleFocus();
      }
    });

    memberArticles.push(article);
    host.appendChild(article);
  });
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

  host.className = 'vm-dossier-grid';
  host.textContent = '';

  const appendCol = (
    numText: string,
    kickerText: string,
    title: string,
    body: string,
    metaText: string,
    linkUrl?: string,
    linkLabel?: string
  ) => {
    const col = document.createElement('article');
    col.className = 'vm-dossier-col';

    const top = document.createElement('div');
    top.className = 'vm-dossier-col-top';

    const num = document.createElement('span');
    num.className = 'vm-dossier-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = numText;

    const kicker = document.createElement('span');
    kicker.className = 'vm-dossier-kicker';
    kicker.textContent = kickerText;

    top.appendChild(num);
    top.appendChild(kicker);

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

    col.appendChild(top);
    col.appendChild(h3);
    col.appendChild(p);
    col.appendChild(meta);
    host.appendChild(col);
  };

  appendCol(
    '01',
    'Protocol',
    'Parliamentary Format & Debate',
    'Delegates convene across structured General Assemblies, specialized bodies, and fast-moving crisis councils guided by Veritas Rules of Procedure, formal position papers, and collaborative resolution drafting.',
    'In-Person Diplomatic Sessions'
  );

  if (hasPublishedInfo && registerSec) {
    registerSec.items.forEach((item, idx) => {
      appendCol(
        String(idx + 2).padStart(2, '0'),
        'Dispatch',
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
    appendCol(
      '02',
      'Logistics',
      'Dates, Venue & Registration',
      subtitle,
      'Venue & Dates: To Be Announced'
    );
  }

  const dispatchNum = hasPublishedInfo && registerSec
    ? String(registerSec.items.length + 2).padStart(2, '0')
    : '03';
  const email = settings?.contact_email?.trim() || '';
  if (email) {
    appendCol(
      dispatchNum,
      'Dispatch',
      'Secretariat & Team Portal',
      `For delegation inquiries, institutional partnerships, or advisor coordination, reach the Secretariat directly at ${email}.`,
      email,
      `mailto:${email}`,
      email
    );
  } else {
    appendCol(
      dispatchNum,
      'Dispatch',
      'Secretariat & Team Portal',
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

  const appendCommitteeNav = (container: HTMLElement) => {
    const navBar = document.createElement('div');
    navBar.className = 'vm-comm-actions';

    const infoLink = document.createElement('a');
    infoLink.className = 'vm-editorial-link vm-editorial-link--light';
    infoLink.href = '#conference-info';
    infoLink.innerHTML = '<span>Conference Information</span><span class="vm-btn-arrow" aria-hidden="true">&#8594;</span>';

    const ebLink = document.createElement('a');
    ebLink.className = 'vm-editorial-link vm-editorial-link--light';
    ebLink.href = '#executive-board';
    ebLink.innerHTML = '<span>Executive Board Directory</span><span class="vm-btn-arrow" aria-hidden="true">&#8594;</span>';

    navBar.appendChild(infoLink);
    navBar.appendChild(ebLink);
    container.appendChild(navBar);
  };

  const attachExpandableBrief = (
    card: HTMLElement,
    hostCol: HTMLElement,
    briefLines: string[],
    defaultOpen = false
  ) => {
    if (briefLines.length === 0) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vm-comm-toggle';
    btn.setAttribute('aria-expanded', String(defaultOpen));

    const label = document.createElement('span');
    label.textContent = defaultOpen ? 'Hide Council Brief' : 'Council Brief';
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = defaultOpen ? '−' : '+';
    btn.appendChild(label);
    btn.appendChild(icon);

    const panel = document.createElement('div');
    panel.className = 'vm-comm-panel';
    const inner = document.createElement('div');
    inner.className = 'vm-comm-panel-inner';

    briefLines.forEach(line => {
      const p = document.createElement('p');
      p.className = 'vm-comm-topics';
      p.textContent = line;
      inner.appendChild(p);
    });
    panel.appendChild(inner);

    if (defaultOpen) {
      card.classList.add('is-expanded');
    }

    btn.addEventListener('click', () => {
      const nextOpen = !card.classList.contains('is-expanded');
      card.classList.toggle('is-expanded', nextOpen);
      btn.setAttribute('aria-expanded', String(nextOpen));
      label.textContent = nextOpen ? 'Hide Council Brief' : 'Council Brief';
      icon.textContent = nextOpen ? '−' : '+';
    });

    hostCol.appendChild(btn);
    hostCol.appendChild(panel);
  };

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

    const featBrief: string[] = [];
    if (Array.isArray(featured.topics) && featured.topics.length > 0) {
      featBrief.push(`Agenda: ${featured.topics.join(' · ')}`);
    }
    const featDais = [
      featured.chair_name ? `Chair: ${featured.chair_name}` : '',
      featured.vice_chair_name ? `Vice Chair: ${featured.vice_chair_name}` : '',
      featured.capacity ? `Delegations: ${featured.capacity}` : ''
    ].filter(Boolean);
    if (featDais.length > 0) {
      featBrief.push(featDais.join(' · '));
    }
    if (featBrief.length === 0) {
      featBrief.push('Rules of Procedure & Study Guide distributed upon committee release.');
    }
    attachExpandableBrief(featEl, featMeta, featBrief, true);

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

        const rowBrief: string[] = [];
        if (Array.isArray(item.topics) && item.topics.length > 0) {
          rowBrief.push(`Agenda: ${item.topics.join(' · ')}`);
        }
        const rowDais = [
          item.chair_name ? `Chair: ${item.chair_name}` : '',
          item.vice_chair_name ? `Vice Chair: ${item.vice_chair_name}` : '',
          item.capacity ? `Delegations: ${item.capacity}` : ''
        ].filter(Boolean);
        if (rowDais.length > 0) {
          rowBrief.push(rowDais.join(' · '));
        }
        if (rowBrief.length === 0) {
          rowBrief.push('Portfolio guide and parliamentary schedule assigned prior to opening gavel.');
        }
        attachExpandableBrief(row, bodyCol, rowBrief, false);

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

    appendCommitteeNav(wrap);
    body.appendChild(wrap);
  };

  const renderTbaWithInteractiveChambers = () => {
    body.appendChild(
      createEditorialTba(
        'Councils Pending',
        fallbackSec?.tbaSubtitle || 'Councils & Study Guides Forthcoming',
        'Committee portfolios, chamber allocations, and background guides are currently under final editorial review and will be published upon Secretariat release.',
        'committees'
      )
    );

    const chamberTracks = [
      {
        meta: 'Assembly Chamber · Parliamentary Debate',
        name: 'General Assemblies',
        desc: 'Broad diplomatic chambers focused on multilateral treaty negotiation, moderated caucus speeches, and resolution drafting.',
        brief: 'Requires formal position papers and collaborative bloc amendments under standard Veritas Rules of Procedure.'
      },
      {
        meta: 'Specialized Organ · Policy Focus',
        name: 'Specialized Agencies',
        desc: 'Focused bodies examining technical legal, economic, and humanitarian mandates with targeted policy deliverables.',
        brief: 'Emphasizes treaty citations, structured working papers, and detailed clause-by-clause diplomatic consensus.'
      },
      {
        meta: 'Fast-Paced Chamber · Crisis Directives',
        name: 'Crisis Councils',
        desc: 'Dynamic chambers balancing public floor debate with real-time crisis updates and written directive responses.',
        brief: 'Delegates coordinate rapid strategic directives alongside formal cabinet deliberations throughout each session.'
      }
    ];

    const ledger = document.createElement('div');
    ledger.className = 'vm-comm-ledger';

    chamberTracks.forEach((track, idx) => {
      const row = document.createElement('article');
      row.className = 'vm-comm-row';

      const num = document.createElement('span');
      num.className = 'vm-comm-row-num';
      num.textContent = String(idx + 1).padStart(2, '0');

      const titleCol = document.createElement('div');
      titleCol.className = 'vm-comm-row-title-col';
      const metaP = document.createElement('p');
      metaP.className = 'vm-comm-meta';
      metaP.textContent = track.meta;
      const title = document.createElement('h3');
      title.className = 'vm-comm-row-title';
      title.textContent = track.name;
      titleCol.appendChild(metaP);
      titleCol.appendChild(title);

      const bodyCol = document.createElement('div');
      bodyCol.className = 'vm-comm-row-body-col';
      const desc = document.createElement('p');
      desc.className = 'vm-comm-desc';
      desc.textContent = track.desc;
      bodyCol.appendChild(desc);

      attachExpandableBrief(row, bodyCol, [track.brief], idx === 0);

      row.appendChild(num);
      row.appendChild(titleCol);
      row.appendChild(bodyCol);
      ledger.appendChild(row);
    });

    body.appendChild(ledger);
    appendCommitteeNav(body);
  };

  if (enabled !== null) {
    if (enabled.length === 0) {
      renderTbaWithInteractiveChambers();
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

  renderTbaWithInteractiveChambers();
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

const DEFAULT_PROTOCOL_FAQS: FaqItem[] = [
  {
    question: 'What is the dress code for Veritas MUN sessions?',
    answer:
      'All delegates, chairs, and secretariat staff observe formal Western Business Attire throughout committee sessions, opening addresses, and plenary assemblies.'
  },
  {
    question: 'When are committees, study guides, and session timetables released?',
    answer:
      'Committee portfolios, background study guides, and the full conference timetable will be published on this website prior to opening ceremonies once finalized by the Secretariat.'
  },
  {
    question: 'Are position papers required prior to committee debate?',
    answer:
      'Delegates are expected to prepare rigorous, citation-backed position papers aligned with their assigned council mandate and Veritas Rules of Procedure.'
  },
  {
    question: 'How do department recruitment tracks and the Team Portal work?',
    answer:
      'Volunteer, Security, and Press application tracks open and close directly from the homepage Applications ledger as directed by the Executive Board. Team members and department heads access operations via Team Login.'
  }
];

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

  const publishedItems: FaqItem[] =
    normalizedRows.length > 0
      ? normalizedRows
      : secData && secData.showTba === false && Array.isArray(secData.items)
        ? secData.items.filter(it => (it.question || '').trim().length > 0)
        : [];

  const items: FaqItem[] = publishedItems.length > 0 ? publishedItems : DEFAULT_PROTOCOL_FAQS;

  body.textContent = '';

  if (publishedItems.length === 0) {
    body.appendChild(
      createEditorialTba(
        'Editorial Handbook Pending',
        secData?.tbaSubtitle || 'Provisional Protocol Reference',
        'Full delegate handbook releases will update below once finalized; select any question below for standing Veritas MUN protocol guidance.',
        'faq'
      )
    );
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

let ebScrollSpyObserver: IntersectionObserver | null = null;
let ebRevealObserver: IntersectionObserver | null = null;
let ebScrollListenerCleanup: (() => void) | null = null;

function renderExecutiveBoard(departments?: EbDepartmentRecord[], members?: EbMemberRecord[]) {
  const host = document.getElementById('ebDirectory');
  const dropdownMenu = document.getElementById('ebDropdownMenu');
  const horizontalNav = document.getElementById('ebHorizontalNav');
  if (!host) return;

  if (ebScrollSpyObserver) {
    ebScrollSpyObserver.disconnect();
    ebScrollSpyObserver = null;
  }
  if (ebRevealObserver) {
    ebRevealObserver.disconnect();
    ebRevealObserver = null;
  }
  if (ebScrollListenerCleanup) {
    ebScrollListenerCleanup();
    ebScrollListenerCleanup = null;
  }

  const deptList = Array.isArray(departments) && departments.length > 0 ? departments : DEFAULT_EB_DEPARTMENTS;
  const memberList = Array.isArray(members) && members.length > 0 ? members : DEFAULT_EB_MEMBERS;
  const groups = groupEbByDepartment(deptList, memberList, { includeEmpty: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  host.textContent = '';
  if (dropdownMenu) {
    dropdownMenu.textContent = '';
  }
  if (horizontalNav) {
    horizontalNav.textContent = '';
  }

  const broadsheet = document.createElement('div');
  broadsheet.className = 'vm-eb-broadsheet';

  const deptEntries: Array<{
    deptId: string;
    deptEl: HTMLElement;
    htabBtn: HTMLButtonElement | null;
  }> = [];

  let currentActiveDeptId = '';

  const setActiveDepartment = (activeDeptId: string, scrollTabIntoStrip = false) => {
    const changed = currentActiveDeptId !== activeDeptId;
    currentActiveDeptId = activeDeptId;
    deptEntries.forEach(entry => {
      const match = entry.deptId === activeDeptId;
      entry.deptEl.classList.toggle('is-active-dept', match);
      if (entry.htabBtn) {
        entry.htabBtn.classList.toggle('is-active', match);
        entry.htabBtn.setAttribute('aria-selected', String(match));
        if (match && scrollTabIntoStrip && changed && horizontalNav) {
          const leftTarget =
            entry.htabBtn.offsetLeft -
            horizontalNav.clientWidth / 2 +
            entry.htabBtn.clientWidth / 2;
          horizontalNav.scrollTo({
            left: Math.max(0, leftTarget),
            behavior: reduceMotion.matches ? 'auto' : 'smooth'
          });
        }
      }
    });
  };

  const memberRowItems: HTMLLIElement[] = [];

  groups.forEach((group, idx) => {
    const deptId = `eb-dept-${idx}`;
    const isSecretariatLead = idx === 0;
    const isGallerySpread = !isSecretariatLead && group.members.length >= 5;
    const isAccentFolio = !isSecretariatLead && idx % 2 === 0;

    const deptEl = document.createElement('section');
    deptEl.id = deptId;
    deptEl.className = isSecretariatLead
      ? 'eb-dept vm-eb-masthead'
      : `eb-dept vm-eb-dept-folio ${isGallerySpread ? 'vm-eb-dept-folio--gallery' : 'vm-eb-dept-folio--ledger'}${isAccentFolio ? ' vm-eb-dept-folio--accent' : ''}`;
    deptEl.setAttribute('aria-label', group.department.name);
    if (!isSecretariatLead && !reduceMotion.matches) {
      deptEl.style.transitionDelay = `${(idx % 3) * 55}ms`;
    } else {
      deptEl.classList.add('is-dept-visible');
    }

    const headEl = document.createElement('div');
    headEl.className = 'eb-dept-head';

    const headLeft = document.createElement('div');
    headLeft.className = 'vm-eb-dept-head-left';

    const numEl = document.createElement('span');
    numEl.className = 'vm-eb-dept-num';
    numEl.setAttribute('aria-hidden', 'true');
    numEl.textContent = String(idx + 1).padStart(2, '0');

    const titleEl = document.createElement('h3');
    titleEl.className = 'eb-dept-title';
    titleEl.textContent = group.department.name;

    if (isSecretariatLead) {
      headLeft.appendChild(numEl);
      headLeft.appendChild(titleEl);
    } else {
      const metaRow = document.createElement('div');
      metaRow.className = 'vm-eb-dept-meta-row';
      const ruleEl = document.createElement('span');
      ruleEl.className = 'vm-eb-dept-rule';
      ruleEl.setAttribute('aria-hidden', 'true');
      metaRow.appendChild(numEl);
      metaRow.appendChild(ruleEl);
      headLeft.appendChild(metaRow);
      headLeft.appendChild(titleEl);
    }

    const countEl = document.createElement('span');
    countEl.className = 'vm-eb-dept-count';
    countEl.textContent = `${group.members.length} ${group.members.length === 1 ? 'officer' : 'officers'}`;

    headEl.appendChild(headLeft);
    headEl.appendChild(countEl);
    deptEl.appendChild(headEl);

    const listEl = document.createElement('ul');
    listEl.className = 'eb-member-list';

    group.members.forEach(member => {
      const li = document.createElement('li');
      li.className = 'eb-member-item';
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.setAttribute('aria-pressed', 'false');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'eb-member-name';
      nameSpan.textContent = member.full_name;

      const roleSpan = document.createElement('span');
      roleSpan.className = 'eb-member-role';
      roleSpan.textContent = member.role;

      const toggleMember = () => {
        const nextSelected = !li.classList.contains('is-selected');
        memberRowItems.forEach(other => {
          other.classList.remove('is-selected');
          other.setAttribute('aria-pressed', 'false');
        });
        if (nextSelected) {
          li.classList.add('is-selected');
          li.setAttribute('aria-pressed', 'true');
        }
      };

      li.addEventListener('click', toggleMember);
      li.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleMember();
        }
      });

      li.appendChild(nameSpan);
      li.appendChild(roleSpan);
      memberRowItems.push(li);
      listEl.appendChild(li);
    });

    deptEl.appendChild(listEl);

    if (isSecretariatLead) {
      host.appendChild(deptEl);
    } else {
      broadsheet.appendChild(deptEl);
    }

    const scrollToDept = () => {
      const ebSection = document.getElementById('executive-board');
      ebSection?.classList.add('is-visible');
      deptEntries.forEach((entry, entryIdx) => {
        if (entryIdx <= idx) {
          entry.deptEl.classList.add('is-dept-visible');
        }
      });
      setActiveDepartment(deptId, true);
      deptEl.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    };

    let htabBtn: HTMLButtonElement | null = null;
    if (horizontalNav) {
      htabBtn = document.createElement('button');
      htabBtn.type = 'button';
      htabBtn.role = 'tab';
      htabBtn.className = 'vm-eb-htab' + (idx === 0 ? ' is-active' : '');
      htabBtn.setAttribute('aria-selected', String(idx === 0));
      htabBtn.dataset.ebDeptId = deptId;

      const tNum = document.createElement('span');
      tNum.className = 'vm-eb-htab-num';
      tNum.textContent = String(idx + 1).padStart(2, '0');

      const tLabel = document.createElement('span');
      tLabel.textContent = group.department.name;

      htabBtn.appendChild(tNum);
      htabBtn.appendChild(tLabel);
      htabBtn.addEventListener('click', scrollToDept);
      horizontalNav.appendChild(htabBtn);
    }

    deptEntries.push({ deptId, deptEl, htabBtn });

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
        scrollToDept();
      });

      menuItemLi.appendChild(menuBtn);
      dropdownMenu.appendChild(menuItemLi);
    }
  });

  if (broadsheet.children.length > 0) {
    host.appendChild(broadsheet);
  }

  if (deptEntries.length > 0) {
    setActiveDepartment(deptEntries[0].deptId, false);
  }

  const syncEbScrollState = () => {
    const vh = window.innerHeight || 800;
    const headerOffset = window.innerWidth < 1024 ? 76 : 96;
    const spyLine = Math.min(vh * 0.42, headerOffset + vh * 0.26);

    let matchedId = deptEntries[0]?.deptId || '';
    for (const entry of deptEntries) {
      const rect = entry.deptEl.getBoundingClientRect();
      if (rect.top < vh * 0.98 && rect.bottom > -40) {
        entry.deptEl.classList.add('is-dept-visible');
      }
      if (rect.top <= spyLine && rect.bottom > headerOffset) {
        matchedId = entry.deptId;
      }
    }
    if (matchedId) {
      setActiveDepartment(matchedId, true);
    }
  };

  window.addEventListener('scroll', syncEbScrollState, { passive: true });
  window.addEventListener('resize', syncEbScrollState, { passive: true });
  ebScrollListenerCleanup = () => {
    window.removeEventListener('scroll', syncEbScrollState);
    window.removeEventListener('resize', syncEbScrollState);
  };

  if (typeof IntersectionObserver !== 'undefined') {
    ebScrollSpyObserver = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const topEl = visible[0].target as HTMLElement;
          if (topEl.id) {
            setActiveDepartment(topEl.id, true);
          }
        }
      },
      { rootMargin: '-18% 0px -54% 0px', threshold: 0.02 }
    );

    deptEntries.forEach(entry => ebScrollSpyObserver?.observe(entry.deptEl));

    if (!reduceMotion.matches) {
      ebRevealObserver = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              (entry.target as HTMLElement).classList.add('is-dept-visible');
              ebRevealObserver?.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '80px 0px 80px 0px', threshold: 0.01 }
      );
      deptEntries.forEach(entry => {
        if (!entry.deptEl.classList.contains('is-dept-visible')) {
          ebRevealObserver?.observe(entry.deptEl);
        }
      });
    } else {
      deptEntries.forEach(entry => entry.deptEl.classList.add('is-dept-visible'));
    }
  } else {
    deptEntries.forEach(entry => entry.deptEl.classList.add('is-dept-visible'));
  }

  syncEbScrollState();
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

  tracks.forEach(track => {
    const statusLabel = formatTrackStatusLabel(track.open);

    const folio = document.createElement('article');
    folio.className = `vm-apply-folio ${track.open ? 'is-open' : 'is-closed'}`;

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

    folio.appendChild(headCol);
    folio.appendChild(bodyCol);
    folio.appendChild(actions);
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
    document.querySelectorAll<HTMLElement>('.vm-eb-dept-folio:not(.is-dept-visible)').forEach(folio => {
      const rect = folio.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > -40) {
        folio.classList.add('is-dept-visible');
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
  window.addEventListener('resize', revealVisible, { passive: true });
  window.addEventListener('hashchange', revealVisible);
  revealVisible();
}

type ExperienceDestId = 'about' | 'secretariat' | 'committees' | 'executive-board';

interface ExperienceDest {
  id: ExperienceDestId;
  num: string;
  title: string;
  desc: string;
  target: string;
  lat: number;
  lon: number;
}

const EXPERIENCE_DESTINATIONS: Record<ExperienceDestId, ExperienceDest> = {
  about: {
    id: 'about',
    num: '01',
    title: 'ABOUT',
    desc: 'Careful research, direct parliamentary debate, and durable consensus at the core of Veritas MUN.',
    target: '#about',
    lat: 0.42,
    lon: -0.78
  },
  secretariat: {
    id: 'secretariat',
    num: '02',
    title: 'SECRETARIAT',
    desc: 'Laila Mohammad, Laya Shahwan, and Zain Rawa sheda uniting academic integrity and executive stewardship.',
    target: '#secretariat',
    lat: 0.42,
    lon: 0.78
  },
  committees: {
    id: 'committees',
    num: '04',
    title: 'COMMITTEES',
    desc: 'General Assemblies, specialized agencies, and crisis councils curated by the Veritas Secretariat.',
    target: '#committees',
    lat: -0.42,
    lon: -0.78
  },
  'executive-board': {
    id: 'executive-board',
    num: '07',
    title: 'EXECUTIVE BOARD',
    desc: 'Twelve specialized directorates orchestrating logistics, academics, delegate affairs, and conference operations.',
    target: '#executive-board',
    lat: -0.42,
    lon: 0.78
  }
};

function initVeritasExperience() {
  const sectionEl = document.getElementById('veritas-experience');
  const stageEl = document.getElementById('experienceStage');
  const globeWrap = document.getElementById('experienceGlobeWrap');
  const canvas = document.getElementById('experienceGlobeCanvas') as HTMLCanvasElement | null;
  const ctx = canvas ? canvas.getContext('2d') : null;
  if (!sectionEl || !stageEl || !canvas || !ctx) return;

  const pointButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.vm-exp-point[data-exp-dest]'));
  const orbButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.vm-exp-orb-dot[data-exp-trigger]'));
  const connectors = Array.from(document.querySelectorAll<SVGLineElement>('.vm-exp-connector[data-exp-line]'));
  const readoutBox = document.getElementById('expReadout');
  const readoutNum = document.getElementById('expReadoutNum');
  const readoutTitle = document.getElementById('expReadoutTitle');
  const readoutDesc = document.getElementById('expReadoutDesc');
  const readoutAction = document.getElementById('expReadoutAction') as HTMLAnchorElement | null;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine) and (hover: hover)');

  let activeId: ExperienceDestId = 'about';
  let rot = 0.45;
  let focusLon = -EXPERIENCE_DESTINATIONS.about.lon;
  let focusLat = EXPERIENCE_DESTINATIONS.about.lat;
  let tiltX = 0;
  let tiltY = 0;
  let targetTiltX = 0;
  let targetTiltY = 0;
  let rafId = 0;
  let isVisible = true;
  let switchTimer: number | null = null;
  let lastNow = performance.now();

  const navigateToTarget = (targetSelector: string) => {
    const targetEl = document.querySelector<HTMLElement>(targetSelector);
    if (!targetEl) return;
    targetEl.classList.add('is-visible');
    targetEl.scrollIntoView({
      behavior: reduceMotion.matches ? 'auto' : 'smooth',
      block: 'start'
    });
  };

  const setActiveDest = (id: ExperienceDestId) => {
    const dest = EXPERIENCE_DESTINATIONS[id];
    if (!dest) return;
    const changed = activeId !== id;
    activeId = id;

    pointButtons.forEach(btn => {
      const match = btn.dataset.expDest === id;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    });

    orbButtons.forEach(btn => {
      const match = btn.dataset.expTrigger === id;
      btn.classList.toggle('is-active', match);
    });

    connectors.forEach(line => {
      const isMatch = line.dataset.expLine === id;
      if (isMatch && changed && !reduceMotion.matches) {
        line.classList.remove('is-active');
        void line.getBoundingClientRect();
      }
      line.classList.toggle('is-active', isMatch);
    });

    const applyReadoutCopy = () => {
      if (readoutNum) readoutNum.textContent = dest.num;
      if (readoutTitle) readoutTitle.textContent = dest.title;
      if (readoutDesc) readoutDesc.textContent = dest.desc;
      if (readoutAction) {
        readoutAction.href = dest.target;
        readoutAction.setAttribute('aria-label', `Enter ${dest.title} section`);
      }
    };

    if (changed && readoutBox && !reduceMotion.matches) {
      readoutBox.classList.add('is-switching');
      if (switchTimer !== null) {
        window.clearTimeout(switchTimer);
      }
      switchTimer = window.setTimeout(() => {
        applyReadoutCopy();
        readoutBox.classList.remove('is-switching');
      }, 110);
    } else {
      applyReadoutCopy();
    }

    if (reduceMotion.matches) {
      focusLon = computeExperienceGlobeFocus(dest.lon, focusLon, 1, true);
      focusLat = dest.lat;
      renderCanvas();
    }
  };

  const sizeCanvas = () => {
    const rect = canvas.getBoundingClientRect();
    const cssSize = Math.max(160, Math.round(rect.width || 240));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const renderCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = canvas.width / dpr || 240;
    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.44;

    ctx.clearRect(0, 0, size, size);

    const active = EXPERIENCE_DESTINATIONS[activeId];
    const baseTilt = -0.34 + tiltY * 0.28 + focusLat * 0.16;
    const ct = Math.cos(baseTilt);
    const st = Math.sin(baseTilt);
    const currentRot = rot + focusLon * 0.45 + tiltX * 0.42;

    const project = (lat: number, lon: number): [number, number, number] => {
      const l = lon + currentRot;
      const cl = Math.cos(lat);
      const x = cl * Math.sin(l);
      const y = Math.sin(lat);
      const z = cl * Math.cos(l);
      return [cx + x * R, cy - (y * ct - z * st) * R, y * st + z * ct];
    };

    const drawSphereLine = (
      fn: (t: number) => [number, number, number],
      steps: number,
      highlight = false
    ) => {
      let prev: [number, number, number] | null = null;
      for (let i = 0; i <= steps; i++) {
        const pt = fn(i / steps);
        if (prev) {
          const front = (pt[2] + prev[2]) / 2 > 0;
          if (highlight) {
            ctx.strokeStyle = front ? 'rgba(114, 189, 122, 0.72)' : 'rgba(79, 154, 87, 0.22)';
            ctx.lineWidth = 1.25;
          } else {
            ctx.strokeStyle = front ? 'rgba(237, 230, 214, 0.34)' : 'rgba(186, 177, 160, 0.1)';
            ctx.lineWidth = 0.9;
          }
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(pt[0], pt[1]);
          ctx.stroke();
        }
        prev = pt;
      }
    };

    // Latitude lines + equator highlight
    for (let k = -3; k <= 3; k++) {
      const lat = (k * Math.PI) / 8;
      drawSphereLine(t => project(lat, t * Math.PI * 2), 48, k === 0);
    }

    // Longitude meridians
    for (let k = 0; k < 10; k++) {
      const lon = (k * Math.PI) / 5;
      drawSphereLine(t => project(-Math.PI / 2 + t * Math.PI, lon), 36, false);
    }

    // Active destination coordinate beacon on the sphere
    const [ax, ay, az] = project(active.lat, active.lon - currentRot * 0.55);
    const glowAlpha = az > -0.2 ? 0.92 : 0.48;
    ctx.strokeStyle = `rgba(114, 189, 122, ${(glowAlpha * 0.54).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ax, ay, 9.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(114, 189, 122, ${glowAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(ax, ay, 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer horizon ring
    ctx.strokeStyle = 'rgba(237, 230, 214, 0.42)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const step = (now: number) => {
    rafId = 0;
    if (document.hidden || !isVisible || document.documentElement.classList.contains('is-portal-route')) {
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    if (!reduceMotion.matches) {
      const active = EXPERIENCE_DESTINATIONS[activeId];
      rot += 0.22 * dt;
      focusLon = computeExperienceGlobeFocus(active.lon, focusLon, Math.min(1, dt * 4.5), false);
      focusLat += (active.lat - focusLat) * Math.min(1, dt * 4.5);
      tiltX += (targetTiltX - tiltX) * Math.min(1, dt * 6);
      tiltY += (targetTiltY - tiltY) * Math.min(1, dt * 6);
    }

    renderCanvas();
    if (!reduceMotion.matches) {
      rafId = requestAnimationFrame(step);
    }
  };

  const startLoop = () => {
    if (document.hidden || !isVisible || document.documentElement.classList.contains('is-portal-route')) {
      return;
    }
    if (reduceMotion.matches) {
      renderCanvas();
      return;
    }
    if (!rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(step);
    }
  };

  pointButtons.forEach(btn => {
    const id = btn.dataset.expDest as ExperienceDestId | undefined;
    if (!id || !EXPERIENCE_DESTINATIONS[id]) return;
    btn.addEventListener('pointerenter', () => setActiveDest(id));
    btn.addEventListener('focus', () => setActiveDest(id));
    btn.addEventListener('click', () => {
      setActiveDest(id);
      navigateToTarget(EXPERIENCE_DESTINATIONS[id].target);
    });
  });

  orbButtons.forEach(btn => {
    const id = btn.dataset.expTrigger as ExperienceDestId | undefined;
    if (!id || !EXPERIENCE_DESTINATIONS[id]) return;
    btn.addEventListener('pointerenter', () => setActiveDest(id));
    btn.addEventListener('focus', () => setActiveDest(id));
    btn.addEventListener('click', () => {
      setActiveDest(id);
      navigateToTarget(EXPERIENCE_DESTINATIONS[id].target);
    });
  });

  stageEl.addEventListener(
    'pointermove',
    e => {
      if (!finePointer.matches || reduceMotion.matches || e.pointerType === 'touch') return;
      const rect = stageEl.getBoundingClientRect();
      targetTiltX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      targetTiltY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      if (globeWrap) {
        globeWrap.style.transform = `translate3d(${(targetTiltX * 7).toFixed(1)}px, ${(targetTiltY * 7).toFixed(1)}px, 0)`;
      }
    },
    { passive: true }
  );

  stageEl.addEventListener('pointerleave', () => {
    targetTiltX = 0;
    targetTiltY = 0;
    if (globeWrap) {
      globeWrap.style.transform = '';
    }
  });

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          isVisible = entry.isIntersecting;
          if (isVisible) startLoop();
          else stopLoop();
        });
      },
      { threshold: 0.05 }
    );
    io.observe(sectionEl);
  }

  window.addEventListener(
    'resize',
    () => {
      sizeCanvas();
      renderCanvas();
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  sizeCanvas();
  setActiveDest('about');
  startLoop();
}

export function initPublicSite() {
  const bgVideoCtrl = initScrollBackgroundVideo();
  const backdropAndIntroCtrl = initOriginalBackdropAndIntro();
  initAmbientLightingAndHeroChoreography();
  initMagneticButtons();
  initHeroStatueTilt();
  initMarquee();
  initVeritasExperience();
  initNavigationAndProgress();
  initEbDropdown();
  initSectionReveal();

  // Render default Secretariat, Committees, FAQ, EB & Application views immediately before network response resolves
  renderSecretariat();
  renderCommittees();
  renderFaq();
  renderExecutiveBoard(DEFAULT_EB_DEPARTMENTS, DEFAULT_EB_MEMBERS);
  renderApplications(DEFAULT_APPLICATION_SETTINGS);
  initMagneticButtons();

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
    initMagneticButtons();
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
