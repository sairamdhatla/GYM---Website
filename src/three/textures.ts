import * as THREE from "three";

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  rubberMap: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  rubberRough: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  knurlBump: THREE.CanvasTexture;
  knurlRough: THREE.CanvasTexture;
  knurlMap: THREE.CanvasTexture;
  brushedSteelMap: THREE.CanvasTexture;
  brushedSteelBump: THREE.CanvasTexture;
  brushedSteelRough: THREE.CanvasTexture;
  plateFaceMap: THREE.CanvasTexture;
  plateFaceBump: THREE.CanvasTexture;
  plateFaceRough: THREE.CanvasTexture;
  plateHeatMask: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG so every surface looks identical and cohesive on every load */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return { canvas, ctx };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Tileable board-formed poured concrete (dark charcoal architecture) */
function buildConcreteMaps(size: number, anisotropy: number) {
  const rand = mulberry32(101);
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);
  const cRough = makeCanvas(size);

  cMap.ctx.fillStyle = "#1a1b1d";
  cMap.ctx.fillRect(0, 0, size, size);
  cBump.ctx.fillStyle = "#808080";
  cBump.ctx.fillRect(0, 0, size, size);
  cRough.ctx.fillStyle = "#d8d8d8";
  cRough.ctx.fillRect(0, 0, size, size);

  // Subtle horizontal formwork pours & blotchy tonal variation
  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (0.12 + rand() * 0.25) * size;
    const shade = 20 + Math.floor(rand() * 24);
    const alpha = 0.08 + rand() * 0.14;
    const g = cMap.ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${shade},${shade},${shade + 2},${alpha})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    cMap.ctx.fillStyle = g;
    cMap.ctx.fillRect(0, 0, size, size);

    const bVal = 110 + Math.floor(rand() * 36);
    const bg = cBump.ctx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, `rgba(${bVal},${bVal},${bVal},0.16)`);
    bg.addColorStop(1, "rgba(128,128,128,0)");
    cBump.ctx.fillStyle = bg;
    cBump.ctx.fillRect(0, 0, size, size);
  }

  // Fine mineral grain & pinholes
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 0.5 + rand() * 1.8;
    const dark = rand() > 0.45;
    cMap.ctx.fillStyle = dark ? "rgba(8,8,10,0.35)" : "rgba(74,78,84,0.16)";
    cMap.ctx.fillRect(x, y, rad, rad);

    cBump.ctx.fillStyle = dark ? "rgba(40,40,40,0.38)" : "rgba(190,190,190,0.22)";
    cBump.ctx.fillRect(x, y, rad, rad);

    cRough.ctx.fillStyle = dark ? "rgba(235,235,235,0.22)" : "rgba(170,170,170,0.22)";
    cRough.ctx.fillRect(x, y, rad, rad);
  }

  // Architectural expansion joints & tie-rod holes
  const rows = 2;
  const cols = 2;
  const rowH = size / rows;
  const colW = size / cols;
  cMap.ctx.strokeStyle = "rgba(7,7,9,0.75)";
  cMap.ctx.lineWidth = Math.max(2, size / 256);
  cBump.ctx.strokeStyle = "rgba(22,22,22,0.9)";
  cBump.ctx.lineWidth = Math.max(2, size / 256);

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    cMap.ctx.beginPath();
    cMap.ctx.moveTo(0, y);
    cMap.ctx.lineTo(size, y);
    cMap.ctx.stroke();

    cBump.ctx.beginPath();
    cBump.ctx.moveTo(0, y);
    cBump.ctx.lineTo(size, y);
    cBump.ctx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    const x = c * colW;
    cMap.ctx.beginPath();
    cMap.ctx.moveTo(x, 0);
    cMap.ctx.lineTo(x, size);
    cMap.ctx.stroke();

    cBump.ctx.beginPath();
    cBump.ctx.moveTo(x, 0);
    cBump.ctx.lineTo(x, size);
    cBump.ctx.stroke();
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx1 = c * colW + colW * 0.2;
      const tx2 = c * colW + colW * 0.8;
      const ty = r * rowH + rowH * 0.5;
      for (const tx of [tx1, tx2]) {
        cMap.ctx.fillStyle = "rgba(9,9,11,0.8)";
        cMap.ctx.beginPath();
        cMap.ctx.arc(tx, ty, size * 0.008, 0, Math.PI * 2);
        cMap.ctx.fill();

        cBump.ctx.fillStyle = "rgba(18,18,18,0.95)";
        cBump.ctx.beginPath();
        cBump.ctx.arc(tx, ty, size * 0.009, 0, Math.PI * 2);
        cBump.ctx.fill();
      }
    }
  }

  return {
    map: configureTexture(cMap.canvas, true, anisotropy, 3, 2),
    bump: configureTexture(cBump.canvas, false, anisotropy, 3, 2),
    rough: configureTexture(cRough.canvas, false, anisotropy, 3, 2),
  };
}

