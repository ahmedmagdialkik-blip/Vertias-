import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateConferenceForm,
  resolveInitialMode,
  computeScrollProgress,
  resolveResponsiveBgVideoSrc,
  resolveBgVideoPlaybackMode,
  shouldApplyScrubSeek,
  computeCardTilt,
  resolveNavbarVisibility,
  computeMagneticButtonOffset,
  stepSpringPhoto,
  shouldRevealOnScroll,
  computeHeroLetterLift,
  SCROLL_BG_PALETTE,
  computeScrollBackgroundState,
  computeStatueTilt,
  computeStatueScrollPose,
  computeTorchProximity,
  clampEmberCap,
  computeNormalizedPointer,
  computeExperienceGlobeFocus,
} from './veritasLogic';

test('validateConferenceForm rejects empty registration fields', () => {
  const result = validateConferenceForm({
    mode: 'register',
    fullName: '',
    email: 'invalid-email',
    institution: '',
    committee: '',
    experience: 'First-time',
    message: '',
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.fullName);
  assert.ok(result.errors.email);
  assert.ok(result.errors.institution);
  assert.ok(result.errors.committee);
});

test('validateConferenceForm accepts valid delegate registration', () => {
  const result = validateConferenceForm({
    mode: 'register',
    fullName: 'Elena Vance',
    email: 'elena.vance@university.edu',
    institution: 'Geneva Institute of Diplomacy',
    committee: 'UNSC',
    experience: 'Intermediate',
    message: '',
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
});

test('validateConferenceForm requires message in contact mode', () => {
  const failResult = validateConferenceForm({
    mode: 'contact',
    fullName: 'Marcus Chen',
    email: 'marcus@example.org',
    institution: '',
    committee: '',
    experience: '',
    message: 'Hi',
  });
  assert.equal(failResult.valid, false);
  assert.ok(failResult.errors.message);

  const okResult = validateConferenceForm({
    mode: 'contact',
    fullName: 'Marcus Chen',
    email: 'marcus@example.org',
    institution: '',
    committee: '',
    experience: '',
    message: 'Could you share group delegation fee details for 12 delegates?',
  });
  assert.equal(okResult.valid, true);
});

test('resolveInitialMode skips intro for reduced motion or autostart=1', () => {
  assert.equal(resolveInitialMode('', false), 'intro');
  assert.equal(resolveInitialMode('?autostart=1', false), 'ready');
  assert.equal(resolveInitialMode('', true), 'ready');
});

test('computeScrollProgress clamps between 0 and 1', () => {
  assert.equal(computeScrollProgress(0, 900, 900), 0);
  assert.equal(computeScrollProgress(500, 1900, 900), 0.5);
  assert.equal(computeScrollProgress(2000, 1900, 900), 1);
  assert.equal(computeScrollProgress(-50, 1900, 900), 0);
});

test('resolveResponsiveBgVideoSrc picks vertical mobile video on phones and widescreen video on tablet/desktop', () => {
  const desktop = '/assets/aistudio/Statue_of_Liberty_torch_ignites_f42923cf_ff77abed.mp4';
  const mobile = '/assets/aistudio/Statue_of_Liberty_torch_ignites_09ee262b_cd34ed3a.mp4';
  assert.equal(resolveResponsiveBgVideoSrc(true, desktop, mobile), mobile);
  assert.equal(resolveResponsiveBgVideoSrc(false, desktop, mobile), desktop);
  assert.equal(resolveResponsiveBgVideoSrc(true, desktop, ''), desktop);
});

test('resolveBgVideoPlaybackMode uses scroll-scrub on phones and tablet/desktop, and reduced-motion when preferred', () => {
  assert.equal(resolveBgVideoPlaybackMode(true, false), 'scroll-scrub');
  assert.equal(resolveBgVideoPlaybackMode(false, false), 'scroll-scrub');
  assert.equal(resolveBgVideoPlaybackMode(true, true), 'reduced-motion');
  assert.equal(resolveBgVideoPlaybackMode(false, true), 'reduced-motion');
});

test('shouldApplyScrubSeek gates seeks on readyState, active seeking, initial frame, and delta threshold', () => {
  assert.equal(shouldApplyScrubSeek(true, 4, 1.5, 0.5, 0.016), false);
  assert.equal(shouldApplyScrubSeek(false, 0, 1.5, 0.5, 0.016), false);
  assert.equal(shouldApplyScrubSeek(false, 1, 0, -1, 0.016), true);
  assert.equal(shouldApplyScrubSeek(false, 4, 0.505, 0.5, 0.016), false);
  assert.equal(shouldApplyScrubSeek(false, 4, 0.55, 0.5, 0.016), true);
});

test('computeCardTilt respects 6deg limit and reduced motion', () => {
  const tilted = computeCardTilt(2, -2, 6, false);
  assert.equal(tilted.rotateX, 6);
  assert.equal(tilted.rotateY, 6);

  const reduced = computeCardTilt(1, 1, 6, true);
  assert.deepEqual(reduced, { rotateX: 0, rotateY: 0 });
});

test('resolveNavbarVisibility keeps navbar visible near top or with focus', () => {
  assert.equal(resolveNavbarVisibility(40, 20, false), 'visible');
  assert.equal(resolveNavbarVisibility(400, 18, false), 'hidden');
  assert.equal(resolveNavbarVisibility(400, 18, true), 'visible');
  assert.equal(resolveNavbarVisibility(400, -12, false), 'visible');
});

test('computeMagneticButtonOffset follows cursor near button and zeros on reducedMotion', () => {
  const near = computeMagneticButtonOffset(200, 300, 140, 46, 250, 310, 9, 24, false);
  assert.ok(near.x > 0 && near.x <= 9);
  assert.ok(near.y > 0 && near.y <= 9);

  const far = computeMagneticButtonOffset(200, 300, 140, 46, 600, 300, 9, 24, false);
  assert.deepEqual(far, { x: 0, y: 0 });

  const reduced = computeMagneticButtonOffset(200, 300, 140, 46, 220, 305, 9, 24, true);
  assert.deepEqual(reduced, { x: 0, y: 0 });
});

test('stepSpringPhoto settles displaced photo cleanly back to rest', () => {
  let state = { x: 120, y: -60, vx: 80, vy: -40 };
  for (let i = 0; i < 180; i++) {
    state = stepSpringPhoto(state, 0.016);
  }
  assert.deepEqual(state, { x: 0, y: 0, vx: 0, vy: 0 });
});

test('shouldRevealOnScroll triggers within viewport threshold or immediately with reduced motion', () => {
  assert.equal(shouldRevealOnScroll(700, 820, 120, 900, 0.88, false), true);
  assert.equal(shouldRevealOnScroll(840, 960, 120, 900, 0.88, false), false);
  assert.equal(shouldRevealOnScroll(1200, 1320, 120, 900, 0.88, true), true);
});

test('computeHeroLetterLift lifts letters near pointer and returns zero outside radius or with reduced motion', () => {
  const exact = computeHeroLetterLift(200, 300, 200, 300, 120, 14, false);
  assert.equal(exact.liftY, -14);
  assert.equal(exact.glow, 1);

  const edge = computeHeroLetterLift(200, 300, 320, 300, 120, 14, false);
  assert.deepEqual(edge, { liftY: 0, glow: 0 });

  const reduced = computeHeroLetterLift(200, 300, 200, 300, 120, 14, true);
  assert.deepEqual(reduced, { liftY: 0, glow: 0 });
});

test('computeScrollBackgroundState smoothly blends ink -> cream -> taupe based on scroll position', () => {
  const anchors = [
    { centerY: 0, rgb: SCROLL_BG_PALETTE.ink },
    { centerY: 1000, rgb: SCROLL_BG_PALETTE.cream },
    { centerY: 2000, rgb: SCROLL_BG_PALETTE.taupe },
  ];

  const atHero = computeScrollBackgroundState(0, anchors);
  assert.deepEqual(atHero.rgb, [26, 18, 23]);
  assert.equal(atHero.isDark, true);
  assert.equal(atHero.darkness, 1);

  const midInkCream = computeScrollBackgroundState(500, anchors);
  assert.ok(midInkCream.rgb[0] > 26 && midInkCream.rgb[0] < 237);

  const atCream = computeScrollBackgroundState(1000, anchors);
  assert.deepEqual(atCream.rgb, [237, 230, 214]);
  assert.equal(atCream.isDark, false);
  assert.equal(atCream.darkness, 0);

  const atTaupe = computeScrollBackgroundState(2500, anchors);
  assert.deepEqual(atTaupe.rgb, [186, 177, 160]);
  assert.equal(atTaupe.isDark, false);
});

test('computeStatueTilt tilts toward cursor within 8deg limit and zeros under reducedMotion', () => {
  const rightBottom = computeStatueTilt(1000, 900, 600, 500, 300, 300, 8, false);
  assert.equal(rightBottom.tiltY, 8);
  assert.equal(rightBottom.tiltX, -8);

  const subtle = computeStatueTilt(750, 350, 600, 500, 300, 300, 8, false);
  assert.equal(subtle.tiltY, 4);
  assert.equal(subtle.tiltX, 4);

  const reduced = computeStatueTilt(1000, 900, 600, 500, 300, 300, 8, true);
  assert.deepEqual(reduced, { tiltX: 0, tiltY: 0 });
});

test('computeStatueScrollPose shrinks 70vh to 28vh pinned on desktop and hides after hero under 700px', () => {
  const desktopHero = computeStatueScrollPose(0, 900, 0, 1440);
  assert.equal(desktopHero.scale, 1);
  assert.equal(desktopHero.isPinned, false);
  assert.equal(desktopHero.visible, true);

  const desktopScrolled = computeStatueScrollPose(900, 900, 0.8, 1440);
  assert.equal(desktopScrolled.scale, 0.4);
  assert.equal(desktopScrolled.isPinned, true);
  assert.equal(desktopScrolled.visible, true);
  assert.ok(desktopScrolled.driftY < 0);
  assert.ok(desktopScrolled.rotateZ < 0);

  const mobileHero = computeStatueScrollPose(0, 844, 0, 390);
  assert.equal(mobileHero.visible, true);

  const mobileAfterHero = computeStatueScrollPose(700, 844, 0.4, 390);
  assert.equal(mobileAfterHero.visible, false);
});

test('computeTorchProximity doubles glow during flare and clampEmberCap caps mobile at 40', () => {
  const calm = computeTorchProximity(800, 800, 100, 100, 220, -1, false, false);
  const near = computeTorchProximity(110, 110, 100, 100, 220, -1, false, false);
  assert.ok(near.proximity > 0.9);
  assert.ok(near.glowScale > calm.glowScale);
  assert.ok(near.targetEmbers > calm.targetEmbers);

  const peakFlare = computeTorchProximity(800, 800, 100, 100, 220, 72, false, false);
  assert.ok(peakFlare.flareStrength > 0.98);
  assert.ok(peakFlare.glowScale >= calm.glowScale * 1.98);

  const reduced = computeTorchProximity(110, 110, 100, 100, 220, 72, false, true);
  assert.equal(reduced.targetEmbers, 0);

  assert.equal(clampEmberCap(120, true), 40);
  assert.equal(clampEmberCap(120, false), 65);
});

test('computeNormalizedPointer clamps pointer coordinates and centers when reducedMotion is active', () => {
  const centered = computeNormalizedPointer(500, 400, 1000, 800, false);
  assert.equal(centered.nx, 0);
  assert.equal(centered.ny, 0);
  assert.equal(centered.xPct, 50);
  assert.equal(centered.yPct, 50);

  const clamped = computeNormalizedPointer(1500, -40, 1000, 800, false);
  assert.equal(clamped.nx, 1);
  assert.equal(clamped.ny, -1);
  assert.equal(clamped.xPct, 100);
  assert.equal(clamped.yPct, 0);

  const reduced = computeNormalizedPointer(900, 700, 1000, 800, true);
  assert.deepEqual(reduced, { nx: 0, ny: 0, xPct: 50, yPct: 38 });
});

test('computeExperienceGlobeFocus interpolates shortest path toward target longitude', () => {
  const snapped = computeExperienceGlobeFocus(0.78, 0, 0.25, true);
  assert.equal(snapped, -0.78);

  const stepped = computeExperienceGlobeFocus(0.78, 0, 0.5, false);
  assert.equal(stepped, -0.39);
});
