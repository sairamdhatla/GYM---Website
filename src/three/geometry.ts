import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { BAR_CONSTANTS } from "../lib/liftLogic";
import { applyForgeHeatShader } from "./shaders";
import type { ProceduralTextureSet } from "./textures";

export interface BarbellAssembly {
  group: THREE.Group;
  /** Plates per side [innermost .. outermost hero 20 kg] */
  leftPlates: THREE.Group[];
  rightPlates: THREE.Group[];
  /** Resting X positions for each plate slot relative to bar center */
  plateRestOffsets: number[];
  contactShadow: THREE.Mesh;
  /** Updates vertical elevation, depth Z seating, elastic bar whip bend, sleeve plate drop, and contact shadow */
  updatePhysics: (
    elevationY: number,
    positionZ: number,
    flexMeters: number,
    shadowOpacity: number,
    shadowScale: number,
    plateSlides: [number, number, number, number],
  ) => void;
  dispose: () => void;
}

export interface SceneGeometries {
  barbell: BarbellAssembly;
  rack: THREE.Group;
  room: THREE.Group;
  forgeLightAnchor: THREE.Vector3;
  dispose: () => void;
}

/** Shared material bundle so draw calls stay low and every material shares consistent PBR tuning */
function buildMaterials(
  textures: ProceduralTextureSet,
  sharedForgeUniforms: {
    uHeat: { value: number };
    uTime: { value: number };
    uFlexAmount: { value: number };
  },
) {
  const concrete = new THREE.MeshStandardMaterial({
    color: 0xd0d0d4,
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.018,
    roughnessMap: textures.concreteRough,
    roughness: 0.92,
    metalness: 0.04,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0xd8d8dc,
    map: textures.rubberMap,
    bumpMap: textures.rubberBump,
    bumpScale: 0.014,
    roughnessMap: textures.rubberRough,
    roughness: 0.88,
    metalness: 0.04,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: 0xdcd4ca,
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.01,
    roughness: 0.62,
    metalness: 0.02,
  });

  // 28mm diamond-knurled bar shaft steel
  const knurledSteel = new THREE.MeshStandardMaterial({
    color: 0xc8cdd4,
    map: textures.knurlMap,
    bumpMap: textures.knurlBump,
    bumpScale: 0.016,
    roughnessMap: textures.knurlRough,
    roughness: 0.42,
    metalness: 0.94,
    envMapIntensity: 1.35,
  });
  applyForgeHeatShader(knurledSteel, sharedForgeUniforms, { isBarFlex: true, heatGain: 0.88 });

  // Brushed machined steel (static trim, hub rings, collars)
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xc4c9d0,
    map: textures.brushedSteelMap,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.008,
    roughnessMap: textures.brushedSteelRough,
    roughness: 0.28,
    metalness: 0.96,
    envMapIntensity: 1.45,
  });

  // Flexing barbell sleeve steel (shares bar-whip bend + subtle forge heat)
  const brushedSteelFlex = brushedSteel.clone();
  applyForgeHeatShader(brushedSteelFlex, sharedForgeUniforms, { isBarFlex: true, heatGain: 0.72 });

  // Cast iron plate rim (matte dark steel catches grazing bevel light)
  const plateIron = new THREE.MeshStandardMaterial({
    color: 0x3b3f46,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.009,
    roughnessMap: textures.brushedSteelRough,
    roughness: 0.56,
    metalness: 0.76,
    envMapIntensity: 1.1,
  });
  applyForgeHeatShader(plateIron, sharedForgeUniforms, { isBarFlex: false, heatGain: 0.92 });

  // Embossed plate face with "ORUGALLU'S GYM" and "20 KG"
  const plateFace = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plateFaceMap,
    bumpMap: textures.plateFaceBump,
    bumpScale: 0.022,
    roughnessMap: textures.plateFaceRough,
    roughness: 0.54,
    metalness: 0.78,
    envMapIntensity: 1.25,
  });
  applyForgeHeatShader(plateFace, sharedForgeUniforms, {
    heatMask: textures.plateHeatMask,
    isBarFlex: false,
    heatGain: 1.15,
  });

  // Inner subtle bronze/brass bushing ring on sleeves (classic powerlifting detail)
  const bronzeRing = new THREE.MeshStandardMaterial({
    color: 0x8f6b47,
    roughness: 0.32,
    metalness: 0.9,
    envMapIntensity: 1.2,
  });

  // Power rack heavy powder-coated matte black/gunmetal steel
  const rackSteel = new THREE.MeshStandardMaterial({
    color: 0x202226,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.005,
    roughness: 0.52,
    metalness: 0.55,
    envMapIntensity: 0.95,
  });

  // Raw machined steel bolts, J-cup pins & hardware
  const chromeHardware = new THREE.MeshStandardMaterial({
    color: 0x9aa0aa,
    roughness: 0.24,
    metalness: 0.95,
    envMapIntensity: 1.35,
  });

  // UHMW black plastic liner inside J-cups (matte roughness contrast)
  const uhmw = new THREE.MeshStandardMaterial({
    color: 0x101113,
    roughness: 0.85,
    metalness: 0.02,
  });

  // Subtle painted rack plate iron (spare plates on rear pegs)
  const spareIron = new THREE.MeshStandardMaterial({
    color: 0x2a2d33,
    roughness: 0.58,
    metalness: 0.68,
    envMapIntensity: 0.9,
  });

  // Matte steel collar snap-latch accent (volt-lime #CCF019 anodized ring when locked)
  const lockRing = new THREE.MeshStandardMaterial({
    color: 0xccf019,
    roughness: 0.34,
    metalness: 0.62,
    envMapIntensity: 1.0,
  });

  // Carved Warangal basalt granite for Kakatiya-inspired monumental pillars & lintel
  const basalt = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.026,
    roughnessMap: textures.concreteRough,
    roughness: 0.86,
    metalness: 0.08,
  });

  // Industrial ceiling steel I-beam
  const iBeam = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.68,
    metalness: 0.62,
  });

  // Overhead high-bay glowing diffuser lens
  const lampLens = new THREE.MeshStandardMaterial({
    color: 0xfff0d6,
    emissive: 0xffd7a3,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.0,
  });

  const all: THREE.Material[] = [
    concrete,
    rubber,
    wood,
    knurledSteel,
    brushedSteel,
    brushedSteelFlex,
    plateIron,
    plateFace,
    bronzeRing,
    rackSteel,
    chromeHardware,
    uhmw,
    spareIron,
    lockRing,
    basalt,
    iBeam,
    lampLens,
  ];

  return {
    concrete,
    rubber,
    wood,
    knurledSteel,
    brushedSteel,
    brushedSteelFlex,
    plateIron,
    plateFace,
    bronzeRing,
    rackSteel,
    chromeHardware,
    uhmw,
    spareIron,
    lockRing,
    basalt,
    iBeam,
    lampLens,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}

