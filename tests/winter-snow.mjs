import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const {
  DEFAULT_SNOW_BINS,
  MAX_SNOW_DRIFT_HEIGHT,
  MAX_SNOW_PENGUINS,
  SNOW_PER_PENGUIN,
  averageSnowDepthRatio,
  buildSnowPenguin,
  createInitialSnowbank,
  depositSnowAt,
  pickPenguinSpot,
  relaxSnowField,
  scoopSnowAt,
} = await import("../lib/winter-snow.ts");

// 1. Initial snowbank generates soft non-zero drifts bounded by MAX_SNOW_DRIFT_HEIGHT
const field = createInitialSnowbank(DEFAULT_SNOW_BINS);
assert.equal(field.length, DEFAULT_SNOW_BINS);
for (let i = 0; i < field.length; i++) {
  assert.ok(field[i] >= 8 && field[i] <= MAX_SNOW_DRIFT_HEIGHT, `bin ${i} out of bounds: ${field[i]}`);
}
const initialAvg = averageSnowDepthRatio(field);
assert.ok(initialAvg > 0.3 && initialAvg < 0.85, `expected natural initial drift ratio, got ${initialAvg}`);

// 2. Depositing snow raises local bins and relaxes smoothly without exceeding cap
const beforeCenter = field[Math.floor(field.length / 2)];
depositSnowAt(field, 0.5, 10);
assert.ok(field[Math.floor(field.length / 2)] >= beforeCenter);
for (let step = 0; step < 30; step++) {
  depositSnowAt(field, 0.5, 8);
  relaxSnowField(field);
}
for (let i = 0; i < field.length; i++) {
  assert.ok(field[i] >= 0 && field[i] <= MAX_SNOW_DRIFT_HEIGHT);
}

// 3. Cursor snow removal carves snow and yields positive collected snow units
const scoopField = createInitialSnowbank(120);
let totalCollected = 0;
let totalRemoved = 0;
for (let sweep = 0; sweep < 3; sweep++) {
  for (let x = 0.08; x <= 0.92; x += 0.06) {
    const res = scoopSnowAt(scoopField, x, 0.045, 0.58);
    totalRemoved += res.removedVolume;
    totalCollected += res.collectedUnits;
  }
}
assert.ok(totalRemoved > 200, `expected meaningful snow carved, got ${totalRemoved}`);
assert.ok(totalCollected >= SNOW_PER_PENGUIN, `2–3 sweeps should gather at least ${SNOW_PER_PENGUIN} snow, got ${totalCollected}`);
assert.ok(averageSnowDepthRatio(scoopField) < initialAvg, "carved snowbank should have less snow than initial");

// 4. Snow Penguin builder requires >= SNOW_PER_PENGUIN, spaces penguins cleanly, and caps at MAX_SNOW_PENGUINS
assert.equal(buildSnowPenguin([], SNOW_PER_PENGUIN - 1).penguin, null);

const penguins = [];
for (let i = 0; i < MAX_SNOW_PENGUINS; i++) {
  const { penguin, remainingSnow } = buildSnowPenguin(penguins, SNOW_PER_PENGUIN + 10);
  assert.ok(penguin, `expected penguin #${i + 1} to build`);
  assert.equal(remainingSnow, 10);
  assert.ok(penguin.xPercent >= 10 && penguin.xPercent <= 86);
  for (const prev of penguins) {
    assert.ok(Math.abs(prev.xPercent - penguin.xPercent) >= 10, "penguins should not overlap tightly");
  }
  penguins.push(penguin);
}
assert.equal(penguins.length, MAX_SNOW_PENGUINS);
assert.equal(buildSnowPenguin(penguins, SNOW_PER_PENGUIN * 2).penguin, null, "must respect MAX_SNOW_PENGUINS cap");

// Preferred click placement respects bounds and clears existing penguins
const customSpot = pickPenguinSpot([], 42.34);
assert.equal(customSpot, 42.3);
assert.ok(pickPenguinSpot([], -50) >= 10);
assert.ok(pickPenguinSpot([], 150) <= 86);

// 5. Verify Auri winter cap & neck scarf in both 3D WebGL scene and CSS fallback
const auriSceneSrc = fs.readFileSync(path.join(root, "app/components/auri/AuriScene.ts"), "utf8");
assert.ok(auriSceneSrc.includes("beanieDome") && auriSceneSrc.includes("pomGroup"), "3D Auri must wear a winter beanie cap + pom-pom");
assert.ok(auriSceneSrc.includes("scarfCollar") && auriSceneSrc.includes("scarfTailGroup"), "3D Auri must wear a neck scarf with swaying tails");

const auriCharSrc = fs.readFileSync(path.join(root, "app/components/auri/AuriCharacter.tsx"), "utf8");
assert.ok(auriCharSrc.includes("auri-cap") && auriCharSrc.includes("auri-scarf"), "Fallback Auri must include CSS winter cap and scarf");

// 6. Verify Footer mounts WinterSnowExperience and Admin does not
const siteSrc = fs.readFileSync(path.join(root, "app/site.tsx"), "utf8");
assert.ok(siteSrc.includes("WinterSnowLazy") && siteSrc.includes("winter-footer"), "Public Footer must mount WinterSnowExperience");
const adminSrc = fs.readFileSync(path.join(root, "app/admin.tsx"), "utf8");
assert.equal(adminSrc.includes("WinterSnow"), false, "Admin Studio must remain distraction-free without snowfall");

console.log("Winter snowfall, footer snowbank, Snow Penguin builder, and Auri winter outfit checks passed.");
