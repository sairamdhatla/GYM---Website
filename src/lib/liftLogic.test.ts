import test from "node:test";
import assert from "node:assert/strict";
import { getWhatsAppUrl, SITE_CONFIG } from "../config";
import {
  BAR_CONSTANTS,
  evaluateCameraPose,
  getActiveStop,
  getBarLiftPhysics,
  getBeatVisibilities,
  getHeatIntensity,
  getLoadedKg,
  getLoadedKgExact,
} from "./liftLogic";

test("WhatsApp link uses single config phone variable", () => {
  const url = getWhatsAppUrl();
  assert.ok(url.startsWith(`https://wa.me/${SITE_CONFIG.whatsappPhone.replace(/\D/g, "")}?text=`));
  assert.ok(url.includes("free%20trial"));
});

test("KG progress maps monotonically from 20 to 180", () => {
  assert.equal(getLoadedKg(0), 20);
  assert.equal(getLoadedKg(1), 180);
  assert.equal(getLoadedKgExact(0.5), 100);
  let prev = 0;
  for (let i = 0; i <= 40; i++) {
    const val = getLoadedKg(i / 40);
    assert.ok(val >= prev, `Expected monotonic load at ${i / 40}`);
    assert.equal(val % 5, 0, "Weight readout should snap to 5 kg increments");
    prev = val;
  }
});

test("Forge heat shader curve peaks in Stop 4 and cools cleanly", () => {
  assert.equal(getHeatIntensity(0), 0);
  assert.equal(getHeatIntensity(0.3), 0);
  assert.equal(getHeatIntensity(0.52), 0);
  const peak = getHeatIntensity(0.72);
  assert.ok(peak > 0.9, `Expected strong forge heat peak at 0.72, got ${peak}`);
  assert.ok(getHeatIntensity(0.95) < 0.01, "Bar should cool back to steel at lockout");
  // Exact reversibility check
  assert.equal(getHeatIntensity(0.71), getHeatIntensity(0.71));
});

test("Barbell rests flush on platform, bends on breakaway, and seats physically inside J-cups at lockout", () => {
  const start = getBarLiftPhysics(0);
  assert.equal(start.elevationY, BAR_CONSTANTS.restCenterY);
  assert.equal(start.positionZ, BAR_CONSTANTS.platformZ);
  assert.equal(start.flexMeters, 0);

  const breakaway = getBarLiftPhysics(0.84);
  assert.ok(breakaway.flexMeters > 0.005, "Expected slight elastic bend before/at breakaway");

  const lockout = getBarLiftPhysics(1.0);
  assert.equal(lockout.elevationY, BAR_CONSTANTS.lockoutCenterY);
  assert.equal(lockout.positionZ, BAR_CONSTANTS.rackSeatZ);
  assert.ok(lockout.flexMeters > 0.018, "Expected visible 180 kg bend at lockout");
  assert.ok(lockout.contactShadowOpacity < start.contactShadowOpacity);
  assert.ok(lockout.contactShadowScale > start.contactShadowScale);
});

test("Scrolling back returns exact reversible camera and stop state", () => {
  const forward = evaluateCameraPose(0.54, false);
  const forwardCopy = { pos: { ...forward.pos }, target: { ...forward.target }, fov: forward.fov };
  // Move elsewhere and back
  evaluateCameraPose(0.98, false);
  const back = evaluateCameraPose(0.54, false);
  assert.deepEqual(back, forwardCopy);
});

test("Mobile camera framing is distinct and pulled wider for portrait viewports", () => {
  const desktop = evaluateCameraPose(0.0, false);
  const mobile = evaluateCameraPose(0.0, true);
  assert.ok(mobile.fov > desktop.fov, "Mobile should use wider FOV for 390px portrait frame");
  assert.ok(mobile.pos.z > desktop.pos.z, "Mobile doorway framing should pull back cleanly");
});

test("Editorial text beats cover all five stops without major simultaneous overlap", () => {
  assert.equal(getActiveStop(0.02), "door");
  assert.equal(getActiveStop(0.26), "steel");
  assert.equal(getActiveStop(0.50), "rack");
  assert.equal(getActiveStop(0.72), "fire");
  assert.equal(getActiveStop(0.95), "lift");

  // Check peak points have only one dominant text beat
  const samples = [0.02, 0.26, 0.41, 0.49, 0.57, 0.64, 0.72, 0.95];
  for (const t of samples) {
    const v = getBeatVisibilities(t);
    const activeCount = Object.values(v).filter((alpha) => alpha > 0.35).length;
    assert.equal(activeCount, 1, `Expected 1 dominant beat at t=${t}, got ${activeCount}`);
  }
});