/** Builds one 45 cm calibrated cast-iron 20 kg plate with beveled edges and embossed face discs */
function createWeightPlate(
  mats: ReturnType<typeof buildMaterials>,
  outerRadius: number,
  thickness: number,
  disposables: THREE.BufferGeometry[],
  showEmbossedFace: boolean,
): THREE.Group {
  const plate = new THREE.Group();
  const boreR = 0.0265;
  const bevel = 0.0085;
  const halfT = thickness / 2;

  // Lathe profile around Y-axis, then rotate into X-facing orientation
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(boreR, -halfT),
    new THREE.Vector2(boreR + 0.022, -halfT),
    new THREE.Vector2(boreR + 0.025, -halfT + 0.007),
    new THREE.Vector2(outerRadius - 0.032, -halfT + 0.007),
    new THREE.Vector2(outerRadius - 0.028, -halfT),
    new THREE.Vector2(outerRadius - bevel, -halfT),
    new THREE.Vector2(outerRadius, -halfT + bevel),
    new THREE.Vector2(outerRadius, halfT - bevel),
    new THREE.Vector2(outerRadius - bevel, halfT),
    new THREE.Vector2(outerRadius - 0.028, halfT),
    new THREE.Vector2(outerRadius - 0.032, halfT - 0.007),
    new THREE.Vector2(boreR + 0.025, halfT - 0.007),
    new THREE.Vector2(boreR + 0.022, halfT),
    new THREE.Vector2(boreR, halfT),
  ];

  const latheGeo = new THREE.LatheGeometry(pts, 48);
  latheGeo.rotateZ(Math.PI / 2); // Align bore along X axis (bar axis)
  latheGeo.computeVertexNormals();
  disposables.push(latheGeo);

  const body = new THREE.Mesh(latheGeo, mats.plateIron);
  body.castShadow = true;
  body.receiveShadow = true;
  plate.add(body);

  // Embossed face decals seated flush inside the outer lip on both faces
  if (showEmbossedFace) {
    const faceR = outerRadius - 0.004;
    const faceGeo = new THREE.CircleGeometry(faceR, 48);
    disposables.push(faceGeo);

    // +X face (visible looking from the right side during Stop 2 macro!)
    const posFace = new THREE.Mesh(faceGeo, mats.plateFace);
    posFace.rotation.y = Math.PI / 2;
    posFace.position.x = halfT + 0.0008;
    posFace.castShadow = false;
    posFace.receiveShadow = true;
    plate.add(posFace);

    // -X face (visible when orbiting left or viewing from front-left)
    const negFace = new THREE.Mesh(faceGeo, mats.plateFace);
    negFace.rotation.y = -Math.PI / 2;
    negFace.position.x = -halfT - 0.0008;
    negFace.castShadow = false;
    negFace.receiveShadow = true;
    plate.add(negFace);

    // Subtle machined chrome center collar ring protruding 4 mm for extra depth
    const hubGeo = new THREE.CylinderGeometry(0.042, 0.046, thickness + 0.006, 28, 1, true);
    hubGeo.rotateZ(Math.PI / 2);
    disposables.push(hubGeo);
    const hubMesh = new THREE.Mesh(hubGeo, mats.brushedSteel);
    plate.add(hubMesh);
  }

  return plate;
}

