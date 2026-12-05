export interface ConferenceFormInput {
  mode: 'register' | 'contact';
  fullName: string;
  email: string;
  institution: string;
  committee: string;
  experience: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ConferenceFormInput, string>>;
}

export function validateConferenceForm(input: ConferenceFormInput): ValidationResult {
  const errors: Partial<Record<keyof ConferenceFormInput, string>> = {};
  const name = input.fullName.trim();
  const email = input.email.trim();
  const institution = input.institution.trim();
  const message = input.message.trim();

  if (name.length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailPattern.test(email)) {
    errors.email = 'Please provide a valid email address.';
  }

  if (input.mode === 'register') {
    if (institution.length < 2) {
      errors.institution = 'Please enter your school, university, or delegation.';
    }
    if (!input.committee.trim()) {
      errors.committee = 'Please select a preferred committee.';
    }
  } else {
    if (message.length < 10) {
      errors.message = 'Please enter an inquiry message of at least 10 characters.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function resolveInitialMode(
  search: string,
  prefersReducedMotion: boolean
): 'intro' | 'ready' {
  if (prefersReducedMotion) {
    return 'ready';
  }
  const params = new URLSearchParams(search);
  if (params.get('autostart') === '1') {
    return 'ready';
  }
  return 'intro';
}

export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number
): number {
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll === 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, scrollY / maxScroll));
}

export function resolveResponsiveBgVideoSrc(
  isPhoneViewport: boolean,
  desktopSrc: string,
  mobileSrc?: string
): string {
  const cleanMobile = (mobileSrc || '').trim();
  const cleanDesktop = (desktopSrc || '').trim();
  if (isPhoneViewport && cleanMobile) {
    return cleanMobile;
  }
  return cleanDesktop || cleanMobile;
}

export type BgVideoPlaybackMode = 'scroll-scrub' | 'reduced-motion';

export function resolveBgVideoPlaybackMode(
  _isPhoneViewport: boolean,
  prefersReducedMotion: boolean
): BgVideoPlaybackMode {
  if (prefersReducedMotion) {
    return 'reduced-motion';
  }
  return 'scroll-scrub';
}

export function shouldApplyScrubSeek(
  isSeeking: boolean,
  readyState: number,
  clampedTime: number,
  lastAppliedTime: number,
  minDeltaSec: number
): boolean {
  if (isSeeking || readyState < 1) {
    return false;
  }
  if (lastAppliedTime < 0) {
    return true;
  }
  return Math.abs(clampedTime - lastAppliedTime) > minDeltaSec;
}

export function computeCardTilt(
  normX: number,
  normY: number,
  maxDeg = 6,
  reducedMotion = false
): { rotateX: number; rotateY: number } {
  if (reducedMotion) {
    return { rotateX: 0, rotateY: 0 };
  }
  const cx = Math.min(1, Math.max(-1, normX));
  const cy = Math.min(1, Math.max(-1, normY));
  const limit = Math.min(6, Math.max(0, maxDeg));
  return {
    rotateX: Number((-cy * limit).toFixed(3)),
    rotateY: Number((cx * limit).toFixed(3)),
  };
}

export function resolveNavbarVisibility(
  scrollY: number,
  deltaY: number,
  hasFocusWithin: boolean
): 'visible' | 'hidden' {
  if (hasFocusWithin || scrollY < 80) {
    return 'visible';
  }
  if (deltaY > 4) {
    return 'hidden';
  }
  if (deltaY < -4) {
    return 'visible';
  }
  return 'visible';
}

export function computeMagneticButtonOffset(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  cursorX: number,
  cursorY: number,
  maxShift = 9,
  buffer = 24,
  reducedMotion = false
): { x: number; y: number } {
  if (reducedMotion || width <= 0 || height <= 0) {
    return { x: 0, y: 0 };
  }
  const dx = cursorX - centerX;
  const dy = cursorY - centerY;
  const rx = width / 2 + buffer;
  const ry = height / 2 + buffer;
  if (Math.abs(dx) > rx || Math.abs(dy) > ry) {
    return { x: 0, y: 0 };
  }
  const nx = dx / rx;
  const ny = dy / ry;
  return {
    x: Number(Math.max(-maxShift, Math.min(maxShift, nx * maxShift)).toFixed(2)),
    y: Number(Math.max(-maxShift, Math.min(maxShift, ny * maxShift)).toFixed(2)),
  };
}

