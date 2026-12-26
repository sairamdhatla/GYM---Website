import * as THREE from "three";

export interface ForgeUniforms {
  uHeat: { value: number };
  uTime: { value: number };
  uHasHeatMask: { value: number };
  uHeatMask: { value: THREE.Texture | null };
  uFlexAmount: { value: number };
  uIsBarFlex: { value: number };
}

/**
 * Extends a MeshStandardMaterial via onBeforeCompile with a physically inspired
 * blackbody forge-heat shader. Keeps full PBR reflections, shadows, and bump maps
 * while glowing internally from seams, embossed lettering, and curved steel bevels.
 */
export function applyForgeHeatShader(
  material: THREE.MeshStandardMaterial,
  sharedUniforms: {
    uHeat: { value: number };
    uTime: { value: number };
    uFlexAmount?: { value: number };
  },
  options: {
    heatMask?: THREE.Texture | null;
    isBarFlex?: boolean;
    heatGain?: number;
  } = {},
): ForgeUniforms {
  const localUniforms: ForgeUniforms = {
    uHeat: sharedUniforms.uHeat,
    uTime: sharedUniforms.uTime,
    uHasHeatMask: { value: options.heatMask ? 1.0 : 0.0 },
    uHeatMask: { value: options.heatMask ?? null },
    uFlexAmount: sharedUniforms.uFlexAmount ?? { value: 0.0 },
    uIsBarFlex: { value: options.isBarFlex ? 1.0 : 0.0 },
  };
  const heatGain = options.heatGain ?? 1.0;

  material.customProgramCacheKey = () =>
    `orugallu-forge-${options.heatMask ? "masked" : "solid"}-${options.isBarFlex ? "flex" : "rigid"}-${heatGain.toFixed(2)}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHeat = localUniforms.uHeat;
    shader.uniforms.uTime = localUniforms.uTime;
    shader.uniforms.uHasHeatMask = localUniforms.uHasHeatMask;
    shader.uniforms.uHeatMask = localUniforms.uHeatMask;
    shader.uniforms.uFlexAmount = localUniforms.uFlexAmount;
    shader.uniforms.uIsBarFlex = localUniforms.uIsBarFlex;
    shader.uniforms.uHeatGain = { value: heatGain };

    shader.vertexShader =
      `
      uniform float uFlexAmount;
      uniform float uIsBarFlex;
      varying vec3 vForgeWorldPos;
      varying vec2 vForgeUv;
      varying vec3 vForgeObjPos;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      if (uIsBarFlex > 0.5) {
        // Elastic Olympic bar bend: bar lies along X-axis in local space (-1.1m .. +1.1m).
        // Parabolic deflection anchored at center grip (x=0) sloping smoothly down toward sleeves.
        float absX = abs(transformed.x);
        float normX = clamp(absX / 1.08, 0.0, 1.0);
        transformed.y -= (normX * normX) * uFlexAmount;
      }
      vForgeObjPos = transformed;
      vForgeUv = uv;
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      `
      #include <worldpos_vertex>
      vForgeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uHeat;
      uniform float uTime;
      uniform float uHasHeatMask;
      uniform sampler2D uHeatMask;
      uniform float uHeatGain;
      varying vec3 vForgeWorldPos;
      varying vec2 vForgeUv;
      varying vec3 vForgeObjPos;

      float forgeHash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float forgeNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(forgeHash(i + vec3(0,0,0)), forgeHash(i + vec3(1,0,0)), f.x),
            mix(forgeHash(i + vec3(0,1,0)), forgeHash(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(forgeHash(i + vec3(0,0,1)), forgeHash(i + vec3(1,0,1)), f.x),
            mix(forgeHash(i + vec3(0,1,1)), forgeHash(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float forgeFbm(vec3 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * forgeNoise(p);
          p *= 2.03;
          a *= 0.45;
        }
        return v;
      }

      vec3 blackbodyRamp(float t) {
        // Tempered dark iron -> deep moss-forge -> electric volt-lime #CCF019 -> incandescent core
        vec3 c0 = vec3(0.0, 0.0, 0.0);
        vec3 c1 = vec3(0.15, 0.21, 0.015);
        vec3 c2 = vec3(0.49, 0.65, 0.045);
        vec3 c3 = vec3(0.80, 0.94, 0.098);
        vec3 c4 = vec3(0.95, 1.0, 0.67);
        vec3 col = mix(c0, c1, smoothstep(0.02, 0.28, t));
        col = mix(col, c2, smoothstep(0.24, 0.58, t));
        col = mix(col, c3, smoothstep(0.55, 0.84, t));
        col = mix(col, c4, smoothstep(0.82, 1.0, t));
        return col;
      }
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `
      #include <emissivemap_fragment>
      if (uHeat > 0.005) {
        vec3 nPos = vForgeWorldPos * 6.5 + vec3(0.0, -uTime * 0.22, uTime * 0.09);
        float f = forgeFbm(nPos);
        // Tight ridged energy cracks glowing sharply from deep inside dark forged iron
        float veinRaw = 1.0 - abs(f * 2.0 - 1.0);
        float vein = pow(clamp(veinRaw, 0.0, 1.0), 5.2);
        // Lightweight single-sample internal warmth pulse (halves fragment noise cost)
        float corePulse = smoothstep(0.56, 0.92, forgeNoise(vForgeWorldPos * 3.1 - vec3(0.0, uTime * 0.14, 0.0)));

        // View-dependent edge radiance so rounded plate bevels & rims burn crisp
        vec3 viewDirF = normalize(vViewPosition);
        float ndotv = clamp(abs(dot(normalize(normal), viewDirF)), 0.0, 1.0);
        float rimGlow = pow(1.0 - ndotv, 3.4) * 0.78;

        float shimmer = 0.88 + 0.12 * sin(uTime * 3.4 + f * 6.283);

        float maskSample = 0.25;
        if (uHasHeatMask > 0.5) {
          float texM = texture2D(uHeatMask, vForgeUv).r;
          maskSample = mix(0.08, 1.65, texM);
        }

        // Preserve heavy cool dark iron between veins for dramatic industrial contrast
        float localTemp = clamp(
          uHeat * uHeatGain * (vein * 1.45 + corePulse * 0.22 + rimGlow * 0.65) * maskSample * shimmer,
          0.0,
          1.0
        );
        float baseHeat = uHeat * maskSample * 0.05;
        vec3 glowCol = blackbodyRamp(clamp(localTemp + baseHeat, 0.0, 1.0)) * (uHeat * 1.85 * uHeatGain);
        totalEmissiveRadiance += glowCol;
      }
      `,
    );
  };

  material.userData.forgeUniforms = localUniforms;
  return localUniforms;
}

/** Soft volumetric 5 AM high-bay light cone shader */
export function createLightShaftMaterial(colorHex = "#FFE3BE"): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: 0.11 },
      uHeatTint: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uHeatTint;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 vDir = normalize(vViewPos);
        // Smooth grazing edge fade so cone never looks like hard plastic geometry
        float edge = pow(clamp(abs(dot(vNormalView, vDir)), 0.0, 1.0), 1.85);
        // Bright near high-bay lamp (vUv.y = 1), softly fading into floor dust (vUv.y = 0)
        float vertical = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float topBoost = mix(0.45, 1.15, vUv.y);
        // Gentle floating dust-haze streaks
        float haze = 0.78 + 0.22 * noise2(vec2(vUv.x * 5.0 + uTime * 0.04, vUv.y * 2.5 - uTime * 0.08));
        vec3 warmForge = vec3(0.80, 0.94, 0.10);
        vec3 finalCol = mix(uColor, warmForge, uHeatTint * 0.30);
        float alpha = edge * vertical * topBoost * haze * uOpacity;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/** Floating chalk / dust motes drifting lazily through the 5 AM shaft */
export function createDustPoints(
  count: number,
  dustSprite: THREE.Texture,
): { points: THREE.Points; update: (time: number, heat: number) => void; dispose: () => void } {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  let s = 707;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    // Cluster primarily around the light shaft & barbell zone
    positions[i * 3 + 0] = (rand() - 0.5) * 6.8;
    positions[i * 3 + 1] = 0.12 + rand() * 3.85;
    positions[i * 3 + 2] = -2.2 + rand() * 6.8;

    seeds[i * 3 + 0] = rand() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.25 + rand() * 0.55;
    seeds[i * 3 + 2] = rand() * 0.8 + 0.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: dustSprite },
      uTime: { value: 0 },
      uHeat: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * aSeed.y;
        p.x += sin(t * 0.42 + aSeed.x) * 0.18;
        p.y += mod(uTime * 0.045 * aSeed.z + aSeed.x, 3.8) - 1.9;
        p.y = mod(p.y + 3.8, 3.8) + 0.15;
        p.z += cos(t * 0.35 + aSeed.x * 1.4) * 0.14;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        // Emphasize motes caught inside the central beam
        float beamDist = length(p.xz - vec2(0.15, 0.2));
        float inBeam = smoothstep(3.4, 0.4, beamDist);
        vAlpha = (0.16 + 0.46 * inBeam) * (0.65 + 0.35 * sin(uTime * 1.2 + aSeed.x * 4.0));
        gl_PointSize = (12.0 + 18.0 * aSeed.z) * uPixelRatio / max(1.0, -mvPos.z);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHeat;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 colCool = vec3(0.95, 0.89, 0.78);
        vec3 colHot = vec3(0.80, 0.94, 0.12);
        vec3 col = mix(colCool, colHot, uHeat * 0.58);
        gl_FragColor = vec4(col, tex.a * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    points,
    update: (time: number, heat: number) => {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uHeat.value = heat;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