/** Builds the 2.20 m Olympic barbell with 4 × 20 kg plates per side (180 kg total) */
function createOlympicBarbell(
  mats: ReturnType<typeof buildMaterials>,
  textures: ProceduralTextureSet,
  disposables: THREE.BufferGeometry[],
): BarbellAssembly {
  const group = new THREE.Group();
  group.position.set(0, BAR_CONSTANTS.restCenterY, 0);

  // High X-segment shaft so vertex shader bar-whip bending looks physically smooth
  const shaftGeo = new THREE.CylinderGeometry(
    BAR_CONSTANTS.shaftRadius,
    BAR_CONSTANTS.shaftRadius,
    BAR_CONSTANTS.collarSpan,
    32,
    40,
  );
  shaftGeo.rotateZ(Math.PI / 2);
  disposables.push(shaftGeo);
  const shaft = new THREE.Mesh(shaftGeo, mats.knurledSteel);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Subtle smooth steel knurl mark rings (powerlifting 81 cm marks + outer grip bands)
  const markGeo = new THREE.CylinderGeometry(
    BAR_CONSTANTS.shaftRadius + 0.0004,
    BAR_CONSTANTS.shaftRadius + 0.0004,
    0.006,
    24,
  );
  markGeo.rotateZ(Math.PI / 2);
  disposables.push(markGeo);
  for (const mx of [-0.405, 0.405, -0.455, 0.455]) {
    const mark = new THREE.Mesh(markGeo, mats.brushedSteel);
    mark.position.x = mx;
    group.add(mark);
  }

  // Sleeves, inner shoulders, bronze bushings, and end-caps on both ends
  const shoulderLen = 0.032;
  const sleeveLen = 0.415;
  const shoulderGeo = new THREE.CylinderGeometry(0.036, 0.038, shoulderLen, 32);
  shoulderGeo.rotateZ(Math.PI / 2);
  disposables.push(shoulderGeo);

  const sleeveGeo = new THREE.CylinderGeometry(
    BAR_CONSTANTS.sleeveRadius,
    BAR_CONSTANTS.sleeveRadius,
    sleeveLen,
    32,
    18,
  );
  sleeveGeo.rotateZ(Math.PI / 2);
  disposables.push(sleeveGeo);

  const bushingGeo = new THREE.CylinderGeometry(0.029, 0.029, 0.008, 28);
  bushingGeo.rotateZ(Math.PI / 2);
  disposables.push(bushingGeo);

  const endCapGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.012, 24);
  endCapGeo.rotateZ(Math.PI / 2);
  disposables.push(endCapGeo);

  for (const side of [-1, 1]) {
    const shoulderX = side * (BAR_CONSTANTS.collarSpan / 2 + shoulderLen / 2);
    const shoulder = new THREE.Mesh(shoulderGeo, mats.brushedSteelFlex);
    shoulder.position.x = shoulderX;
    shoulder.castShadow = true;
    shoulder.receiveShadow = true;
    group.add(shoulder);

    const bushing = new THREE.Mesh(bushingGeo, mats.bronzeRing);
    bushing.position.x = side * (BAR_CONSTANTS.collarSpan / 2 + 0.002);
    group.add(bushing);

    const sleeveX = side * (BAR_CONSTANTS.collarSpan / 2 + shoulderLen + sleeveLen / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, mats.brushedSteelFlex);
    sleeve.position.x = sleeveX;
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    group.add(sleeve);

    const endCap = new THREE.Mesh(endCapGeo, mats.plateIron);
    endCap.position.x = side * (BAR_CONSTANTS.collarSpan / 2 + shoulderLen + sleeveLen + 0.002);
    group.add(endCap);
  }

  // Four 20 kg calibrated steel/iron plates per side (total = 20 + 8*20 = 180 kg)
  const plateThickness = 0.056;
  const plateGap = 0.004;
  const firstPlateX = BAR_CONSTANTS.collarSpan / 2 + shoulderLen + plateThickness / 2 + 0.006;
  const plateRestOffsets = [0, 1, 2, 3].map(
    (idx) => firstPlateX + idx * (plateThickness + plateGap),
  );

  const leftPlates: THREE.Group[] = [];
  const rightPlates: THREE.Group[] = [];

  for (let i = 0; i < 4; i++) {
    const isHeroOuter = i === 3;
    const lp = createWeightPlate(mats, BAR_CONSTANTS.plateRadius, plateThickness, disposables, isHeroOuter);
    lp.position.x = -plateRestOffsets[i];
    // Slight varied rotation on inner plates for organic realism; upright embossed text on outer hero
    if (!isHeroOuter) lp.rotation.x = i * 0.65;
    group.add(lp);
    leftPlates.push(lp);

    const rp = createWeightPlate(mats, BAR_CONSTANTS.plateRadius, plateThickness, disposables, isHeroOuter);
    rp.position.x = plateRestOffsets[i];
    if (!isHeroOuter) rp.rotation.x = -i * 0.55;
    group.add(rp);
    rightPlates.push(rp);
  }

  // Machined steel snap-lock collars gripping outer plates
  const collarGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.036, 32);
  collarGeo.rotateZ(Math.PI / 2);
  disposables.push(collarGeo);

  const latchGeo = new RoundedBoxGeometry(0.022, 0.022, 0.058, 2, 0.004);
  disposables.push(latchGeo);

  const collarBandGeo = new THREE.TorusGeometry(0.044, 0.0035, 10, 32);
  collarBandGeo.rotateY(Math.PI / 2);
  disposables.push(collarBandGeo);

  const collarOffset = plateRestOffsets[3] + plateThickness / 2 + 0.022;
  const collars: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const cGroup = new THREE.Group();
    const cBody = new THREE.Mesh(collarGeo, mats.brushedSteel);
    cBody.castShadow = true;
    cGroup.add(cBody);

    const cBand = new THREE.Mesh(collarBandGeo, mats.lockRing);
    cBand.position.x = side * 0.008;
    cGroup.add(cBand);

    const cLatch = new THREE.Mesh(latchGeo, mats.plateIron);
    cLatch.position.set(0, 0.044, 0);
    cGroup.add(cLatch);

    cGroup.position.x = side * collarOffset;
    group.add(cGroup);
    collars.push(cGroup);
  }

  // Soft radial contact shadow directly beneath the bar on the deadlift platform
  const shadowGeo = new THREE.PlaneGeometry(2.55, 0.92);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, BAR_CONSTANTS.platformTopY + 0.003, 0);

  const updatePhysics = (
    elevationY: number,
    positionZ: number,
    flexMeters: number,
    shadowOpacity: number,
    shadowScale: number,
    plateSlides: [number, number, number, number],
  ) => {
    group.position.y = elevationY;
    group.position.z = positionZ;
    contactShadow.position.z = positionZ;
    const shaftMat = mats.knurledSteel.userData.forgeUniforms as { uFlexAmount: { value: number } };
    if (shaftMat) shaftMat.uFlexAmount.value = flexMeters;

    for (let i = 0; i < 4; i++) {
      // Slide each plate smoothly inward onto the sleeve as user scrolls
      const slideOffset = (1 - plateSlides[i]) * 0.14;
      const xOff = plateRestOffsets[i] + slideOffset;
      const normX = Math.min(1, xOff / 1.08);
      const dropY = -(normX * normX) * flexMeters;
      const tiltZ = -2 * (normX / 1.08) * flexMeters * 0.95;

      const lp = leftPlates[i];
      lp.position.x = -xOff;
      lp.position.y = dropY;
      lp.rotation.z = -tiltZ;
      lp.visible = plateSlides[i] > 0.02 || i === 3;

      const rp = rightPlates[i];
      rp.position.x = xOff;
      rp.position.y = dropY;
      rp.rotation.z = tiltZ;
      rp.visible = plateSlides[i] > 0.02 || i === 3;
    }

    // Collars ride the flexed sleeve ends
    const cNorm = Math.min(1, collarOffset / 1.08);
    const cDropY = -(cNorm * cNorm) * flexMeters;
    const cTilt = -2 * (cNorm / 1.08) * flexMeters * 0.95;
    collars[0].position.set(-collarOffset, cDropY, 0);
    collars[0].rotation.z = -cTilt;
    collars[1].position.set(collarOffset, cDropY, 0);
    collars[1].rotation.z = cTilt;

    // Contact shadow softens and spreads beneath the rising barbell
    shadowMat.opacity = shadowOpacity;
    contactShadow.scale.set(shadowScale, 1, shadowScale * 1.15);
  };

  return {
    group,
    leftPlates,
    rightPlates,
    plateRestOffsets,
    contactShadow,
    updatePhysics,
    dispose: () => {
      shadowMat.dispose();
    },
  };
}

