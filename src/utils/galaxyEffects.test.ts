import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRipples,
  advanceShootingStars,
  advanceSparkles,
  computeOptimalCanvasDpr,
  computeParallaxCamera,
  computeRippleDisplacement,
  createGravityRipple,
  createShootingStar,
  createSparkle,
  findHoveredPlanet,
  generateAsteroidBelt,
  generateDistantStarfield,
  nudgeSparklesFromRipple,
} from './galaxyEffects';

test('computeParallaxCamera clamps normalized pointer input and returns bounded 3D camera angles', () => {
  const center = computeParallaxCamera(0, 0);
  assert.equal(center.shiftX, 0);
  assert.equal(center.shiftY, 0);

  const extreme = computeParallaxCamera(5, -5);
  assert.equal(extreme.shiftX, 24);
  assert.equal(extreme.shiftY, -16);
  assert.ok(extreme.tiltX < 0.44);
  assert.ok(extreme.tiltZ > -0.1);
});

test('generateAsteroidBelt places grains cleanly between Mars and Jupiter orbits', () => {
  const belt = generateAsteroidBelt(120);
  assert.equal(belt.length, 120);
  for (const grain of belt) {
    assert.ok(grain.radius >= 190 && grain.radius <= 218);
    assert.ok(grain.size > 0.5 && grain.size < 2.2);
  }
});

test('generateDistantStarfield builds 1,800+ multi-tint pinpoint stars across unit viewport', () => {
  const field = generateDistantStarfield();
  assert.equal(field.length, 1800);
  const tints = new Set(field.map((s) => s.tint));
  assert.ok(tints.size >= 5);
  for (const s of field) {
    assert.ok(s.x >= 0 && s.x <= 1);
    assert.ok(s.y >= 0 && s.y <= 1);
    assert.ok(s.size >= 0.7 && s.size <= 1.5);
    assert.ok(s.alpha >= 0.45 && s.alpha <= 1.0);
  }
});

test('sparkle, gravitational ripple, and shooting star lifecycles advance and cull cleanly', () => {
  const sparkles = advanceSparkles([createSparkle(100, 120, 20, -10, 1)], 0.25);
  assert.equal(sparkles.length, 1);
  assert.ok(sparkles[0].x > 100);
  assert.equal(advanceSparkles(sparkles, 2.0).length, 0);

  const ripples = advanceRipples([createGravityRipple(300, 300, 180)], 0.3);
  assert.equal(ripples.length, 1);
  assert.ok(ripples[0].radius > 6 && ripples[0].radius < 180);
  assert.equal(advanceRipples(ripples, 2.0).length, 0);

  const stars = advanceShootingStars([createShootingStar(1440, 900, 0.3)], 0.2);
  assert.equal(stars.length, 1);
  assert.ok(stars[0].x > 0 && stars[0].y > 0);
  assert.equal(advanceShootingStars(stars, 3.0).length, 0);
});

test('gravitational ripples nudge nearby sparkles and dust particles radially outward', () => {
  const near = createSparkle(160, 120, 0, 0, 1);
  const far = createSparkle(900, 900, 0, 0, 2);
  const nudged = nudgeSparklesFromRipple([near, far], 120, 120, 180, 100);
  assert.ok(nudged[0].vx > 50);
  assert.equal(nudged[0].vy, 0);
  assert.equal(nudged[1].vx, 0);

  const ripple = advanceRipples([createGravityRipple(100, 100, 180)], 0.25)[0];
  const disp = computeRippleDisplacement(100 + ripple.radius, 100, [ripple]);
  assert.ok(disp.dx > 0);
  assert.equal(disp.dy, 0);
});

test('findHoveredPlanet detects nearest planet within hover threshold and ignores off-target pointer', () => {
  const planets = [
    { id: 'earth', label: 'Earth • Living Oasis', sx: 400, sy: 300, radius: 8.5 },
    { id: 'saturn', label: 'Saturn • Ringed Giant', sx: 620, sy: 360, radius: 12 },
  ];
  assert.equal(findHoveredPlanet(410, 305, planets)?.id, 'earth');
  assert.equal(findHoveredPlanet(635, 365, planets)?.id, 'saturn');
  assert.equal(findHoveredPlanet(100, 100, planets), null);
  assert.equal(findHoveredPlanet(-10, -10, planets), null);
});

test('computeOptimalCanvasDpr caps mobile DPR at 1.5 and desktop DPR at 2 for 60fps smoothness', () => {
  assert.equal(computeOptimalCanvasDpr(3, 390), 1.5);
  assert.equal(computeOptimalCanvasDpr(2, 390), 1.5);
  assert.equal(computeOptimalCanvasDpr(1.25, 390), 1.25);
  assert.equal(computeOptimalCanvasDpr(3, 1440), 2);
  assert.equal(computeOptimalCanvasDpr(2, 1440), 2);
  assert.equal(computeOptimalCanvasDpr(0, 1440), 1);
  assert.equal(computeOptimalCanvasDpr(Number.NaN, 1440), 1);
});