/** Heavy interlocking recycled gym rubber floor tiles */
function buildRubberMaps(size: number, anisotropy: number) {
  const rand = mulberry32(202);
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);
  const cRough = makeCanvas(size);

  cMap.ctx.fillStyle = "#0f1012";
  cMap.ctx.fillRect(0, 0, size, size);
  cBump.ctx.fillStyle = "#7a7a7a";
  cBump.ctx.fillRect(0, 0, size, size);
  cRough.ctx.fillStyle = "#d8d8d8";
  cRough.ctx.fillRect(0, 0, size, size);

  // Ultra-fine vulcanized rubber micro-grain (subtle charcoal, rare tiny chalk scuff)
  const count = Math.floor(size * size * 0.06);
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 0.6 + rand() * 1.15;
    const roll = rand();
    if (roll < 0.82) {
      const v = 13 + Math.floor(rand() * 16);
      cMap.ctx.fillStyle = `rgb(${v},${v},${v + 1})`;
      cBump.ctx.fillStyle = `rgb(${105 + Math.floor(rand() * 55)},${105 + Math.floor(rand() * 55)},${105 + Math.floor(rand() * 55)})`;
    } else if (roll < 0.97) {
      const v = 26 + Math.floor(rand() * 18);
      cMap.ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      cBump.ctx.fillStyle = `rgb(${140 + Math.floor(rand() * 45)},${140 + Math.floor(rand() * 45)},${140 + Math.floor(rand() * 45)})`;
    } else {
      const v = 46 + Math.floor(rand() * 18);
      cMap.ctx.fillStyle = `rgb(${v},${v},${v - 2})`;
      cRough.ctx.fillStyle = "rgb(190,190,190)";
      cRough.ctx.fillRect(x, y, s, s);
    }
    cMap.ctx.fillRect(x, y, s, s);
    cBump.ctx.fillRect(x, y, s, s);
  }

  // Subtle tile seam borders (2x2 grid)
  const half = size / 2;
  const seam = Math.max(1.5, size / 256);
  for (const pos of [0, half]) {
    cMap.ctx.fillStyle = "#060607";
    cMap.ctx.fillRect(0, pos, size, seam);
    cMap.ctx.fillRect(pos, 0, seam, size);
    cBump.ctx.fillStyle = "#202020";
    cBump.ctx.fillRect(0, pos, size, seam);
    cBump.ctx.fillRect(pos, 0, seam, size);
    cRough.ctx.fillStyle = "#ececec";
    cRough.ctx.fillRect(0, pos, size, seam);
    cRough.ctx.fillRect(pos, 0, seam, size);
  }

  return {
    map: configureTexture(cMap.canvas, true, anisotropy, 6, 6),
    bump: configureTexture(cBump.canvas, false, anisotropy, 6, 6),
    rough: configureTexture(cRough.canvas, false, anisotropy, 6, 6),
  };
}

