import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CAT_CONFIG,
  computeAboutCatFloorAnchors,
  evaluateCatChoreography,
} from './catBehavior';

test('cat enters from right side of screen in walk_in pose and then sits in front of map', () => {
  const { walkInDuration, sitBlendDuration } = DEFAULT_CAT_CONFIG;

  const startState = evaluateCatChoreography(0.2, null, 0);
  assert.equal(startState.phase, 'walk_in');
  assert.equal(startState.sitFactor, 0);
  assert.equal(startState.meowActive, false);
  assert.equal(startState.isVisible, true);
  assert.ok(startState.walkInProgress > 0 && startState.walkInProgress < 0.2);

  const midWalkState = evaluateCatChoreography(walkInDuration * 0.5, null, 0);
  assert.equal(midWalkState.phase, 'walk_in');
  assert.ok(midWalkState.walkInProgress > 0.3 && midWalkState.walkInProgress < 0.7);
  assert.ok(midWalkState.gaitCycle > 0);

  const sittingState = evaluateCatChoreography(walkInDuration + sitBlendDuration + 0.5, null, 0);
  assert.equal(sittingState.phase, 'sitting');
  assert.equal(sittingState.walkInProgress, 1);
  assert.equal(sittingState.sitFactor, 1);
  assert.equal(sittingState.meowActive, false);
  assert.equal(sittingState.isVisible, true);
});

test('clicking or touching cat while sitting makes her get up, meow, and run off the left side', () => {
  const { walkInDuration, sitBlendDuration, startleMeowDuration, runExitDuration } =
    DEFAULT_CAT_CONFIG;
  const clickElapsed = walkInDuration + sitBlendDuration + 1.2;

  // Immediately after click/touch: startle_meow while standing up from sitFactor=1 -> 0
  const startleState = evaluateCatChoreography(clickElapsed + startleMeowDuration * 0.5, clickElapsed, 1);
  assert.equal(startleState.phase, 'startle_meow');
  assert.equal(startleState.meowActive, true);
  assert.ok(startleState.meowOpen > 0.5);
  assert.ok(startleState.sitFactor < 0.6 && startleState.sitFactor >= 0);
  assert.equal(startleState.isVisible, true);

  // Mid-run exit: gets off hind legs and scampers fast leftward
  const runState = evaluateCatChoreography(
    clickElapsed + startleMeowDuration + runExitDuration * 0.5,
    clickElapsed,
    1
  );
  assert.equal(runState.phase, 'run_exit');
  assert.equal(runState.sitFactor, 0);
  assert.equal(runState.isRunning, true);
  assert.ok(runState.exitProgress > 0.3 && runState.exitProgress < 0.8);
  assert.equal(runState.isVisible, true);

  // Exited completely off-screen left
  const exitedState = evaluateCatChoreography(
    clickElapsed + startleMeowDuration + runExitDuration + 0.2,
    clickElapsed,
    1
  );
  assert.equal(exitedState.phase, 'exited');
  assert.equal(exitedState.exitProgress, 1);
  assert.equal(exitedState.isVisible, false);
});

test('clicking or touching cat MID-WALK interrupts walk_in, triggers meow, and runs away left', () => {
  const { walkInDuration, startleMeowDuration, runExitDuration } = DEFAULT_CAT_CONFIG;
  const clickMidWalk = walkInDuration * 0.45;

  const startleState = evaluateCatChoreography(
    clickMidWalk + startleMeowDuration * 0.4,
    clickMidWalk,
    0
  );
  assert.equal(startleState.phase, 'startle_meow');
  assert.equal(startleState.meowActive, true);
  assert.equal(startleState.sitFactor, 0);
  assert.equal(startleState.isVisible, true);

  const runState = evaluateCatChoreography(
    clickMidWalk + startleMeowDuration + runExitDuration * 0.5,
    clickMidWalk,
    0
  );
  assert.equal(runState.phase, 'run_exit');
  assert.equal(runState.isRunning, true);
  assert.ok(runState.exitProgress > 0.3);

  const exitedState = evaluateCatChoreography(
    clickMidWalk + startleMeowDuration + runExitDuration + 0.2,
    clickMidWalk,
    0
  );
  assert.equal(exitedState.phase, 'exited');
  assert.equal(exitedState.isVisible, false);
});

test('computeAboutCatFloorAnchors enters off-screen right, sits in bottom-right of info card, and runs off-screen left', () => {
  const { startPx, sitPx, exitPx } = computeAboutCatFloorAnchors(
    1440,
    620,
    { left: 637, top: 80, width: 691, height: 430 },
    false
  );
  assert.ok(startPx.x > 1440);
  assert.ok(sitPx.x > 637 + 691 * 0.85 && sitPx.x <= 637 + 691);
  assert.ok(sitPx.y > 510 && sitPx.y < 620);
  assert.ok(exitPx.x < 0);
});
