import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import {
  evaluateCameraPose,
  getBarLiftPhysics,
  getHeatIntensity,
  getPlateSlideFactors,
  type CameraPose,
} from "../lib/liftLogic";
import { generateProceduralTextures, type ProceduralTextureSet } from "./textures";
import { buildGymSceneGeometries, type SceneGeometries } from "./geometry";
import { createDustPoints, createLightShaftMaterial } from "./shaders";

export interface ExperienceCallbacks {
  onLoadProgress: (percent: number) => void;
  onReady: () => void;
  onFpsSample?: (fps: number) => void;
}

/** Detect software WebGL (SwiftShader / llvmpipe / WARP) from renderer string only */
function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GymExperience {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private textures!: ProceduralTextureSet;
  private geo!: SceneGeometries;
  private shaftMat!: THREE.ShaderMaterial;
  private shaftMesh!: THREE.Mesh;
  private shaftGeo!: THREE.CylinderGeometry;
  private dust!: ReturnType<typeof createDustPoints>;

  private keySpot!: THREE.SpotLight;
  private rimDir!: THREE.DirectionalLight;
  private fillHemi!: THREE.HemisphereLight;
  private forgePoint!: THREE.PointLight;
  private steelMacroLight!: THREE.PointLight;

  private readonly sharedForgeUniforms = {
    uHeat: { value: 0 },
    uTime: { value: 0 },
    uFlexAmount: { value: 0 },
  };

  private readonly isSoftwareGl: boolean;
  private isMobileViewport = false;
  private reducedMotion = false;
  private paused = false;
  private disposed = false;

  private targetProgress = 0;
  private currentProgress = 0;
  private mouseNdcX = 0;
  private mouseNdcY = 0;
  private smoothMouseX = 0;
  private smoothMouseY = 0;

  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private lastDatasetProgress = "";
  private lastDatasetHeat = "";
  private lastDatasetElev = "";

  // Pre-allocated scratch math helpers (zero GC inside render loop)
  private readonly _pose: CameraPose = {
    pos: { x: 0, y: 1.4, z: 5.5 },
    target: { x: 0, y: 0.5, z: 0 },
    fov: 40,
  };
  private readonly _lookTarget = new THREE.Vector3();

  private callbacks: ExperienceCallbacks;

  constructor(container: HTMLElement, callbacks: ExperienceCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileViewport = window.innerWidth <= 640;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070708);
    this.scene.fog = new THREE.FogExp2(0x070708, 0.072);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.05, 36);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobileViewport ? 1.25 : 1.5),
    );
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.container.appendChild(this.renderer.domElement);

    // Handle WebGL context recovery gracefully
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.handleContextRestored);

    this.bindEvents();
    void this.initAsync();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.paused = true;
  };

  private handleContextRestored = (): void => {
    this.paused = false;
    this.scheduleNextFrame();
  };

  private async nextTick(): Promise<void> {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 16));
  }

  private async initAsync(): Promise<void> {
    this.callbacks.onLoadProgress(12);
    await this.nextTick();
    if (this.disposed) return;

    // 1. Studio PMREM environment map (RoomEnvironment — zero network dependency)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.045).texture;
    pmrem.dispose();
    this.callbacks.onLoadProgress(28);
    await this.nextTick();
    if (this.disposed) return;

    // 2. Procedural PBR textures (concrete, rubber, wood, knurling, brushed steel, embossed 20 KG plates)
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
      ]);
    }
    if (this.disposed) return;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = generateProceduralTextures(
      this.isSoftwareGl ? Math.min(2, maxAniso) : Math.min(8, maxAniso),
      this.isMobileViewport,
    );
    this.callbacks.onLoadProgress(56);
    await this.nextTick();
    if (this.disposed) return;

    // 3. Build composite real-proportion 3D gym geometry
    this.geo = buildGymSceneGeometries(this.textures, this.sharedForgeUniforms);
    this.scene.add(this.geo.room);
    this.scene.add(this.geo.rack);
    this.scene.add(this.geo.barbell.group);
    this.scene.add(this.geo.barbell.contactShadow);
    this.callbacks.onLoadProgress(74);
    await this.nextTick();
    if (this.disposed) return;

    // 4. Cinematic 5 AM Lighting Rig (1 shadow key light + soft cool fill + warm edge rim + forge point light)
    this.setupLights();

    // 5. Volumetric light shaft cone + drifting dust motes
    this.shaftGeo = new THREE.CylinderGeometry(0.42, 2.35, 4.15, 32, 1, true);
    this.shaftMat = createLightShaftMaterial("#FFE2BE");
    this.shaftMesh = new THREE.Mesh(this.shaftGeo, this.shaftMat);
    this.shaftMesh.position.set(0.35, 1.92, -0.08);
    this.shaftMesh.rotation.z = -0.08;
    this.scene.add(this.shaftMesh);

    const dustCount = this.isMobileViewport ? 95 : 190;
    this.dust = createDustPoints(dustCount, this.textures.dustSprite);
    this.scene.add(this.dust.points);

    // 6. Lightweight post-processing on hardware GPUs (subtle bloom only for lamp + molten steel)
    if (!this.isSoftwareGl) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(w / 3), Math.floor(h / 3)),
        0.22, // restrained cinematic bloom
        0.46,
        0.88,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.callbacks.onLoadProgress(92);
    // Snap initial pose at t=0 before pre-warming
    this.applySceneState(0, 0);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Render first visible frame cleanly before unlocking loader
    this.renderOnce();
    this.callbacks.onLoadProgress(100);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
    if (this.disposed) return;
    this.callbacks.onReady();

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private setupLights(): void {
    // Deep restrained ambient fill so obsidian shadows stay rich yet readable
    this.fillHemi = new THREE.HemisphereLight(0x7084a0, 0x16120e, 0.34);
    this.scene.add(this.fillHemi);

    // Strong 5 AM warm key shaft coming down from the pendant fixture
    this.keySpot = new THREE.SpotLight(0xffe0b2, 54, 15, Math.PI * 0.24, 0.58, 1.45);
    this.keySpot.position.set(0.35, 3.78, -0.15);
    this.keySpot.target.position.set(0.18, 0.25, 0.05);
    this.keySpot.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.keySpot.shadow.mapSize.set(1024, 1024);
      this.keySpot.shadow.bias = -0.0004;
      this.keySpot.shadow.normalBias = 0.02;
      this.keySpot.shadow.camera.near = 0.6;
      this.keySpot.shadow.camera.far = 11;
    }
    this.scene.add(this.keySpot);
    this.scene.add(this.keySpot.target);

    // Crisp cool steel edge/rim backlight sculpting bar knurling & rack bevels
    this.rimDir = new THREE.DirectionalLight(0xa4c0e2, 2.15);
    this.rimDir.position.set(-2.4, 2.6, -2.8);
    this.scene.add(this.rimDir);

    // Grazing warm macro accent for Stop 2 embossed "ORUGALLU'S GYM / 20 KG" plate face
    this.steelMacroLight = new THREE.PointLight(0xffebd0, 3.8, 3.8, 1.7);
    this.steelMacroLight.position.set(1.62, 0.68, 0.72);
    this.scene.add(this.steelMacroLight);

    // Dynamic volt-lime forge bounce light across rubber platform & rack uprights
    this.forgePoint = new THREE.PointLight(0xccf019, 0, 8.5, 1.5);
    this.forgePoint.position.set(0, 0.42, 0.38);
    this.scene.add(this.forgePoint);
  }

  public setProgress(progress: number): void {
    this.targetProgress = Math.max(0, Math.min(1, progress));
    if (this.reducedMotion) {
      this.currentProgress = this.targetProgress;
    }
  }

  /** Allows tests or verification to jump immediately to an exact stop */
  public snapToProgress(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    this.targetProgress = clamped;
    this.currentProgress = clamped;
    if (this.geo) {
      this.applySceneState(clamped, 0);
      this.renderOnce();
    }
  }

  private bindEvents(): void {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibility);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.isMobileViewport = w <= 640;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobileViewport ? 1.25 : 1.5);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w / 3), Math.floor(h / 3));
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.reducedMotion) return;
    this.mouseNdcX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    this.mouseNdcY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  };

  private handleVisibility = (): void => {
    this.paused = document.hidden;
    if (!this.paused && !this.disposed) {
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== "function") {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.paused) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.paused) return;
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(() => this.tick(), 16);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private applySceneState(p: number, dt: number): void {
    // 1. Evaluate smooth camera pose (separate framing for desktop vs 390px phone)
    evaluateCameraPose(p, this.isMobileViewport, this._pose);
    const parallaxFactor = this.reducedMotion ? 0 : 1;

    this.camera.position.set(
      this._pose.pos.x + this.smoothMouseX * 0.08 * parallaxFactor,
      this._pose.pos.y - this.smoothMouseY * 0.045 * parallaxFactor,
      this._pose.pos.z,
    );
    this._lookTarget.set(
      this._pose.target.x + this.smoothMouseX * 0.03 * parallaxFactor,
      this._pose.target.y,
      this._pose.target.z,
    );
    this.camera.lookAt(this._lookTarget);
    if (Math.abs(this.camera.fov - this._pose.fov) > 0.01) {
      this.camera.fov = this._pose.fov;
      this.camera.updateProjectionMatrix();
    }

    // 2. Key light reacts subtly to mouse movement
    this.keySpot.target.position.set(
      0.18 + this.smoothMouseX * 0.36 * parallaxFactor,
      0.25,
      0.05 + this.smoothMouseY * 0.22 * parallaxFactor,
    );
    this.shaftMesh.rotation.z = -0.08 - this.smoothMouseX * 0.025 * parallaxFactor;

    // 3. Forge heat custom GLSL uniforms
    const heat = getHeatIntensity(p);
    this.sharedForgeUniforms.uHeat.value = heat;
    this.sharedForgeUniforms.uTime.value = this.elapsed;

    // Dynamic volt-lime bounce light across rubber platform & rack uprights
    this.forgePoint.intensity = heat * 13.5;
    this.forgePoint.position.set(0.0, 0.38 + (p > 0.8 ? 0.3 : 0), 0.42);
    if (this.bloomPass) {
      this.bloomPass.strength = 0.18 + heat * 0.24;
    }

    // 4. Barbell elevation, rack depth seating (J-cups), elastic sleeve bend, and plate seating
    const lift = getBarLiftPhysics(p);
    const slides = getPlateSlideFactors(p);
    this.sharedForgeUniforms.uFlexAmount.value = lift.flexMeters;
    this.geo.barbell.updatePhysics(
      lift.elevationY,
      lift.positionZ,
      lift.flexMeters,
      lift.contactShadowOpacity,
      lift.contactShadowScale,
      slides,
    );

    // 5. Light shaft and dust drift
    this.shaftMat.uniforms.uTime.value = this.elapsed;
    this.shaftMat.uniforms.uHeatTint.value = heat;
    this.shaftMat.uniforms.uOpacity.value = 0.1 + (1 - heat * 0.25) * 0.02;
    this.dust.update(this.elapsed, heat);

    // Expose live metrics only when changed to avoid per-frame DOM attribute thrashing
    if (dt >= 0) {
      const pStr = p.toFixed(2);
      if (pStr !== this.lastDatasetProgress) {
        this.lastDatasetProgress = pStr;
        document.body.dataset.scrollProgress = pStr;
      }
      const hStr = heat.toFixed(2);
      if (hStr !== this.lastDatasetHeat) {
        this.lastDatasetHeat = hStr;
        document.body.dataset.forgeHeat = hStr;
      }
      const eStr = lift.elevationY.toFixed(2);
      if (eStr !== this.lastDatasetElev) {
        this.lastDatasetElev = eStr;
        document.body.dataset.barElevation = eStr;
      }
    }
  }

  private renderOnce(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private tick(): void {
    if (this.disposed || this.paused) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.reducedMotion) {
      this.elapsed += dt;
    }

    // Snappier exponential damping toward Lenis scroll progress & mouse
    const alpha = this.reducedMotion ? 1 : 1 - Math.exp(-10.5 * dt);
    this.currentProgress += (this.targetProgress - this.currentProgress) * alpha;
    const mAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-5.0 * dt);
    this.smoothMouseX += (this.mouseNdcX - this.smoothMouseX) * mAlpha;
    this.smoothMouseY += (this.mouseNdcY - this.smoothMouseY) * mAlpha;

    this.applySceneState(this.currentProgress, dt);
    this.renderOnce();

    // Measure FPS once per second
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 1.0) {
      const fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.callbacks.onFpsSample?.(fps);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.removeEventListener("visibilitychange", this.handleVisibility);

    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.handleContextRestored);

    this.dust?.dispose();
    this.shaftGeo?.dispose();
    this.shaftMat?.dispose();
    this.geo?.dispose();
    this.textures?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