/** Dark smoked oak deadlift platform center plank */
function buildPlatformWoodMaps(size: number, anisotropy: number) {
  const rand = mulberry32(303);
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);

  cMap.ctx.fillStyle = "#221a14";
  cMap.ctx.fillRect(0, 0, size, size);
  cBump.ctx.fillStyle = "#808080";
  cBump.ctx.fillRect(0, 0, size, size);

  const strips = 6;
  const stripH = size / strips;
  for (let s = 0; s < strips; s++) {
    const y0 = s * stripH;
    const baseR = 30 + Math.floor(rand() * 14);
    const baseG = 23 + Math.floor(rand() * 10);
    const baseB = 18 + Math.floor(rand() * 8);
    cMap.ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    cMap.ctx.fillRect(0, y0, size, stripH);

    // Longitudinal grain lines
    for (let i = 0; i < 42; i++) {
      const gy = y0 + rand() * stripH;
      const dark = rand() > 0.45;
      cMap.ctx.strokeStyle = dark ? "rgba(10,7,5,0.28)" : "rgba(74,56,42,0.18)";
      cMap.ctx.lineWidth = 0.8 + rand() * 1.4;
      cMap.ctx.beginPath();
      cMap.ctx.moveTo(0, gy);
      cMap.ctx.bezierCurveTo(
        size * 0.33,
        gy + (rand() - 0.5) * 4,
        size * 0.66,
        gy + (rand() - 0.5) * 4,
        size,
        gy,
      );
      cMap.ctx.stroke();

      cBump.ctx.strokeStyle = dark ? "rgba(85,85,85,0.3)" : "rgba(165,165,165,0.22)";
      cBump.ctx.lineWidth = 1;
      cBump.ctx.stroke();
    }

    // Strip seam
    cMap.ctx.fillStyle = "rgba(8,6,4,0.8)";
    cMap.ctx.fillRect(0, y0, size, 2);
    cBump.ctx.fillStyle = "rgba(25,25,25,0.9)";
    cBump.ctx.fillRect(0, y0, size, 2);
  }

  return {
    map: configureTexture(cMap.canvas, true, anisotropy, 1, 1),
    bump: configureTexture(cBump.canvas, false, anisotropy, 1, 1),
  };
}

/** Razor-sharp 45° diamond Olympic bar knurling map */
function buildKnurlingMaps(size: number, anisotropy: number) {
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);
  const cRough = makeCanvas(size);

  const imgBump = cBump.ctx.createImageData(size, size);
  const imgMap = cMap.ctx.createImageData(size, size);
  const imgRough = cRough.ctx.createImageData(size, size);
  const rand = mulberry32(404);

  const freq = 36; // Crisp diamond count per tile
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * freq;
      const v = (y / size) * freq;
      // Rotate 45 deg for volcano diamond peaks
      const d1 = Math.abs((((u + v) % 1) + 1) % 1 - 0.5) * 2;
      const d2 = Math.abs((((u - v) % 1) + 1) % 1 - 0.5) * 2;
      const pyramid = Math.min(d1, d2); // 0 in valleys, 1 at diamond crest
      const crest = Math.pow(Math.max(0, pyramid), 0.72);
      // Slight flat-top volcano truncation like calibrated power bars
      const knurl = Math.min(1, crest * 1.15);
      const grain = (rand() - 0.5) * 0.08;
      // Chalk flecks trapped lightly inside the knurl grooves
      const chalkValley = knurl < 0.25 && rand() > 0.88 ? 0.28 : 0;

      const idx = (y * size + x) * 4;
      const b = Math.max(0, Math.min(255, Math.round((knurl + grain) * 255)));
      imgBump.data[idx] = b;
      imgBump.data[idx + 1] = b;
      imgBump.data[idx + 2] = b;
      imgBump.data[idx + 3] = 255;

      // Polished crests, darker oxidized grooves with faint chalk
      const baseAlbedo = 96 + knurl * 95 + chalkValley * 90 + grain * 20;
      imgMap.data[idx] = Math.min(255, Math.max(0, baseAlbedo));
      imgMap.data[idx + 1] = Math.min(255, Math.max(0, baseAlbedo + 2));
      imgMap.data[idx + 2] = Math.min(255, Math.max(0, baseAlbedo + 6));
      imgMap.data[idx + 3] = 255;

      // Glossy steel crests (rough ~0.26), rougher grooves (~0.68)
      const rVal = Math.round((0.68 - knurl * 0.42 + chalkValley * 0.2) * 255);
      imgRough.data[idx] = rVal;
      imgRough.data[idx + 1] = rVal;
      imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }

  cBump.ctx.putImageData(imgBump, 0, 0);
  cMap.ctx.putImageData(imgMap, 0, 0);
  cRough.ctx.putImageData(imgRough, 0, 0);

  return {
    map: configureTexture(cMap.canvas, true, anisotropy, 6, 1),
    bump: configureTexture(cBump.canvas, false, anisotropy, 6, 1),
    rough: configureTexture(cRough.canvas, false, anisotropy, 6, 1),
  };
}