/** Heavy bolted 4-post competition power rack with Westside holes, gussets, J-cups & safety arms */
function createPowerRack(
  mats: ReturnType<typeof buildMaterials>,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const rack = new THREE.Group();
  // Grounded flush behind the deadlift platform
  rack.position.set(0, 0, -1.65);

  const width = 1.22; // center-to-center left/right
  const depth = 1.18; // center-to-center front/back
  const height = 2.34;
  const tube = 0.075;

  // Beveled 75x75mm vertical steel uprights
  const uprightGeo = new RoundedBoxGeometry(tube, height, tube, 2, 0.008);
  disposables.push(uprightGeo);

  const baseFootGeo = new RoundedBoxGeometry(0.18, 0.016, 0.22, 2, 0.004);
  disposables.push(baseFootGeo);

  const uprightCoords: [number, number][] = [
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
  ];

  for (const [ux, uz] of uprightCoords) {
    const post = new THREE.Mesh(uprightGeo, mats.rackSteel);
    post.position.set(ux, height / 2, uz);
    post.castShadow = true;
    post.receiveShadow = true;
    rack.add(post);

    const foot = new THREE.Mesh(baseFootGeo, mats.rackSteel);
    foot.position.set(ux, 0.008, uz);
    foot.receiveShadow = true;
    rack.add(foot);
  }

  // Instanced laser-cut Westside pin holes on front/back faces of all 4 uprights
  const holeCountPerPost = 28;
  const totalHoles = holeCountPerPost * 4 * 2; // front & back faces
  const holeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.006, 12);
  holeGeo.rotateX(Math.PI / 2);
  disposables.push(holeGeo);
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x050506 });
  const holeMesh = new THREE.InstancedMesh(holeGeo, holeMat, totalHoles);
  const dummy = new THREE.Object3D();
  let hIdx = 0;
  for (const [ux, uz] of uprightCoords) {
    for (let i = 0; i < holeCountPerPost; i++) {
      const hy = 0.24 + i * 0.07;
      for (const sideZ of [-1, 1]) {
        dummy.position.set(ux, hy, uz + sideZ * (tube / 2 + 0.001));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        holeMesh.setMatrixAt(hIdx++, dummy.matrix);
      }
    }
  }
  holeMesh.instanceMatrix.needsUpdate = true;
  holeMesh.computeBoundingSphere();
  rack.add(holeMesh);

  // Horizontal side crossmembers (top & bottom)
  const sideBeamGeo = new RoundedBoxGeometry(tube * 0.92, tube * 0.92, depth, 2, 0.007);
  disposables.push(sideBeamGeo);
  for (const sx of [-width / 2, width / 2]) {
    const botBeam = new THREE.Mesh(sideBeamGeo, mats.rackSteel);
    botBeam.position.set(sx, 0.09, 0);
    botBeam.castShadow = true;
    rack.add(botBeam);

    const topBeam = new THREE.Mesh(sideBeamGeo, mats.rackSteel);
    topBeam.position.set(sx, height - 0.14, 0);
    topBeam.castShadow = true;
    rack.add(topBeam);
  }

  // Rear upper & lower crossmembers
  const rearBeamGeo = new RoundedBoxGeometry(width + tube, tube * 0.92, tube * 0.92, 2, 0.007);
  disposables.push(rearBeamGeo);
  const rearBot = new THREE.Mesh(rearBeamGeo, mats.rackSteel);
  rearBot.position.set(0, 0.09, -depth / 2);
  rack.add(rearBot);
  const rearTop = new THREE.Mesh(rearBeamGeo, mats.rackSteel);
  rearTop.position.set(0, height - 0.14, -depth / 2);
  rack.add(rearTop);

  // Front multi-grip knurled pull-up bar
  const pullupGeo = new THREE.CylinderGeometry(0.019, 0.019, width, 20);
  pullupGeo.rotateZ(Math.PI / 2);
  disposables.push(pullupGeo);
  const pullup = new THREE.Mesh(pullupGeo, mats.knurledSteel);
  pullup.position.set(0, height - 0.12, depth / 2);
  pullup.castShadow = true;
  rack.add(pullup);

  // Gusset plates & instanced chrome hex bolts at top/bottom corners
  const gussetGeo = new RoundedBoxGeometry(0.01, 0.16, 0.16, 1, 0.002);
  disposables.push(gussetGeo);
  const boltGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.098, 6);
  boltGeo.rotateZ(Math.PI / 2);
  disposables.push(boltGeo);
  const bolts = new THREE.InstancedMesh(boltGeo, mats.chromeHardware, 32);
  let bIdx = 0;

  for (const sx of [-width / 2, width / 2]) {
    const outX = sx + Math.sign(sx) * (tube / 2 + 0.004);
    for (const [gy, gz] of [
      [height - 0.14, depth / 2 - 0.06],
      [height - 0.14, -depth / 2 + 0.06],
      [0.12, depth / 2 - 0.06],
      [0.12, -depth / 2 + 0.06],
    ]) {
      const g = new THREE.Mesh(gussetGeo, mats.rackSteel);
      g.position.set(outX, gy, gz);
      rack.add(g);

      for (const dy of [-0.04, 0.04]) {
        for (const dz of [-0.04, 0.04]) {
          if (bIdx < 32) {
            dummy.position.set(sx, gy + dy, gz + dz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bolts.setMatrixAt(bIdx++, dummy.matrix);
          }
        }
      }
    }
  }
  bolts.instanceMatrix.needsUpdate = true;
  bolts.computeBoundingSphere();
  rack.add(bolts);

  // Heavy-duty gusseted J-cups mounted precisely so the 180 kg bar seats physically inside them at lockout
  const seatTopLocalY = BAR_CONSTANTS.lockoutCenterY - BAR_CONSTANTS.shaftRadius; // 1.226 m
  const seatCenterLocalZ = BAR_CONSTANTS.rackSeatZ - rack.position.z; // +0.67 m in rack local space
  const frontUprightFaceZ = depth / 2 + tube / 2; // 0.6275 m

  const jBackGeo = new RoundedBoxGeometry(0.094, 0.21, 0.018, 2, 0.003);
  const jSidePlateGeo = new RoundedBoxGeometry(0.012, 0.16, 0.105, 2, 0.002);
  const jShelfGeo = new RoundedBoxGeometry(0.094, 0.022, 0.105, 2, 0.003);
  const jUhmwPadGeo = new RoundedBoxGeometry(0.088, 0.016, 0.082, 2, 0.002);
  const jLipGeo = new RoundedBoxGeometry(0.094, 0.056, 0.02, 2, 0.003);
  const jLipPadGeo = new RoundedBoxGeometry(0.088, 0.042, 0.01, 2, 0.002);
  const jPinGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.135, 16);
  jPinGeo.rotateX(Math.PI / 2);
  disposables.push(jBackGeo, jSidePlateGeo, jShelfGeo, jUhmwPadGeo, jLipGeo, jLipPadGeo, jPinGeo);

  for (const sx of [-width / 2, width / 2]) {
    const jc = new THREE.Group();
    jc.position.set(sx, 0, 0);

    // Steel wrap-around backing plate bolted to front upright face
    const back = new THREE.Mesh(jBackGeo, mats.rackSteel);
    back.position.set(0, seatTopLocalY + 0.015, frontUprightFaceZ + 0.009);
    back.castShadow = true;
    back.receiveShadow = true;
    jc.add(back);

    // Reinforced lower steel cradle shelf supporting the UHMW liner
    const shelf = new THREE.Mesh(jShelfGeo, mats.rackSteel);
    shelf.position.set(0, seatTopLocalY - 0.027, seatCenterLocalZ + 0.004);
    shelf.castShadow = true;
    jc.add(shelf);

    // UHMW black wear liner whose top surface rests at exact y = 1.226 m (flush under shaft)
    const liner = new THREE.Mesh(jUhmwPadGeo, mats.uhmw);
    liner.position.set(0, seatTopLocalY - 0.008, seatCenterLocalZ + 0.002);
    jc.add(liner);

    // Side gusset fins wrapping left/right edges of the cup
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(jSidePlateGeo, mats.rackSteel);
      fin.position.set(side * 0.042, seatTopLocalY - 0.005, seatCenterLocalZ + 0.002);
      fin.castShadow = true;
      jc.add(fin);
    }

    // Thick front retention lip keeping bar securely trapped inside the J-cup
    const lip = new THREE.Mesh(jLipGeo, mats.rackSteel);
    lip.position.set(0, seatTopLocalY + 0.012, seatCenterLocalZ + 0.048);
    lip.castShadow = true;
    jc.add(lip);

    const lipPad = new THREE.Mesh(jLipPadGeo, mats.uhmw);
    lipPad.position.set(0, seatTopLocalY + 0.014, seatCenterLocalZ + 0.036);
    jc.add(lipPad);

    // Chrome quick-lock hitch pin passing through the upright
    const pin = new THREE.Mesh(jPinGeo, mats.chromeHardware);
    pin.position.set(0, seatTopLocalY + 0.055, depth / 2 + 0.005);
    jc.add(pin);

    rack.add(jc);
  }

  // Safety spotter straps / chrome pin-pipes inside rack
  const pipeGeo = new THREE.CylinderGeometry(0.022, 0.022, depth + 0.06, 16);
  pipeGeo.rotateX(Math.PI / 2);
  disposables.push(pipeGeo);
  for (const sx of [-width / 2, width / 2]) {
    const pipe = new THREE.Mesh(pipeGeo, mats.chromeHardware);
    pipe.position.set(sx, 0.78, 0);
    pipe.castShadow = true;
    rack.add(pipe);
  }

  // Rear weight storage pegs with spare cast-iron plates (depth + silhouette richness)
  const pegGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.28, 16);
  pegGeo.rotateZ(Math.PI / 2);
  disposables.push(pegGeo);

  const spare20Geo = new THREE.CylinderGeometry(0.22, 0.22, 0.04, 32);
  spare20Geo.rotateZ(Math.PI / 2);
  const spare10Geo = new THREE.CylinderGeometry(0.16, 0.16, 0.032, 28);
  spare10Geo.rotateZ(Math.PI / 2);
  disposables.push(spare20Geo, spare10Geo);

  for (const side of [-1, 1]) {
    const pegBaseX = side * (width / 2 + 0.14);
    for (const [py, geo, count] of [
      [0.42, spare20Geo, 2],
      [1.06, spare10Geo, 2],
    ] as const) {
      const peg = new THREE.Mesh(pegGeo, mats.chromeHardware);
      peg.position.set(pegBaseX, py, -depth / 2);
      rack.add(peg);
      for (let k = 0; k < count; k++) {
        const sp = new THREE.Mesh(geo, mats.spareIron);
        sp.position.set(side * (width / 2 + 0.065 + k * 0.045), py, -depth / 2);
        sp.castShadow = true;
        sp.receiveShadow = true;
        rack.add(sp);
      }
    }
  }

  // User-accessible dispose for holeMat
  rack.userData.extraDispose = () => holeMat.dispose();
  return rack;
}