export interface PhotoSpringState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function stepSpringPhoto(
  state: PhotoSpringState,
  dtSeconds: number,
  stiffness = 175,
  damping = 14
): PhotoSpringState {
  const dt = Math.min(0.05, Math.max(0, dtSeconds));
  if (dt === 0) return state;
  const ax = -stiffness * state.x - damping * state.vx;
  const ay = -stiffness * state.y - damping * state.vy;
  const vx = state.vx + ax * dt;
  const vy = state.vy + ay * dt;
  const x = state.x + vx * dt;
  const y = state.y + vy * dt;
  if (Math.hypot(x, y) < 0.08 && Math.hypot(vx, vy) < 0.5) {
    return { x: 0, y: 0, vx: 0, vy: 0 };
  }
  return { x, y, vx, vy };
}

export function shouldRevealOnScroll(
  top: number,
  bottom: number,
  height: number,
  viewportHeight: number,
  thresholdRatio = 0.88,
  reducedMotion = false
): boolean {
  if (reducedMotion) return true;
  if (height <= 0 || viewportHeight <= 0) return false;
  return top < viewportHeight * thresholdRatio && bottom > 0;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function computeHeroLetterLift(
  letterCenterX: number,
  letterCenterY: number,
  cursorX: number,
  cursorY: number,
  radius = 120,
  maxLiftPx = 14,
  reducedMotion = false
): { liftY: number; glow: number } {
  if (reducedMotion || radius <= 0 || maxLiftPx <= 0) {
    return { liftY: 0, glow: 0 };
  }
  const dist = Math.hypot(cursorX - letterCenterX, cursorY - letterCenterY);
  if (dist >= radius) {
    return { liftY: 0, glow: 0 };
  }
  const t = 1 - dist / radius;
  const eased = t * t * (3 - 2 * t);
  return {
    liftY: Number((-eased * maxLiftPx).toFixed(2)),
    glow: Number(eased.toFixed(3)),
  };
}

export const SCROLL_BG_PALETTE = {
  ink: [26, 18, 23] as const,
  cream: [237, 230, 214] as const,
  taupe: [186, 177, 160] as const,
};

export interface ScrollBgAnchor {
  centerY: number;
  rgb: readonly [number, number, number];
}

export interface ScrollBackgroundState {
  rgb: [number, number, number];
  cssColor: string;
  luminance: number;
  isDark: boolean;
  darkness: number;
}

export function computeScrollBackgroundState(
  focalY: number,
  anchors: readonly ScrollBgAnchor[]
): ScrollBackgroundState {
  if (anchors.length === 0) {
    return {
      rgb: [26, 18, 23],
      cssColor: 'rgb(26, 18, 23)',
      luminance: 0.08,
      isDark: true,
      darkness: 1,
    };
  }
  let rgb: [number, number, number];
  if (focalY <= anchors[0].centerY) {
    rgb = [anchors[0].rgb[0], anchors[0].rgb[1], anchors[0].rgb[2]];
  } else if (focalY >= anchors[anchors.length - 1].centerY) {
    const last = anchors[anchors.length - 1].rgb;
    rgb = [last[0], last[1], last[2]];
  } else {
    let idx = 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (focalY >= anchors[i].centerY && focalY <= anchors[i + 1].centerY) {
        idx = i;
        break;
      }
    }
    const a = anchors[idx];
    const b = anchors[idx + 1];
    const span = Math.max(1, b.centerY - a.centerY);
    const rawT = clamp01((focalY - a.centerY) / span);
    const edgeT = clamp01((rawT - 0.18) / 0.64);
    const smoothT = edgeT * edgeT * (3 - 2 * edgeT);
    rgb = [
      Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * smoothT),
      Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * smoothT),
      Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * smoothT),
    ];
  }
  const luminance = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  const isDark = luminance < 0.34;
  const darkness = clamp01(1 - (luminance - 0.14) / 0.34);
  return {
    rgb,
    cssColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
    luminance: Number(luminance.toFixed(4)),
    isDark,
    darkness: Number(darkness.toFixed(4)),
  };
}

export function computeStatueTilt(
  pointerX: number,
  pointerY: number,
  centerX: number,
  centerY: number,
  spanX: number,
  spanY: number,
  maxDeg = 8,
  reducedMotion = false
): { tiltX: number; tiltY: number } {
  if (reducedMotion || maxDeg <= 0 || spanX <= 0 || spanY <= 0) {
    return { tiltX: 0, tiltY: 0 };
  }
  const limit = Math.min(8, maxDeg);
  const nx = Math.max(-1, Math.min(1, (pointerX - centerX) / spanX));
  const ny = Math.max(-1, Math.min(1, (pointerY - centerY) / spanY));
  return {
    tiltX: Number((-ny * limit).toFixed(3)),
    tiltY: Number((nx * limit).toFixed(3)),
  };
}