/** Brushed and scratched forged gunmetal steel (sleeves, rack, accents) */
function buildBrushedSteelMaps(size: number, anisotropy: number) {
  const rand = mulberry32(505);
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);
  const cRough = makeCanvas(size);

  cMap.ctx.fillStyle = "#6e737b";
  cMap.ctx.fillRect(0, 0, size, size);
  cBump.ctx.fillStyle = "#808080";
  cBump.ctx.fillRect(0, 0, size, size);
  cRough.ctx.fillStyle = "#5c5c5c";
  cRough.ctx.fillRect(0, 0, size, size);

  // Anisotropic brushed streaks
  for (let i = 0; i < 900; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = size * (0.2 + rand() * 0.7);
    const bright = rand() > 0.5;
    cMap.ctx.strokeStyle = bright ? "rgba(182,188,198,0.14)" : "rgba(52,55,62,0.16)";
    cMap.ctx.lineWidth = 0.6 + rand() * 1.1;
    cMap.ctx.beginPath();
    cMap.ctx.moveTo(x, y);
    cMap.ctx.lineTo(x + len, y + (rand() - 0.5) * 1.5);
    cMap.ctx.stroke();

    cBump.ctx.strokeStyle = bright ? "rgba(165,165,165,0.22)" : "rgba(85,85,85,0.22)";
    cBump.ctx.stroke();

    cRough.ctx.strokeStyle = bright ? "rgba(65,65,65,0.22)" : "rgba(128,128,128,0.22)";
    cRough.ctx.stroke();
  }

  // Honest gym wear scratches
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = (rand() - 0.5) * Math.PI;
    const len = 10 + rand() * (size * 0.14);
    cMap.ctx.strokeStyle = "rgba(210,214,220,0.26)";
    cMap.ctx.lineWidth = 0.6 + rand() * 0.9;
    cMap.ctx.beginPath();
    cMap.ctx.moveTo(x, y);
    cMap.ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    cMap.ctx.stroke();

    cBump.ctx.strokeStyle = "rgba(42,42,42,0.45)";
    cBump.ctx.stroke();
  }

  return {
    map: configureTexture(cMap.canvas, true, anisotropy, 2, 2),
    bump: configureTexture(cBump.canvas, false, anisotropy, 2, 2),
    rough: configureTexture(cRough.canvas, false, anisotropy, 2, 2),
  };
}

/**
 * Cast-iron 45 cm competition plate face with raised embossed lettering:
 *   "ORUGALLU'S GYM" (top arc) and "20 KG" (bottom arc) + rim lip + bolt ribs.
 * Generates matching albedo, bump, roughness, AND heat-vein mask so the custom
 * forge shader glows brightest from the inside seams and embossed edges.
 */