/** Builds the dark concrete 5 AM architectural gym interior, doorway frame, platform & ceiling bay */
function createGymRoom(
  mats: ReturnType<typeof buildMaterials>,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const room = new THREE.Group();

  // Floor: interlocking dark rubber mats spanning entire gym room
  const floorGeo = new THREE.PlaneGeometry(16, 16);
  floorGeo.rotateX(-Math.PI / 2);
  disposables.push(floorGeo);
  const floor = new THREE.Mesh(floorGeo, mats.rubber);
  floor.receiveShadow = true;
  room.add(floor);

  // Deadlift lifting platform (3.0m x 2.0m x 0.04m) — grounded at y=0, top surface at y=0.04
  const platH = BAR_CONSTANTS.platformTopY;
  const platRubberGeo = new RoundedBoxGeometry(0.92, platH, 2.05, 2, 0.006);
  const platWoodGeo = new RoundedBoxGeometry(1.14, platH, 2.05, 2, 0.006);
  const platTrimGeo = new THREE.BoxGeometry(3.04, platH + 0.004, 0.035);
  const platTrimSideGeo = new THREE.BoxGeometry(0.035, platH + 0.004, 2.08);
  disposables.push(platRubberGeo, platWoodGeo, platTrimGeo, platTrimSideGeo);

  const centerWood = new THREE.Mesh(platWoodGeo, mats.wood);
  centerWood.position.set(0, platH / 2, 0);
  centerWood.receiveShadow = true;
  room.add(centerWood);

  for (const sx of [-1.04, 1.04]) {
    const sideRubber = new THREE.Mesh(platRubberGeo, mats.rubber);
    sideRubber.position.set(sx, platH / 2, 0);
    sideRubber.receiveShadow = true;
    room.add(sideRubber);
  }

  // Brushed steel angle-iron platform frame
  for (const sz of [-1.03, 1.03]) {
    const trim = new THREE.Mesh(platTrimGeo, mats.brushedSteel);
    trim.position.set(0, platH / 2, sz);
    room.add(trim);
  }
  for (const sx of [-1.51, 1.51]) {
    const trim = new THREE.Mesh(platTrimSideGeo, mats.brushedSteel);
    trim.position.set(sx, platH / 2, 0);
    room.add(trim);
  }

  // Corner steel anchor gusset plates + bolts fastening the deadlift platform flush to the floor
  const anchorPlateGeo = new RoundedBoxGeometry(0.14, 0.012, 0.14, 1, 0.002);
  const anchorBoltGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.018, 6);
  disposables.push(anchorPlateGeo, anchorBoltGeo);
  for (const ax of [-1.52, 1.52]) {
    for (const az of [-1.04, 1.04]) {
      const plate = new THREE.Mesh(anchorPlateGeo, mats.rackSteel);
      plate.position.set(ax, 0.006, az);
      room.add(plate);
      const bolt = new THREE.Mesh(anchorBoltGeo, mats.chromeHardware);
      bolt.position.set(ax, 0.013, az);
      room.add(bolt);
    }
  }

  // Architectural concrete walls
  const backWallGeo = new THREE.PlaneGeometry(14, 5.8);
  disposables.push(backWallGeo);
  const backWall = new THREE.Mesh(backWallGeo, mats.concrete);
  backWall.position.set(0, 2.9, -4.4);
  backWall.receiveShadow = true;
  room.add(backWall);

  const sideWallGeo = new THREE.PlaneGeometry(14, 5.8);
  disposables.push(sideWallGeo);
  const leftWall = new THREE.Mesh(sideWallGeo, mats.concrete);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-5.8, 2.9, 1.6);
  leftWall.receiveShadow = true;
  room.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, mats.concrete);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(5.8, 2.9, 1.6);
  rightWall.receiveShadow = true;
  room.add(rightWall);

  // Warangal / Kakatiya Fort-inspired monumental stepped basalt pillars flanking the rack sanctuary
  const plinthLowerGeo = new RoundedBoxGeometry(0.76, 0.24, 0.76, 2, 0.015);
  const plinthUpperGeo = new RoundedBoxGeometry(0.62, 0.26, 0.62, 2, 0.014);
  const shaftMainGeo = new RoundedBoxGeometry(0.46, 3.35, 0.46, 2, 0.02);
  const shaftBandGeo = new RoundedBoxGeometry(0.54, 0.14, 0.54, 2, 0.012);
  const capitalGeo = new RoundedBoxGeometry(0.66, 0.22, 0.66, 2, 0.015);
  const corbelGeo = new RoundedBoxGeometry(0.84, 0.2, 0.62, 2, 0.015);
  disposables.push(plinthLowerGeo, plinthUpperGeo, shaftMainGeo, shaftBandGeo, capitalGeo, corbelGeo);

  const pillarCoords: [number, number][] = [
    [-2.15, -3.55],
    [2.15, -3.55],
    [-4.25, -3.55],
    [4.25, -3.55],
  ];
  for (const [px, pz] of pillarCoords) {
    const pillar = new THREE.Group();
    pillar.position.set(px, 0, pz);

    const pLow = new THREE.Mesh(plinthLowerGeo, mats.basalt);
    pLow.position.y = 0.12;
    pLow.receiveShadow = true;
    pillar.add(pLow);

    const pHigh = new THREE.Mesh(plinthUpperGeo, mats.basalt);
    pHigh.position.y = 0.37;
    pHigh.castShadow = true;
    pHigh.receiveShadow = true;
    pillar.add(pHigh);

    const shaft = new THREE.Mesh(shaftMainGeo, mats.basalt);
    shaft.position.y = 2.18;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pillar.add(shaft);

    // Carved mid-shaft lotus/band moldings echoing Kakatiya pillars
    for (const by of [1.45, 2.75]) {
      const band = new THREE.Mesh(shaftBandGeo, mats.basalt);
      band.position.y = by;
      pillar.add(band);
    }

    const cap = new THREE.Mesh(capitalGeo, mats.basalt);
    cap.position.y = 3.96;
    pillar.add(cap);

    const corbel = new THREE.Mesh(corbelGeo, mats.basalt);
    corbel.position.y = 4.17;
    pillar.add(corbel);

    room.add(pillar);
  }

  // Stepped Kakatiya Kala Thoranam stone lintel beam framing the power rack bay
  const thorLintelMain = new THREE.Mesh(new RoundedBoxGeometry(5.1, 0.34, 0.56, 2, 0.018), mats.basalt);
  thorLintelMain.position.set(0, 4.38, -3.55);
  thorLintelMain.castShadow = true;
  thorLintelMain.receiveShadow = true;
  disposables.push(thorLintelMain.geometry);
  room.add(thorLintelMain);

  const thorCrownGeo = new RoundedBoxGeometry(3.2, 0.22, 0.44, 2, 0.014);
  const thorPeakGeo = new RoundedBoxGeometry(1.4, 0.18, 0.36, 2, 0.012);
  disposables.push(thorCrownGeo, thorPeakGeo);
  const thorCrown = new THREE.Mesh(thorCrownGeo, mats.basalt);
  thorCrown.position.set(0, 4.66, -3.55);
  room.add(thorCrown);
  const thorPeak = new THREE.Mesh(thorPeakGeo, mats.basalt);
  thorPeak.position.set(0, 4.86, -3.55);
  room.add(thorPeak);

  // Thin vertical steel inlay accent flanking the inner sanctuary pillars (echoes brand volt-lime very subtly)
  const trimStripGeo = new THREE.BoxGeometry(0.018, 2.8, 0.02);
  disposables.push(trimStripGeo);
  for (const sx of [-1.92, 1.92]) {
    const strip = new THREE.Mesh(trimStripGeo, mats.chromeHardware);
    strip.position.set(sx, 2.05, -3.32);
    room.add(strip);
  }

  // Subtle background steel plate storage tree (left-rear bay for authentic strength gym depth)
  const treeBaseGeo = new RoundedBoxGeometry(0.58, 0.04, 0.58, 2, 0.006);
  const treePostGeo = new RoundedBoxGeometry(0.075, 1.18, 0.075, 2, 0.006);
  const treePegGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.52, 14);
  treePegGeo.rotateZ(Math.PI / 2);
  const treePlateGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.042, 24);
  treePlateGeo.rotateZ(Math.PI / 2);
  disposables.push(treeBaseGeo, treePostGeo, treePegGeo, treePlateGeo);

  const plateTree = new THREE.Group();
  plateTree.position.set(-2.45, 0, -2.55);
  const tBase = new THREE.Mesh(treeBaseGeo, mats.rackSteel);
  tBase.position.y = 0.02;
  plateTree.add(tBase);
  const tPost = new THREE.Mesh(treePostGeo, mats.rackSteel);
  tPost.position.y = 0.59;
  tPost.castShadow = true;
  plateTree.add(tPost);
  for (const py of [0.32, 0.82]) {
    const tPeg = new THREE.Mesh(treePegGeo, mats.chromeHardware);
    tPeg.position.y = py;
    plateTree.add(tPeg);
    for (const s of [-1, 1]) {
      const tp = new THREE.Mesh(treePlateGeo, mats.spareIron);
      tp.position.set(s * 0.14, py, 0);
      tp.castShadow = true;
      plateTree.add(tp);
    }
  }
  room.add(plateTree);

  // Doorway frame for Stop 1 ("The Door") — camera sits just outside looking in
  const jambGeo = new THREE.BoxGeometry(1.1, 5.0, 0.28);
  const lintelGeo = new THREE.BoxGeometry(5.2, 1.2, 0.28);
  disposables.push(jambGeo, lintelGeo);
  const leftJamb = new THREE.Mesh(jambGeo, mats.concrete);
  leftJamb.position.set(-2.05, 2.5, 4.15);
  room.add(leftJamb);
  const rightJamb = new THREE.Mesh(jambGeo, mats.concrete);
  rightJamb.position.set(2.05, 2.5, 4.15);
  room.add(rightJamb);
  const lintel = new THREE.Mesh(lintelGeo, mats.concrete);
  lintel.position.set(0, 4.25, 4.15);
  room.add(lintel);

  // Dark ceiling & steel I-beams
  const ceilingGeo = new THREE.PlaneGeometry(16, 16);
  ceilingGeo.rotateX(Math.PI / 2);
  disposables.push(ceilingGeo);
  const ceiling = new THREE.Mesh(ceilingGeo, mats.iBeam);
  ceiling.position.y = 4.8;
  room.add(ceiling);

  const beamGeo = new THREE.BoxGeometry(12, 0.22, 0.16);
  disposables.push(beamGeo);
  for (const bz of [-2.8, -0.6, 1.6, 3.8]) {
    const beam = new THREE.Mesh(beamGeo, mats.iBeam);
    beam.position.set(0, 4.65, bz);
    room.add(beam);
  }

  // Suspended industrial high-bay pendant light casting the 5 AM key shaft
  const cordGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.72, 8);
  const shadeGeo = new THREE.CylinderGeometry(0.14, 0.42, 0.26, 24, 1, false);
  const lensGeo = new THREE.CircleGeometry(0.39, 24);
  lensGeo.rotateX(Math.PI / 2);
  disposables.push(cordGeo, shadeGeo, lensGeo);

  const fixture = new THREE.Group();
  fixture.position.set(0.35, 3.92, -0.15);
  const cord = new THREE.Mesh(cordGeo, mats.iBeam);
  cord.position.y = 0.42;
  fixture.add(cord);
  const shade = new THREE.Mesh(shadeGeo, mats.rackSteel);
  fixture.add(shade);
  const lens = new THREE.Mesh(lensGeo, mats.lampLens);
  lens.position.y = -0.132;
  fixture.add(lens);
  room.add(fixture);

  // Subtle background bench far right for gym authenticity (never competes with focal anchor)
  const benchPadGeo = new RoundedBoxGeometry(0.32, 0.075, 1.24, 2, 0.015);
  const benchFrameGeo = new RoundedBoxGeometry(0.08, 0.4, 0.92, 2, 0.008);
  const benchFootGeo = new RoundedBoxGeometry(0.46, 0.05, 0.08, 2, 0.006);
  disposables.push(benchPadGeo, benchFrameGeo, benchFootGeo);

  const bench = new THREE.Group();
  bench.position.set(2.85, 0, -2.55);
  bench.rotation.y = -0.35;
  const pad = new THREE.Mesh(benchPadGeo, mats.uhmw);
  pad.position.y = 0.44;
  pad.castShadow = true;
  bench.add(pad);
  const bSpine = new THREE.Mesh(benchFrameGeo, mats.rackSteel);
  bSpine.position.y = 0.22;
  bench.add(bSpine);
  for (const dz of [-0.46, 0.46]) {
    const bf = new THREE.Mesh(benchFootGeo, mats.rackSteel);
    bf.position.set(0, 0.025, dz);
    bench.add(bf);
  }
  room.add(bench);

  return room;
}

export function buildGymSceneGeometries(
  textures: ProceduralTextureSet,
  sharedForgeUniforms: {
    uHeat: { value: number };
    uTime: { value: number };
    uFlexAmount: { value: number };
  },
): SceneGeometries {
  const disposables: THREE.BufferGeometry[] = [];
  const mats = buildMaterials(textures, sharedForgeUniforms);

  const room = createGymRoom(mats, disposables);
  const rack = createPowerRack(mats, disposables);
  const barbell = createOlympicBarbell(mats, textures, disposables);

  return {
    barbell,
    rack,
    room,
    forgeLightAnchor: new THREE.Vector3(0, 0.36, 0.25),
    dispose: () => {
      for (const g of disposables) g.dispose();
      const extra = rack.userData.extraDispose as (() => void) | undefined;
      if (extra) extra();
      barbell.dispose();
      mats.dispose();
    },
  };
}
