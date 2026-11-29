export type CatPhase =
  | 'walk_in'
  | 'sitting'
  | 'startle_meow'
  | 'run_exit'
  | 'exited';

export interface CatChoreographyState {
  phase: CatPhase;
  elapsedInSection: number;
  walkInProgress: number; // 0 (off-screen right) -> 1 (in front of map)
  exitProgress: number; // 0 (spot where clicked) -> 1 (off-screen left)
  sitFactor: number; // 1 (sitting upright on hind legs) -> 0 (standing/walking/running)
  lickFactor: number; // 0..1 intensity of paw licking (0 in calm map-sit mode)
  pawTargetFactor: number; // kept at 0
  inspectFactor: number; // 0..1 attentive pose
  lookAtUserFactor: number; // 0..1 head turned toward camera/user
  meowOpen: number; // 0..1 jaw opening + vocalization pulse on click/touch
  meowActive: boolean; // true while reacting to user click/touch
  gaitCycle: number; // phase angle (rad) for walking/running stride
  isRunning: boolean; // true during run_exit scamper
  isVisible: boolean; // false once cat has run off-screen left
}

export interface CatStepConfig {
  walkInDuration: number;
  sitBlendDuration: number;
  startleMeowDuration: number;
  runExitDuration: number;
}

export const DEFAULT_CAT_CONFIG: CatStepConfig = {
  walkInDuration: 1.5,
  sitBlendDuration: 0.45,
  startleMeowDuration: 0.55,
  runExitDuration: 1.65,
};

export function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function smoothstep01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the About-section Persian cat state machine:
 *   1. Enters from off-screen right (`walk_in`) and walks smoothly toward the bottom-right corner of the info card
 *   2. Sits cleanly in that space (`sitting`), waiting calmly for interaction
 *   3. If clicked or touched during EITHER `walk_in` or `sitting` (`triggeredAtElapsed !== null`):
 *      - Quickly gets up / perks up & meows (`startle_meow`)
 *      - Runs away rapidly off the left side of the screen (`run_exit` -> `exited`)
 */