function buildPlateFaceMaps(size: number, anisotropy: number) {
  const rand = mulberry32(606);
  const cMap = makeCanvas(size);
  const cBump = makeCanvas(size);
  const cRough = makeCanvas(size);
  const cHeat = makeCanvas(size);

  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.49;

  // Base cast iron matte face
  cMap.ctx.fillStyle = "#222428";
  cMap.ctx.fillRect(0, 0, size, size);
  cBump.ctx.fillStyle = "#626262";
  cBump.ctx.fillRect(0, 0, size, size);
  cRough.ctx.fillStyle = "#a8a8a8"; // Matte powder-coated cast iron ~0.66
  cRough.ctx.fillRect(0, 0, size, size);
  cHeat.ctx.fillStyle = "#080808";
  cHeat.ctx.fillRect(0, 0, size, size);

  // Subtle concentric lathe rings & cast iron dimples
  for (let i = 0; i < 48; i++) {
    const rr = (i / 48) * rOuter;
    cBump.ctx.strokeStyle = i % 2 === 0 ? "rgba(115,115,115,0.22)" : "rgba(80,80,80,0.22)";
    cBump.ctx.lineWidth = size * 0.004;
    cBump.ctx.beginPath();
    cBump.ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    cBump.ctx.stroke();
  }
  for (let i = 0; i < 2400; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * rOuter;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    const s = 0.8 + rand() * 2.2;
    cMap.ctx.fillStyle = rand() > 0.5 ? "rgba(54,58,64,0.28)" : "rgba(16,17,20,0.34)";
    cMap.ctx.fillRect(x, y, s, s);
    cBump.ctx.fillStyle = rand() > 0.5 ? "rgba(130,130,130,0.22)" : "rgba(65,65,65,0.28)";
    cBump.ctx.fillRect(x, y, s, s);
  }

  // Raised machined outer lip
  const drawRing = (
    ctx: CanvasRenderingContext2D,
    radius: number,
    width: number,
    stroke: string,
  ) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Outer raised bevel rim
  drawRing(cMap.ctx, size * 0.455, size * 0.045, "#32363c");
  drawRing(cBump.ctx, size * 0.455, size * 0.045, "#e6e6e6");
  drawRing(cRough.ctx, size * 0.455, size * 0.045, "#5a5a5a");
  drawRing(cHeat.ctx, size * 0.422, size * 0.018, "#ff9040");

  // Recessed groove inside rim
  drawRing(cMap.ctx, size * 0.415, size * 0.016, "#141518");
  drawRing(cBump.ctx, size * 0.415, size * 0.016, "#1e1e1e");

  // Inner machined flange ring around sleeve bore
  drawRing(cMap.ctx, size * 0.165, size * 0.036, "#4f545d");
  drawRing(cBump.ctx, size * 0.165, size * 0.036, "#f2f2f2");
  drawRing(cRough.ctx, size * 0.165, size * 0.036, "#3a3a3a");
  drawRing(cHeat.ctx, size * 0.185, size * 0.025, "#ffffff");

  // Dark center bore hole visual recess
  cMap.ctx.fillStyle = "#0e0f12";
  cMap.ctx.beginPath();
  cMap.ctx.arc(cx, cy, size * 0.125, 0, Math.PI * 2);
  cMap.ctx.fill();

  // Four calibrated recessed grip spokes/bolts around inner ring
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2 + Math.PI / 4;
    const rx = cx + Math.cos(ang) * (size * 0.25);
    const ry = cy + Math.sin(ang) * (size * 0.25);
    cMap.ctx.fillStyle = "#18191d";
    cMap.ctx.beginPath();
    cMap.ctx.arc(rx, ry, size * 0.018, 0, Math.PI * 2);
    cMap.ctx.fill();
    cBump.ctx.fillStyle = "#1e1e1e";
    cBump.ctx.beginPath();
    cBump.ctx.arc(rx, ry, size * 0.018, 0, Math.PI * 2);
    cBump.ctx.fill();
    cHeat.ctx.fillStyle = "#c0c0c0";
    cHeat.ctx.beginPath();
    cHeat.ctx.arc(rx, ry, size * 0.022, 0, Math.PI * 2);
    cHeat.ctx.fill();
  }

  // Proportional curved embossed text helper (eliminates gaps on apostrophe/space)
  const drawArcText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    radius: number,
    centerAngle: number,
    trackingPx: number,
    fill: string,
    fontSpec: string,
    stroke?: string,
    strokeWidth = 0,
  ) => {
    ctx.save();
    ctx.font = fontSpec;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const widths = Array.from(text).map((ch) =>
      ch === " " ? ctx.measureText(" ").width * 1.15 : ctx.measureText(ch).width + trackingPx,
    );
    const totalArcLen = widths.reduce((sum, w) => sum + w, 0) - trackingPx;
    let cursor = -totalArcLen / 2;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const w = widths[i];
      const ang = centerAngle + (cursor + w / 2) / radius;
      cursor += w;
      if (ch === " ") continue;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
      ctx.rotate(ang + Math.PI / 2);
      if (stroke && strokeWidth > 0) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(ch, 0, 0);
      }
      ctx.fillStyle = fill;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  // Upright proportional bottom arc helper ("20 KG" reads naturally left-to-right)
  const drawBottomArcText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    radius: number,
    trackingPx: number,
    fill: string,
    fontSpec: string,
    stroke?: string,
    strokeWidth = 0,
  ) => {
    ctx.save();
    ctx.font = fontSpec;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const widths = Array.from(text).map((ch) =>
      ch === " " ? ctx.measureText(" ").width * 1.3 : ctx.measureText(ch).width + trackingPx,
    );
    const totalArcLen = widths.reduce((sum, w) => sum + w, 0) - trackingPx;
    let cursor = -totalArcLen / 2;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const w = widths[i];
      const ang = Math.PI / 2 - (cursor + w / 2) / radius;
      cursor += w;
      if (ch === " ") continue;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
      ctx.rotate(ang - Math.PI / 2);
      if (stroke && strokeWidth > 0) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(ch, 0, 0);
      }
      ctx.fillStyle = fill;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  const titleFont = `700 ${Math.round(size * 0.082)}px "GGX89", "Geist", "Helvetica Neue", Arial, sans-serif`;
  const kgFont = `700 ${Math.round(size * 0.132)}px "GGX89", "Geist", "Helvetica Neue", Arial, sans-serif`;
  const rText = size * 0.31;
  const titleTrack = size * 0.012;
  const kgTrack = size * 0.016;

  // Embossed machined steel "ORUGALLU'S GYM" — catches warm specular bevels like real cast iron
  drawArcText(cBump.ctx, "ORUGALLU'S GYM", rText, -Math.PI / 2, titleTrack, "#ffffff", titleFont, "#c0c0c0", size * 0.008);
  drawArcText(cMap.ctx, "ORUGALLU'S GYM", rText, -Math.PI / 2, titleTrack, "#7d838d", titleFont, "#141518", size * 0.007);
  drawArcText(cRough.ctx, "ORUGALLU'S GYM", rText, -Math.PI / 2, titleTrack, "#343434", titleFont);
  drawArcText(cHeat.ctx, "ORUGALLU'S GYM", rText, -Math.PI / 2, titleTrack, "#ffffff", titleFont, "#d8d8d8", size * 0.013);

  // Embossed machined steel "20 KG" on the bottom arc
  drawBottomArcText(cBump.ctx, "20 KG", rText, kgTrack, "#ffffff", kgFont, "#c8c8c8", size * 0.01);
  drawBottomArcText(cMap.ctx, "20 KG", rText, kgTrack, "#8e949f", kgFont, "#141518", size * 0.008);
  drawBottomArcText(cRough.ctx, "20 KG", rText, kgTrack, "#2e2e2e", kgFont);
  drawBottomArcText(cHeat.ctx, "20 KG", rText, kgTrack, "#ffffff", kgFont, "#d8d8d8", size * 0.016);

  // Subtle horizontal steel calibration ticks at 9 and 3 o'clock (clear of lettering)
  for (const dir of [-1, 1]) {
    const tx = cx + dir * (size * 0.312);
    cMap.ctx.fillStyle = "#525760";
    cMap.ctx.fillRect(tx - size * 0.022, cy - size * 0.007, size * 0.044, size * 0.014);
    cBump.ctx.fillStyle = "#efefef";
    cBump.ctx.fillRect(tx - size * 0.022, cy - size * 0.007, size * 0.044, size * 0.014);
    cHeat.ctx.fillStyle = "#e0e0e0";
    cHeat.ctx.fillRect(tx - size * 0.024, cy - size * 0.008, size * 0.048, size * 0.016);
  }

  // Slight organic edge wear on the outer lip
  for (let i = 0; i < 42; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = size * (0.43 + rand() * 0.05);
    cMap.ctx.fillStyle = "rgba(180,185,194,0.22)";
    cMap.ctx.fillRect(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 3, 2);
  }

  const plateFaceMap = configureTexture(cMap.canvas, true, anisotropy);
  const plateFaceBump = configureTexture(cBump.canvas, false, anisotropy);
  const plateFaceRough = configureTexture(cRough.canvas, false, anisotropy);
  const plateHeatMask = configureTexture(cHeat.canvas, false, anisotropy);
  plateFaceMap.wrapS = plateFaceMap.wrapT = THREE.ClampToEdgeWrapping;
  plateFaceBump.wrapS = plateFaceBump.wrapT = THREE.ClampToEdgeWrapping;
  plateFaceRough.wrapS = plateFaceRough.wrapT = THREE.ClampToEdgeWrapping;
  plateHeatMask.wrapS = plateHeatMask.wrapT = THREE.ClampToEdgeWrapping;

  return { map: plateFaceMap, bump: plateFaceBump, rough: plateFaceRough, heat: plateHeatMask };
}