export interface StatueScrollPose {
  heroTransition: number;
  scale: number;
  rotateZ: number;
  driftY: number;
  isPinned: boolean;
  visible: boolean;
}

export function computeStatueScrollPose(
  scrollY: number,
  viewportHeight: number,
  scrollProgress: number,
  viewportWidth: number
): StatueScrollPose {
  const vh = Math.max(1, viewportHeight);
  const heroSpan = vh * 0.65;
  const rawT = clamp01(scrollY / heroSpan);
  const easeT = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
  const isSmallScreen = viewportWidth < 700;
  const clampedProgress = clamp01(scrollProgress);

  if (isSmallScreen) {
    return {
      heroTransition: easeT,
      scale: 1,
      rotateZ: Number((-clampedProgress * 3).toFixed(3)),
      driftY: Number((-rawT * 36).toFixed(2)),
      isPinned: false,
      visible: rawT < 0.92,
    };
  }

  return {
    heroTransition: easeT,
    scale: Number((1 - easeT * 0.6).toFixed(4)),
    rotateZ: Number((-clampedProgress * 4.5).toFixed(3)),
    driftY: Number((-clampedProgress * 22).toFixed(2)),
    isPinned: rawT > 0.5,
    visible: true,
  };
}

export interface TorchVisualState {
  proximity: number;
  flareStrength: number;
  glowScale: number;
  glowOpacity: number;
  targetEmbers: number;
}

export function computeTorchProximity(
  cursorX: number,
  cursorY: number,
  torchX: number,
  torchY: number,
  radius = 220,
  flareElapsedMs = -1,
  isMobile = false,
  reducedMotion = false
): TorchVisualState {
  const dist = Math.hypot(cursorX - torchX, cursorY - torchY);
  const prox = !reducedMotion && radius > 0 ? clamp01(1 - dist / radius) : 0;
  const flareDuration = 600;
  let flareStrength = 0;
  if (flareElapsedMs >= 0 && flareElapsedMs <= flareDuration) {
    const u = flareElapsedMs / flareDuration;
    flareStrength = u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.5);
  }
  const glowScale = Number(((1 + prox * 0.45) * (1 + flareStrength)).toFixed(3));
  const glowOpacity = Number(Math.min(1, (0.68 + prox * 0.24) * (1 + flareStrength)).toFixed(3));
  const baseEmbers = Math.round(10 + prox * 22 + flareStrength * 28);
  const targetEmbers = reducedMotion ? 0 : clampEmberCap(baseEmbers, isMobile);

  return {
    proximity: Number(prox.toFixed(3)),
    flareStrength: Number(flareStrength.toFixed(3)),
    glowScale,
    glowOpacity,
    targetEmbers,
  };
}

export function clampEmberCap(desiredCount: number, isMobile: boolean): number {
  const cap = isMobile ? 40 : 65;
  return Math.max(0, Math.min(cap, Math.round(desiredCount)));
}

export interface PointerParallaxState {
  nx: number;
  ny: number;
  xPct: number;
  yPct: number;
}

export function computeNormalizedPointer(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  reducedMotion = false
): PointerParallaxState {
  if (reducedMotion || viewportWidth <= 0 || viewportHeight <= 0) {
    return { nx: 0, ny: 0, xPct: 50, yPct: 38 };
  }
  const u = clamp01(clientX / viewportWidth);
  const v = clamp01(clientY / viewportHeight);
  return {
    nx: Number(((u - 0.5) * 2).toFixed(4)),
    ny: Number(((v - 0.5) * 2).toFixed(4)),
    xPct: Number((u * 100).toFixed(2)),
    yPct: Number((v * 100).toFixed(2)),
  };
}

export function computeExperienceGlobeFocus(
  targetLon: number,
  currentFocusLon: number,
  stepRatio: number,
  reducedMotion = false
): number {
  if (reducedMotion) {
    return -targetLon;
  }
  const desired = -targetLon;
  const twoPi = Math.PI * 2;
  let delta = (desired - currentFocusLon) % twoPi;
  if (delta > Math.PI) delta -= twoPi;
  if (delta < -Math.PI) delta += twoPi;
  const t = clamp01(stepRatio);
  return Number((currentFocusLon + delta * t).toFixed(5));
}