export function evaluateCatChoreography(
  elapsed: number,
  triggeredAtElapsed: number | null = null,
  triggerSitFactor = 0,
  config: CatStepConfig = DEFAULT_CAT_CONFIG
): CatChoreographyState {
  const t = Math.max(0, elapsed);
  const walkStrideEnd = Math.PI * 4.0;

  // Handle interactive escape when clicked/touched during walk_in OR sitting
  if (triggeredAtElapsed !== null) {
    const dtSinceClick = Math.max(0, t - triggeredAtElapsed);
    const frozenWalkIn = clamp01(triggeredAtElapsed / config.walkInDuration);
    const baseGait = frozenWalkIn * walkStrideEnd;

    // Phase 3: Startle, stand up from sit (if sitting), and meow
    if (dtSinceClick < config.startleMeowDuration) {
      const u = dtSinceClick / config.startleMeowDuration;
      const sitFade = triggerSitFactor * (1 - smoothstep01(u * 1.35));
      const meowWave = Math.sin(u * Math.PI);
      return {
        phase: 'startle_meow',
        elapsedInSection: t,
        walkInProgress: smoothstep01(frozenWalkIn),
        exitProgress: 0,
        sitFactor: sitFade,
        lickFactor: 0,
        pawTargetFactor: 0,
        inspectFactor: 0,
        lookAtUserFactor: 1 - u * 0.65,
        meowOpen: meowWave,
        meowActive: true,
        gaitCycle: baseGait,
        isRunning: false,
        isVisible: true,
      };
    }

    const afterStartle = dtSinceClick - config.startleMeowDuration;

    // Phase 4: Run briskly off the left side of the screen
    if (afterStartle < config.runExitDuration) {
      const u = afterStartle / config.runExitDuration;
      const runProgress = smoothstep01(u * 0.25) * 0.1 + u * 0.9;
      const tailMeow = u < 0.35 ? Math.sin(((u / 0.35) * 0.5 + 0.5) * Math.PI) * 0.55 : 0;
      return {
        phase: 'run_exit',
        elapsedInSection: t,
        walkInProgress: smoothstep01(frozenWalkIn),
        exitProgress: clamp01(runProgress),
        sitFactor: 0,
        lickFactor: 0,
        pawTargetFactor: 0,
        inspectFactor: 0,
        lookAtUserFactor: 0,
        meowOpen: tailMeow,
        meowActive: u < 0.35,
        gaitCycle: baseGait + u * Math.PI * 13.5,
        isRunning: true,
        isVisible: true,
      };
    }

    // Phase 5: Gone off-screen left
    return {
      phase: 'exited',
      elapsedInSection: t,
      walkInProgress: smoothstep01(frozenWalkIn),
      exitProgress: 1,
      sitFactor: 0,
      lickFactor: 0,
      pawTargetFactor: 0,
      inspectFactor: 0,
      lookAtUserFactor: 0,
      meowOpen: 0,
      meowActive: false,
      gaitCycle: baseGait + Math.PI * 13.5,
      isRunning: true,
      isVisible: false,
    };
  }

  // Phase 1: Walk in smoothly from right edge of the screen to the bottom-right corner of the info card
  if (t < config.walkInDuration) {
    const u = t / config.walkInDuration;
    const walkInProgress = smoothstep01(u);
    return {
      phase: 'walk_in',
      elapsedInSection: t,
      walkInProgress,
      exitProgress: 0,
      sitFactor: 0,
      lickFactor: 0,
      pawTargetFactor: 0,
      inspectFactor: 0,
      lookAtUserFactor: smoothstep01((u - 0.5) / 0.5) * 0.35,
      meowOpen: 0,
      meowActive: false,
      gaitCycle: u * walkStrideEnd,
      isRunning: false,
      isVisible: true,
    };
  }

  // Phase 2: Sit calmly in the bottom-right info card space awaiting click/touch
  const afterWalk = t - config.walkInDuration;
  const sitFactor = smoothstep01(afterWalk / config.sitBlendDuration);

  return {
    phase: 'sitting',
    elapsedInSection: t,
    walkInProgress: 1,
    exitProgress: 0,
    sitFactor,
    lickFactor: 0,
    pawTargetFactor: 0,
    inspectFactor: 0,
    lookAtUserFactor: 0.72 * sitFactor,
    meowOpen: 0,
    meowActive: false,
    gaitCycle: walkStrideEnd,
    isRunning: false,
    isVisible: true,
  };
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Computes pixel start (off-screen right edge), sit target (bottom-right open space of the About info card),
 * and off-screen left exit anchor inside the About section container.
 */
export function computeAboutCatFloorAnchors(
  sectionWidth: number,
  sectionHeight: number,
  targetRectRel?: { left: number; top: number; width: number; height: number } | null,
  isMobile?: boolean
): { startPx: Point2D; sitPx: Point2D; exitPx: Point2D } {
  const floorY = targetRectRel
    ? Math.min(
        sectionHeight - (isMobile ? 8 : 18),
        targetRectRel.top + targetRectRel.height + (isMobile ? 42 : 58)
      )
    : sectionHeight - (isMobile ? 18 : 28);

  const startPx: Point2D = {
    x: sectionWidth + (isMobile ? 110 : 165),
    y: floorY,
  };

  const sitPx: Point2D = targetRectRel
    ? {
        x: targetRectRel.left + targetRectRel.width * (isMobile ? 0.85 : 0.92),
        y: floorY,
      }
    : {
        x: sectionWidth * (isMobile ? 0.84 : 0.88),
        y: floorY,
      };

  const exitPx: Point2D = {
    x: isMobile ? -160 : -240,
    y: floorY,
  };

  return { startPx, sitPx, exitPx };
}