/** Soft radial ground contact shadow texture */
function buildContactShadow(size = 256): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, "rgba(0,0,0,0.92)");
  g.addColorStop(0.55, "rgba(0,0,0,0.45)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft circular dust / chalk mote texture */
function buildDustSprite(size = 64): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, "rgba(242,240,235,0.95)");
  g.addColorStop(0.35, "rgba(242,226,204,0.45)");
  g.addColorStop(1, "rgba(242,226,204,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function generateProceduralTextures(
  anisotropy: number,
  isMobile: boolean,
): ProceduralTextureSet {
  const baseSize = isMobile ? 512 : 1024;
  const smallSize = isMobile ? 256 : 512;

  const concrete = buildConcreteMaps(smallSize, anisotropy);
  const rubber = buildRubberMaps(smallSize, anisotropy);
  const wood = buildPlatformWoodMaps(smallSize, anisotropy);
  const knurl = buildKnurlingMaps(smallSize, anisotropy);
  const steel = buildBrushedSteelMaps(smallSize, anisotropy);
  const plate = buildPlateFaceMaps(baseSize, anisotropy);
  const contactShadow = buildContactShadow(256);
  const dustSprite = buildDustSprite(64);

  const all: THREE.Texture[] = [
    concrete.map,
    concrete.bump,
    concrete.rough,
    rubber.map,
    rubber.bump,
    rubber.rough,
    wood.map,
    wood.bump,
    knurl.map,
    knurl.bump,
    knurl.rough,
    steel.map,
    steel.bump,
    steel.rough,
    plate.map,
    plate.bump,
    plate.rough,
    plate.heat,
    contactShadow,
    dustSprite,
  ];

  return {
    concreteMap: concrete.map,
    concreteBump: concrete.bump,
    concreteRough: concrete.rough,
    rubberMap: rubber.map,
    rubberBump: rubber.bump,
    rubberRough: rubber.rough,
    woodMap: wood.map,
    woodBump: wood.bump,
    knurlMap: knurl.map,
    knurlBump: knurl.bump,
    knurlRough: knurl.rough,
    brushedSteelMap: steel.map,
    brushedSteelBump: steel.bump,
    brushedSteelRough: steel.rough,
    plateFaceMap: plate.map,
    plateFaceBump: plate.bump,
    plateFaceRough: plate.rough,
    plateHeatMask: plate.heat,
    contactShadow,
    dustSprite,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
