import * as THREE from 'three';
import {
  CatAnimState,
  CatPalette,
  CatSettings,
  DEFAULT_SETTINGS
} from '../types';
import { getPaletteForSettings } from './breeds';
import { generateCoatTextures } from './coatTextures';
import { CatSoundEngine } from './sound';

interface Particle {
  mesh: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  kind: 'dust' | 'sparkle' | 'zzz' | 'heart' | 'ring';
  baseScale: number;
}

interface ShakeSample {
  t: number;
  dir: number;
}

export interface CatEngineOptions {
  canvas: HTMLCanvasElement;
  previewMode?: boolean; // Centered studio showcase mode (used inside Settings window)
  initialSettings?: CatSettings;
}

export class CatEngine3D {
  private canvas: HTMLCanvasElement;
  private previewMode: boolean;
  private settings: CatSettings;
  private sound = new CatSoundEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;

  private width = window.innerWidth;
  private height = window.innerHeight;

  // Root & hierarchy
  private catRoot = new THREE.Group();
  private catTilt = new THREE.Group();
  private catYaw = new THREE.Group();
  private catBounce = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private collarGroup = new THREE.Group();
  private dizzyGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  // Animated body parts
  private earLeft = new THREE.Group();
  private earRight = new THREE.Group();
  private eyeLeftPupil = new THREE.Group();
  private eyeRightPupil = new THREE.Group();
  private eyeLeftOpen = new THREE.Group();
  private eyeRightOpen = new THREE.Group();
  private eyeLeftClosed = new THREE.Group();
  private eyeRightClosed = new THREE.Group();
  private eyeLeftDizzy = new THREE.Group();
  private eyeRightDizzy = new THREE.Group();
  private pawFL = new THREE.Group();
  private pawFR = new THREE.Group();
  private pawBL = new THREE.Group();
  private pawBR = new THREE.Group();
  private tailJoints: THREE.Group[] = [];
  private groundShadow!: THREE.Mesh;

  // Dynamic materials (swapped seamlessly on breed/color change)
  private bodyMat!: THREE.MeshStandardMaterial;
  private secondaryMat!: THREE.MeshStandardMaterial;
  private accentMat!: THREE.MeshStandardMaterial;
  private innerEarMat!: THREE.MeshStandardMaterial;
  private noseMat!: THREE.MeshStandardMaterial;
  private eyeLeftMat!: THREE.MeshStandardMaterial;
  private eyeRightMat!: THREE.MeshStandardMaterial;
  private collarMat!: THREE.MeshStandardMaterial;
  private bellMat!: THREE.MeshStandardMaterial;
  private extraMat!: THREE.MeshStandardMaterial;
  private pawMat!: THREE.MeshStandardMaterial;
  private tailTipMat!: THREE.MeshStandardMaterial;
  private chinMat!: THREE.MeshStandardMaterial;
  private headFurMat!: THREE.MeshStandardMaterial;
  private torsoFurMat!: THREE.MeshStandardMaterial;
  private cheekMat!: THREE.MeshStandardMaterial;
  private headCoatTex: THREE.CanvasTexture | null = null;
  private torsoCoatTex: THREE.CanvasTexture | null = null;

  private pawTipMeshes: THREE.Mesh[] = [];

  // Sprites & particles
  private particles: Particle[] = [];
  private zzzTexture: THREE.CanvasTexture;
  private heartTexture: THREE.CanvasTexture;
  private shadowTexture: THREE.CanvasTexture;

  // Kinematics & State Machine
  private targetX = 0;
  private targetY = 0;
  private catX = 0;
  private catY = 0;
  private velX = 0;
  private velY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerScreenX = 0;
  private pointerScreenY = 0;
  private currentYaw = 0.25;
  private animState: CatAnimState = 'idle';

  // Timers & Counters
  private elapsed = 0;
  private idleTimer = 0;
  private blinkTimer = 2.4;
  private blinkPhase = 0;
  private earTwitchTimer = 3.2;
  private earTwitchSide = 1;
  private earTwitchPhase = 0;
  private clickTimer = 0;
  private clickPawToggle = 1;
  private pounceTimer = 0;
  private skidTimer = 0;
  private skidDirX = 0;
  private skidDirY = 0;
  private scrollTimer = 0;
  private dizzyTimer = 0;
  private sleepBlend = 0; // 0 = awake, 1 = curled up asleep
  private zzzSpawnTimer = 0;
  private isMouseDown = false;
  private walkCycle = 0;
  private lastClickTime = 0;
  private shakeHistory: ShakeSample[] = [];
  private lastShakeDir = 0;

  // Loop management
  private rafId = 0;
  private lastFrameMs = 0;
  private running = false;
  private disposed = false;

  constructor(options: CatEngineOptions) {
    this.canvas = options.canvas;
    this.previewMode = Boolean(options.previewMode);
    this.settings = { ...DEFAULT_SETTINGS, ...(options.initialSettings ?? {}) };
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);

    this.width = this.canvas.clientWidth || window.innerWidth;
    this.height = this.canvas.clientHeight || window.innerHeight;

    // Renderer with transparent alpha for Windows overlay
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'default',
      premultipliedAlpha: true
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();

    // Orthographic camera mapped 1:1 to screen pixels (zero distortion across edges)
    this.camera = new THREE.OrthographicCamera(
      -this.width / 2,
      this.width / 2,
      this.height / 2,
      -this.height / 2,
      -600,
      600
    );
    this.camera.position.set(0, 0, 260);
    this.camera.lookAt(0, 0, 0);

    // Pre-generate procedural soft textures
    this.shadowTexture = this.createShadowTexture();
    this.zzzTexture = this.createTextSpriteTexture('Z', '#9bbcff', '#ffffff');
    this.heartTexture = this.createHeartTexture();

    this.setupLights();
    this.buildCatRig();
    this.applySettings(this.settings);

    // Start near center
    this.catX = 0;
    this.catY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.pointerScreenX = this.width / 2;
    this.pointerScreenY = this.height / 2;
    this.lastPointerX = this.pointerScreenX;
    this.lastPointerY = this.pointerScreenY;
  }

  private setupLights(): void {
    // Soft luminous sky/ground hemisphere so even matte black cats read clearly
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xb6c5dc, 1.25);
    this.scene.add(hemi);

    // Warm studio key light from upper front-right
    const key = new THREE.DirectionalLight(0xfff4e6, 1.35);
    key.position.set(160, 220, 240);
    this.scene.add(key);

    // Cool crisp rim light from upper back-left so silhouette pops on dark wallpapers
    const rim = new THREE.DirectionalLight(0xd2e4ff, 0.95);
    rim.position.set(-200, 140, -140);
    this.scene.add(rim);

    // Gentle front bounce light for face readability
    const fill = new THREE.DirectionalLight(0xffe9dc, 0.5);
    fill.position.set(-100, -40, 180);
    this.scene.add(fill);
  }

  private buildCatRig(): void {
    const palette = getPaletteForSettings(this.settings);

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: palette.body,
      roughness: 0.72,
      metalness: 0.04
    });
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: palette.secondary,
      roughness: 0.74,
      metalness: 0.04
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.74,
      metalness: 0.04
    });
    this.innerEarMat = new THREE.MeshStandardMaterial({
      color: palette.innerEar,
      roughness: 0.55,
      metalness: 0.02
    });
    this.noseMat = new THREE.MeshStandardMaterial({
      color: palette.nose,
      roughness: 0.42,
      metalness: 0.05
    });
    this.eyeLeftMat = new THREE.MeshStandardMaterial({
      color: palette.eyeLeft,
      roughness: 0.16,
      metalness: 0.08,
      emissive: new THREE.Color(palette.eyeLeft),
      emissiveIntensity: 0.18
    });
    this.eyeRightMat = new THREE.MeshStandardMaterial({
      color: palette.eyeRight,
      roughness: 0.16,
      metalness: 0.08,
      emissive: new THREE.Color(palette.eyeRight),
      emissiveIntensity: 0.18
    });
    this.collarMat = new THREE.MeshStandardMaterial({
      color: palette.collar,
      roughness: 0.45,
      metalness: 0.1
    });

    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x111218,
      roughness: 0.06,
      metalness: 0.15
    });
    const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const darkLineMat = new THREE.MeshStandardMaterial({
      color: 0x191820,
      roughness: 0.5
    });
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0xe6e8f0,
      roughness: 0.4,
      transparent: true,
      opacity: 0.72
    });
    this.bellMat = new THREE.MeshStandardMaterial({
      color: palette.bell ?? '#ffd15c',
      roughness: 0.22,
      metalness: 0.78
    });
    const bellMat = this.bellMat;
    const mkFur = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.74, metalness: 0.04 });
    this.extraMat = mkFur(palette.extra ?? palette.secondary);
    this.pawMat = mkFur(palette.paw ?? palette.body);
    this.tailTipMat = mkFur(palette.tailTip ?? palette.body);
    this.chinMat = mkFur(palette.chin ?? palette.body);
    this.headFurMat = mkFur('#ffffff');
    this.torsoFurMat = mkFur('#ffffff');
    this.cheekMat = mkFur(palette.body);

    // Soft ground contact shadow
    const shadowGeo = new THREE.PlaneGeometry(2.15, 1.25);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });
    this.groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.groundShadow.position.set(0, -0.05, -40);
    this.catRoot.add(this.groundShadow);

    // 3/4 elevated angle so cat looks cleanly 3D everywhere on screen
    this.catTilt.rotation.x = 0.44;
    this.catRoot.add(this.catTilt);
    this.catTilt.add(this.catYaw);
    this.catYaw.add(this.catBounce);
    this.catBounce.add(this.bodyGroup);

    // ===== SEAMLESS TEXTURED TORSO =====
    const torsoGeo = new THREE.SphereGeometry(0.62, 36, 26);
    const torso = new THREE.Mesh(torsoGeo, this.torsoFurMat);
    torso.scale.set(0.88, 0.77, 1.24);
    torso.position.set(0, 0.52, -0.08);
    this.bodyGroup.add(torso);

    // ===== COLLAR & BELL =====
    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.058, 14, 28),
      this.collarMat
    );
    collarRing.rotation.x = Math.PI / 2 - 0.52;
    collarRing.position.set(0, 0.69, 0.42);
    this.collarGroup.add(collarRing);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), bellMat);
    bell.position.set(0, 0.56, 0.76);
    this.collarGroup.add(bell);
    this.bodyGroup.add(this.collarGroup);

    // ===== SEAMLESS TEXTURED HEAD =====
    this.headGroup.position.set(0, 1.02, 0.44);
    this.bodyGroup.add(this.headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.54, 36, 28), this.headFurMat);
    cranium.scale.set(1.16, 0.96, 1.02);
    this.headGroup.add(cranium);

    // Subtle puffy cheeks matching muzzle colour
    const cheekGeo = new THREE.SphereGeometry(0.2, 20, 16);
    const cheekL = new THREE.Mesh(cheekGeo, this.cheekMat);
    cheekL.position.set(0.23, -0.12, 0.35);
    cheekL.scale.set(1.14, 0.9, 0.84);
    const cheekR = new THREE.Mesh(cheekGeo, this.cheekMat);
    cheekR.position.set(-0.23, -0.12, 0.35);
    cheekR.scale.set(1.14, 0.9, 0.84);
    this.headGroup.add(cheekL, cheekR);

    // ===== EARS =====
    this.buildEar(this.earLeft, 1);
    this.buildEar(this.earRight, -1);
    this.earLeft.position.set(0.36, 0.37, 0.02);
    this.earRight.position.set(-0.36, 0.37, 0.02);
    this.headGroup.add(this.earLeft, this.earRight);

    // ===== EYES =====
    this.buildEye(this.eyeLeftOpen, this.eyeLeftPupil, this.eyeLeftClosed, this.eyeLeftDizzy, this.eyeLeftMat, pupilMat, highlightMat, darkLineMat, 1);
    this.buildEye(this.eyeRightOpen, this.eyeRightPupil, this.eyeRightClosed, this.eyeRightDizzy, this.eyeRightMat, pupilMat, highlightMat, darkLineMat, -1);

    const eyeY = 0.05;
    const eyeZ = 0.48;
    const eyeX = 0.23;

    this.eyeLeftOpen.position.set(eyeX, eyeY, eyeZ);
    this.eyeRightOpen.position.set(-eyeX, eyeY, eyeZ);
    this.eyeLeftClosed.position.set(eyeX, eyeY - 0.01, eyeZ + 0.04);
    this.eyeRightClosed.position.set(-eyeX, eyeY - 0.01, eyeZ + 0.04);
    this.eyeLeftDizzy.position.set(eyeX, eyeY, eyeZ + 0.05);
    this.eyeRightDizzy.position.set(-eyeX, eyeY, eyeZ + 0.05);

    this.eyeLeftClosed.visible = false;
    this.eyeRightClosed.visible = false;
    this.eyeLeftDizzy.visible = false;
    this.eyeRightDizzy.visible = false;

    this.headGroup.add(
      this.eyeLeftOpen,
      this.eyeRightOpen,
      this.eyeLeftClosed,
      this.eyeRightClosed,
      this.eyeLeftDizzy,
      this.eyeRightDizzy
    );

    // ===== NOSE & MOUTH & WHISKERS =====
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 14), this.noseMat);
    nose.scale.set(1.28, 0.88, 0.78);
    nose.position.set(0, -0.07, 0.565);
    this.headGroup.add(nose);

    // Cute ":3" smile
    const mouthGeo = new THREE.TorusGeometry(0.052, 0.014, 8, 16, Math.PI);
    const mouthL = new THREE.Mesh(mouthGeo, darkLineMat);
    mouthL.position.set(0.052, -0.14, 0.54);
    mouthL.rotation.z = Math.PI;
    const mouthR = new THREE.Mesh(mouthGeo, darkLineMat);
    mouthR.position.set(-0.052, -0.14, 0.54);
    mouthR.rotation.z = Math.PI;
    this.headGroup.add(mouthL, mouthR);

    // Delicate whiskers (3 per side)
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const w = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.01, 0.34, 6),
          whiskerMat
        );
        w.position.set(side * 0.47, -0.09 + i * 0.055, 0.36);
        w.rotation.z = Math.PI / 2 - side * (0.12 - i * 0.16);
        w.rotation.y = side * 0.22;
        this.headGroup.add(w);
      }
    }

    // ===== DIZZY ORBITING STARS =====
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffdf59,
      emissive: 0xffb82e,
      emissiveIntensity: 0.45,
      roughness: 0.2
    });
    for (let i = 0; i < 3; i++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starMat);
      const angle = (i / 3) * Math.PI * 2;
      star.position.set(Math.cos(angle) * 0.62, 0, Math.sin(angle) * 0.62);
      this.dizzyGroup.add(star);
    }
    this.dizzyGroup.position.set(0, 0.72, 0.04);
    this.dizzyGroup.visible = false;
    this.headGroup.add(this.dizzyGroup);

    // ===== 4 ARTICULATED LEGS / PAWS =====
    this.buildPaw(this.pawFL, true);
    this.buildPaw(this.pawFR, true);
    this.buildPaw(this.pawBL, false);
    this.buildPaw(this.pawBR, false);

    this.pawFL.position.set(0.28, 0.32, 0.34);
    this.pawFR.position.set(-0.28, 0.32, 0.34);
    this.pawBL.position.set(0.3, 0.32, -0.4);
    this.pawBR.position.set(-0.3, 0.32, -0.4);

    this.bodyGroup.add(this.pawFL, this.pawFR, this.pawBL, this.pawBR);

    // ===== MULTI-SEGMENT EXPRESSIVE TAIL =====
    let parent: THREE.Object3D = this.bodyGroup;
    const segCount = 6;
    for (let i = 0; i < segCount; i++) {
      const joint = new THREE.Group();
      if (i === 0) {
        joint.position.set(0, 0.56, -0.68);
      } else {
        joint.position.set(0, 0, -0.2);
      }
      const radius = 0.115 - i * 0.008;
      const segMat = i >= 3 ? this.bodyMat : this.bodyMat;
      const seg = new THREE.Mesh(
        new THREE.CapsuleGeometry(radius, 0.15, 8, 14),
        segMat
      );
      seg.rotation.x = Math.PI / 2;
      seg.position.set(0, 0, -0.1);
      seg.name = i >= 3 ? 'tail-tip' : 'tail-base';
      joint.add(seg);

      // Cute tabby ring on alternating tail joints
      if (i === 1 || i === 3 || i === 5) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(radius * 0.98, 0.022, 8, 16),
          this.secondaryMat
        );
        ring.position.set(0, 0, -0.1);
        ring.name = 'tail-stripe';
        joint.add(ring);
      }

      parent.add(joint);
      this.tailJoints.push(joint);
      parent = joint;
    }

    this.scene.add(this.catRoot);
    this.scene.add(this.fxGroup);
  }

  private buildEar(earGroup: THREE.Group, side: number): void {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.24, 0.39, 24), this.bodyMat);
    outer.position.set(0, 0.165, 0);
    outer.scale.set(1.0, 1.0, 0.72);
    outer.name = 'ear-outer';

    // Seamless rounded ear tip matching the exact top radius and Z-scale
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), this.bodyMat);
    tip.position.set(0, 0.36, 0);
    tip.scale.set(1.0, 0.85, 0.72);
    tip.name = 'ear-tip';

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.145, 0.26, 18), this.innerEarMat);
    inner.position.set(0, 0.135, 0.068);
    inner.scale.set(0.95, 1.0, 0.48);

    const innerTip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), this.innerEarMat);
    innerTip.position.set(0, 0.265, 0.068);
    innerTip.scale.set(0.95, 0.85, 0.48);

    earGroup.add(outer, tip, inner, innerTip);
    earGroup.rotation.z = -side * 0.32;
    earGroup.rotation.x = 0.08;
    earGroup.rotation.y = side * 0.14;
  }

  private buildEye(
    openGroup: THREE.Group,
    pupilGroup: THREE.Group,
    closedGroup: THREE.Group,
    dizzyGroup: THREE.Group,
    irisMat: THREE.Material,
    pupilMat: THREE.Material,
    highlightMat: THREE.Material,
    darkLineMat: THREE.Material,
    side: number
  ): void {
    // Open eye: glossy colored iris + deep dark pupil + 2 bright specular catchlights
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16), irisMat);
    iris.scale.set(1.0, 1.12, 0.55);
    openGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), pupilMat);
    pupil.scale.set(0.9, 1.08, 0.55);
    pupil.position.set(0, 0, 0.042);

    const hi1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), highlightMat);
    hi1.position.set(0.032 * side, 0.045, 0.092);

    const hi2 = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), highlightMat);
    hi2.position.set(-0.028 * side, -0.032, 0.09);

    pupilGroup.add(pupil, hi1, hi2);
    openGroup.add(pupilGroup);

    // Closed eye: adorable curved arc
    const closedArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.02, 8, 18, Math.PI),
      darkLineMat
    );
    closedArc.rotation.z = Math.PI;
    closedGroup.add(closedArc);

    // Dizzy eye: swirling concentric spiral rings
    const ringOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.018, 8, 20, Math.PI * 1.55),
      darkLineMat
    );
    const ringInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.016, 8, 16, Math.PI * 1.45),
      darkLineMat
    );
    ringInner.rotation.z = Math.PI * 0.8;
    dizzyGroup.add(ringOuter, ringInner);
  }

  private buildPaw(pawGroup: THREE.Group, isFront: boolean): void {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.2, 10, 16), this.bodyMat);
    leg.position.set(0, -0.14, 0);
    pawGroup.add(leg);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), this.bodyMat);
    foot.scale.set(1.04, 0.72, 1.18);
    foot.position.set(0, -0.27, isFront ? 0.04 : 0.02);
    this.pawTipMeshes.push(foot);
    pawGroup.add(foot);

    // Cute pink toe beans on the underside (visible when slapping/bopping!)
    const mainBean = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), this.noseMat);
    mainBean.scale.set(1.1, 0.45, 1.0);
    mainBean.position.set(0, -0.35, isFront ? 0.04 : 0.02);
    pawGroup.add(mainBean);

    for (let i = -1; i <= 1; i++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), this.noseMat);
      toe.scale.set(1, 0.5, 1);
      toe.position.set(i * 0.055, -0.345, (isFront ? 0.11 : 0.09) - Math.abs(i) * 0.02);
      pawGroup.add(toe);
    }
  }

  private applyPalette(palette: CatPalette): void {
    this.bodyMat.color.set(palette.body);
    this.secondaryMat.color.set(palette.secondary);
    this.accentMat.color.set(palette.accent);
    this.innerEarMat.color.set(palette.innerEar);
    this.noseMat.color.set(palette.nose);

    this.eyeLeftMat.color.set(palette.eyeLeft);
    this.eyeLeftMat.emissive.set(palette.eyeLeft);
    this.eyeRightMat.color.set(palette.eyeRight);
    this.eyeRightMat.emissive.set(palette.eyeRight);
    this.collarMat.color.set(palette.collar);
    this.bellMat.color.set(palette.bell ?? '#ffd15c');
    this.extraMat.color.set(palette.extra ?? palette.secondary);
    this.pawMat.color.set(palette.paw ?? palette.body);
    this.tailTipMat.color.set(palette.tailTip ?? palette.body);
    this.chinMat.color.set(palette.chin ?? palette.body);

    const isTuxedo = palette.pattern === 'tuxedo';
    const isTabby = palette.pattern === 'tabby';
    const isCalico = palette.pattern === 'calico';
    const isSiamese = palette.pattern === 'siamese';
    const isCalicoWhite = palette.pattern === 'calicoWhite';
    const isTortie = palette.pattern === 'tortie';

    // Regenerate flush spherical coat textures for head & torso
    const { headTex, torsoTex } = generateCoatTextures(palette);
    if (this.headCoatTex) this.headCoatTex.dispose();
    if (this.torsoCoatTex) this.torsoCoatTex.dispose();
    this.headCoatTex = headTex;
    this.torsoCoatTex = torsoTex;
    this.headFurMat.map = headTex;
    this.headFurMat.needsUpdate = true;
    this.torsoFurMat.map = torsoTex;
    this.torsoFurMat.needsUpdate = true;

    // Match puffy cheeks to each coat's muzzle shade
    if (isTuxedo || isSiamese) {
      this.cheekMat.color.set(palette.secondary);
    } else if (isTabby) {
      this.cheekMat.color.set(palette.body).lerp(new THREE.Color(palette.accent), 0.45);
    } else if (isCalicoWhite) {
      this.cheekMat.color.set(palette.body).lerp(new THREE.Color(palette.secondary), 0.14);
    } else {
      this.cheekMat.color.set(palette.body);
    }

    // Ear colours per pattern (left = +x = cat's left)
    const earLMat = isSiamese || isCalico ? this.secondaryMat : isCalicoWhite ? this.extraMat : this.bodyMat;
    const earRMat = isSiamese
      ? this.secondaryMat
      : isCalico
        ? this.accentMat
        : isCalicoWhite || isTortie
          ? this.secondaryMat
          : this.bodyMat;
    this.earLeft.traverse((obj) => {
      if (obj instanceof THREE.Mesh && (obj.name === 'ear-outer' || obj.name === 'ear-tip')) {
        obj.material = earLMat;
      }
    });
    this.earRight.traverse((obj) => {
      if (obj instanceof THREE.Mesh && (obj.name === 'ear-outer' || obj.name === 'ear-tip')) {
        obj.material = earRMat;
      }
    });

    // Paws: explicit socks colour, else tuxedo white mittens / siamese dark points
    const pawMat = palette.paw ? this.pawMat : isTuxedo || isSiamese ? this.secondaryMat : this.bodyMat;
    for (const pawMesh of this.pawTipMeshes) {
      pawMesh.material = pawMat;
    }

    // Tail tip color & tabby tail rings
    for (const joint of this.tailJoints) {
      joint.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.name === 'tail-stripe') {
            obj.visible = isTabby;
          } else if (obj.name === 'tail-tip') {
            if (palette.tailTip) {
              obj.material = this.tailTipMat;
            } else if (isCalicoWhite) {
              obj.material = this.accentMat;
            } else if (isTortie) {
              obj.material = this.bodyMat;
            } else {
              obj.material = isSiamese || isCalico || isTuxedo ? this.secondaryMat : this.bodyMat;
            }
          }
        }
      });
    }
  }

  public applySettings(next: Partial<CatSettings>): void {
    this.settings = { ...this.settings, ...next };
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);

    const palette = getPaletteForSettings(this.settings);
    this.applyPalette(palette);
    this.collarGroup.visible = this.settings.showCollar;
    this.catRoot.visible = this.settings.visible;
  }

  public getSettings(): CatSettings {
    return { ...this.settings };
  }

  public getState(): CatAnimState {
    return this.animState;
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.left = -this.width / 2;
    this.camera.right = this.width / 2;
    this.camera.top = this.height / 2;
    this.camera.bottom = -this.height / 2;
    this.camera.updateProjectionMatrix();
  }

  // ===== INPUT HANDLERS =====

  public onPointerMove(screenX: number, screenY: number): void {
    const dx = screenX - this.lastPointerX;
    const dy = screenY - this.lastPointerY;
    const dist = Math.hypot(dx, dy);

    this.pointerScreenX = screenX;
    this.pointerScreenY = screenY;

    if (dist > 2) {
      if (this.animState === 'sleep') {
        this.wakeUp();
      }
      this.idleTimer = 0;

      // Detect rapid horizontal/vertical mouse shake -> Dizzy!
      if (!this.previewMode && Math.abs(dx) > 16) {
        const dir = Math.sign(dx);
        const now = performance.now();
        if (dir !== this.lastShakeDir) {
          this.lastShakeDir = dir;
          this.shakeHistory.push({ t: now, dir });
          this.shakeHistory = this.shakeHistory.filter((s) => now - s.t < 580);
          if (this.shakeHistory.length >= 6 && this.dizzyTimer <= 0) {
            this.triggerDizzy();
            this.shakeHistory = [];
          }
        }
      }

      // Detect sudden stop / sharp reversal while sprinting -> Skid!
      const speed = Math.hypot(this.velX, this.velY);
      if (!this.previewMode && speed > 520 && this.skidTimer <= 0) {
        const dot = (dx * this.velX + dy * this.velY) / (dist * speed);
        if (dot < -0.55) {
          this.triggerSkid();
        }
      }
    }

    this.lastPointerX = screenX;
    this.lastPointerY = screenY;

    if (!this.previewMode) {
      this.targetX = screenX - this.width / 2;
      this.targetY = this.height / 2 - screenY;
    }
  }

  public onMouseDown(button: number): void {
    if (this.animState === 'sleep') {
      this.wakeUp();
    }
    this.idleTimer = 0;

    if (button === 2) {
      // Right-click -> Happy pounce + Meow + Heart
      this.triggerPounce();
      return;
    }

    this.isMouseDown = true;
    const now = performance.now();
    if (now - this.lastClickTime < 280) {
      // Double-click -> excited hop & meow!
      this.triggerPounce();
    } else {
      this.clickTimer = 0.28;
      this.clickPawToggle *= -1;
      this.sound.playBoop();
      this.spawnClickFx();
    }
    this.lastClickTime = now;
  }

  public onMouseUp(): void {
    this.isMouseDown = false;
  }

  public onWheel(deltaY: number): void {
    if (this.animState === 'sleep') {
      this.wakeUp();
    }
    this.idleTimer = 0;
    this.scrollTimer = 0.36;
    if (Math.abs(deltaY) > 10) {
      this.sound.playTrill();
    }
  }

  public triggerMeowDemo(): void {
    this.triggerPounce();
  }

  public triggerDizzy(): void {
    this.dizzyTimer = 2.1;
    this.sound.playDizzy();
  }

  public triggerPounce(): void {
    this.pounceTimer = 0.48;
    this.sound.playMeow(true);
    this.spawnHeartFx();
    this.spawnClickFx();
  }

  public triggerSkid(): void {
    this.skidTimer = 0.36;
    const sp = Math.hypot(this.velX, this.velY) || 1;
    this.skidDirX = this.velX / sp;
    this.skidDirY = this.velY / sp;
    for (let i = 0; i < 4; i++) {
      this.spawnDustFx();
    }
  }

  private wakeUp(): void {
    this.idleTimer = 0;
    this.pounceTimer = 0.28;
    this.sound.playTrill();
  }

  // ===== PARTICLES & PROCEDURAL TEXTURES =====

  private spawnClickFx(): void {
    const scaleUnit = 36 * this.settings.size;
    // Expanding subtle ring
    const ringGeo = new THREE.RingGeometry(0.28, 0.38, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.scale.setScalar(scaleUnit * 0.5);
    ring.position.set(this.catX, this.catY - scaleUnit * 0.25, 25);
    this.fxGroup.add(ring);
    this.particles.push({
      mesh: ring,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.32,
      kind: 'ring',
      baseScale: scaleUnit * 0.55
    });

    // Cute sparkles
    const colors = [0xffe066, 0xff9ec4, 0x99d9ff];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95
      });
      const dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat);
      const ang = (Math.PI * 2 * i) / 4 + Math.random() * 0.6;
      const spd = (65 + Math.random() * 65) * this.settings.size;
      dot.position.set(this.catX, this.catY + scaleUnit * 0.1, 40);
      dot.scale.setScalar(scaleUnit * 0.8);
      this.fxGroup.add(dot);
      this.particles.push({
        mesh: dot,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 35,
        vz: 0,
        life: 0,
        maxLife: 0.42,
        kind: 'sparkle',
        baseScale: scaleUnit * 0.75
      });
    }
  }

  private spawnDustFx(): void {
    const scaleUnit = 36 * this.settings.size;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4f6fa,
      transparent: true,
      opacity: 0.78
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat);
    puff.position.set(
      this.catX + (Math.random() - 0.5) * scaleUnit * 0.9,
      this.catY - scaleUnit * 0.25 + (Math.random() - 0.5) * 10,
      15
    );
    puff.scale.setScalar(scaleUnit * (0.55 + Math.random() * 0.45));
    this.fxGroup.add(puff);
    this.particles.push({
      mesh: puff,
      vx: -this.skidDirX * (35 + Math.random() * 45) + (Math.random() - 0.5) * 30,
      vy: 20 + Math.random() * 30,
      vz: 0,
      life: 0,
      maxLife: 0.46,
      kind: 'dust',
      baseScale: puff.scale.x
    });
  }

  private spawnZzzFx(): void {
    const scaleUnit = 36 * this.settings.size;
    const mat = new THREE.SpriteMaterial({
      map: this.zzzTexture,
      transparent: true,
      opacity: 0.9,
      depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      this.catX + scaleUnit * 0.48,
      this.catY + scaleUnit * 0.75,
      60
    );
    const base = scaleUnit * 0.58;
    sprite.scale.set(base, base, 1);
    this.fxGroup.add(sprite);
    this.particles.push({
      mesh: sprite,
      vx: 14 + Math.random() * 12,
      vy: 28 + Math.random() * 14,
      vz: 0,
      life: 0,
      maxLife: 1.5,
      kind: 'zzz',
      baseScale: base
    });
  }

  private spawnHeartFx(): void {
    const scaleUnit = 36 * this.settings.size;
    const mat = new THREE.SpriteMaterial({
      map: this.heartTexture,
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      this.catX + (Math.random() - 0.5) * scaleUnit * 0.5,
      this.catY + scaleUnit * 1.15,
      70
    );
    const base = scaleUnit * 0.65;
    sprite.scale.set(base, base, 1);
    this.fxGroup.add(sprite);
    this.particles.push({
      mesh: sprite,
      vx: (Math.random() - 0.5) * 24,
      vy: 48,
      vz: 0,
      life: 0,
      maxLife: 0.85,
      kind: 'heart',
      baseScale: base
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        this.fxGroup.remove(p.mesh);
        if (p.mesh instanceof THREE.Mesh) {
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
        } else if (p.mesh instanceof THREE.Sprite) {
          p.mesh.material.dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }

      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;

      if (p.kind === 'ring') {
        const s = p.baseScale * (1 + t * 2.4);
        p.mesh.scale.setScalar(s);
        ((p.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.68;
      } else if (p.kind === 'sparkle') {
        p.vy -= 140 * dt;
        p.mesh.rotation.z += dt * 8;
        p.mesh.scale.setScalar(p.baseScale * (1 - t * 0.75));
        ((p.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - t;
      } else if (p.kind === 'dust') {
        p.mesh.scale.setScalar(p.baseScale * (1 + t * 0.85));
        ((p.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.65;
      } else if (p.kind === 'zzz') {
        p.mesh.position.x += Math.sin(t * Math.PI * 2.5) * 14 * dt;
        const s = p.baseScale * (0.65 + t * 0.75);
        p.mesh.scale.set(s, s, 1);
        (p.mesh as THREE.Sprite).material.opacity = Math.sin(t * Math.PI) * 0.9;
      } else if (p.kind === 'heart') {
        const s = p.baseScale * (0.8 + Math.sin(t * Math.PI) * 0.4);
        p.mesh.scale.set(s, s, 1);
        (p.mesh as THREE.Sprite).material.opacity = 1 - t * t;
      }
    }
  }

  private createShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 58);
    grad.addColorStop(0, 'rgba(15, 18, 28, 0.72)');
    grad.addColorStop(0.55, 'rgba(15, 18, 28, 0.25)');
    grad.addColorStop(1, 'rgba(15, 18, 28, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private createTextSpriteTexture(text: string, color: string, stroke: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d')!;
    g.font = '800 56px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = stroke;
    g.strokeText(text, 48, 50);
    g.fillStyle = color;
    g.fillText(text, 48, 50);
    return new THREE.CanvasTexture(c);
  }

  private createHeartTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d')!;
    g.translate(48, 52);
    g.beginPath();
    g.moveTo(0, 22);
    g.bezierCurveTo(-34, -4, -36, -32, -16, -32);
    g.bezierCurveTo(-4, -32, 0, -20, 0, -14);
    g.bezierCurveTo(0, -20, 4, -32, 16, -32);
    g.bezierCurveTo(36, -32, 34, -4, 0, 22);
    g.closePath();
    g.fillStyle = '#ff6b98';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#ffffff';
    g.stroke();
    return new THREE.CanvasTexture(c);
  }

  // ===== ANIMATION & PHYSICS LOOP =====

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    const loop = (now: number) => {
      if (!this.running || this.disposed) return;
      this.rafId = requestAnimationFrame(loop);

      const effectiveFps =
        this.settings.ecoSleep && this.animState === 'sleep' && this.sleepBlend > 0.95
          ? 18
          : this.settings.fpsLimit;
      const minInterval = 1000 / effectiveFps;
      const rawDeltaMs = now - this.lastFrameMs;
      if (rawDeltaMs < minInterval - 1) return;

      this.lastFrameMs = now;
      const dt = Math.min(rawDeltaMs / 1000, 0.05);
      this.step(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    this.headCoatTex?.dispose();
    this.torsoCoatTex?.dispose();
    this.shadowTexture.dispose();
    this.zzzTexture.dispose();
    this.heartTexture.dispose();
    this.renderer.dispose();
  }

  private step(dt: number): void {
    this.elapsed += dt;

    // Decrement transient action timers
    if (this.clickTimer > 0) this.clickTimer = Math.max(0, this.clickTimer - dt);
    if (this.pounceTimer > 0) this.pounceTimer = Math.max(0, this.pounceTimer - dt);
    if (this.skidTimer > 0) this.skidTimer = Math.max(0, this.skidTimer - dt);
    if (this.scrollTimer > 0) this.scrollTimer = Math.max(0, this.scrollTimer - dt);
    if (this.dizzyTimer > 0) this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);

    const previewScale = Math.min(this.width, this.height) * 0.29;
    const scaleUnit = 36 * this.settings.size;

    if (this.previewMode) {
      // Showcase mode inside Settings window
      this.catX = 0;
      this.catY = -previewScale * 0.74;
      this.velX = 0;
      this.velY = 0;
      const desiredYaw = Math.sin(this.elapsed * 0.85) * 0.55;
      this.currentYaw = lerpAngle(this.currentYaw, desiredYaw, dt * 4);
      this.animState =
        this.dizzyTimer > 0
          ? 'dizzy'
          : this.pounceTimer > 0
            ? 'pounce'
            : this.clickTimer > 0
              ? 'click'
              : 'idle';
    } else {
      // Desktop Overlay / Playground physics
      this.idleTimer += dt;
      const dx = this.targetX - this.catX;
      const dy = this.targetY - this.catY;
      const dist = Math.hypot(dx, dy);

      const stopRadius = this.settings.mode === 'follow' ? this.settings.followDistance * this.settings.size : 4;
      const speedMult = this.settings.speed;

      let desiredVx = 0;
      let desiredVy = 0;

      if (this.dizzyTimer <= 0 && dist > stopRadius) {
        const pull = Math.min(dist - stopRadius, 460);
        const speed =
          this.settings.mode === 'cursor'
            ? Math.min(1800, pull * 15 * speedMult)
            : Math.min(920 * speedMult, (110 + pull * 4.4) * speedMult);
        desiredVx = (dx / dist) * speed;
        desiredVy = (dy / dist) * speed;
      }

      const prevSpeed = Math.hypot(this.velX, this.velY);
      const smoothing = this.settings.mode === 'cursor' ? 22 : 10.5;
      this.velX += (desiredVx - this.velX) * Math.min(1, dt * smoothing);
      this.velY += (desiredVy - this.velY) * Math.min(1, dt * smoothing);

      // Sudden stop after sprinting triggers cute skid
      const speedNow = Math.hypot(this.velX, this.velY);
      if (prevSpeed > 480 && desiredVx === 0 && desiredVy === 0 && this.skidTimer <= 0) {
        this.triggerSkid();
      }

      this.catX += this.velX * dt;
      this.catY += this.velY * dt;

      // Keep inside viewport bounds comfortably
      const pad = scaleUnit * 0.8;
      this.catX = Math.max(-this.width / 2 + pad, Math.min(this.width / 2 - pad, this.catX));
      this.catY = Math.max(-this.height / 2 + pad, Math.min(this.height / 2 - pad, this.catY));

      // Determine animation state
      if (this.dizzyTimer > 0) {
        this.animState = 'dizzy';
      } else if (this.pounceTimer > 0) {
        this.animState = 'pounce';
      } else if (this.clickTimer > 0) {
        this.animState = 'click';
      } else if (this.skidTimer > 0) {
        this.animState = 'skid';
      } else if (this.scrollTimer > 0) {
        this.animState = 'scroll';
      } else if (this.isMouseDown && speedNow > 25) {
        this.animState = 'drag';
      } else if (speedNow > 320) {
        this.animState = 'run';
      } else if (speedNow > 28) {
        this.animState = 'walk';
      } else if (this.idleTimer >= this.settings.sleepAfterSec) {
        this.animState = 'sleep';
      } else {
        this.animState = 'idle';
      }

      // Smooth yaw turning toward travel direction (and gently facing viewer when idle)
      if (speedNow > 32 && this.dizzyTimer <= 0) {
        // Screen down is -Y in Three.js ortho space, so screenVy = -this.velY
        const moveYaw = Math.atan2(this.velX, -this.velY);
        this.currentYaw = lerpAngle(this.currentYaw, moveYaw, Math.min(1, dt * 11));
      } else if (this.animState === 'idle') {
        const lookToMouse = Math.atan2(dx, Math.max(40, -dy + 90));
        const clampedYaw = Math.max(-0.85, Math.min(0.85, lookToMouse));
        this.currentYaw = lerpAngle(this.currentYaw, clampedYaw, Math.min(1, dt * 3.5));
      }
    }

    // Apply transform to root
    this.catRoot.position.set(this.catX, this.catY, 0);
    this.catRoot.scale.setScalar(this.previewMode ? previewScale : scaleUnit);
    this.catYaw.rotation.y = this.currentYaw;

    // Sleep blend & purr
    const isSleep = this.animState === 'sleep';
    this.sleepBlend += ((isSleep ? 1 : 0) - this.sleepBlend) * Math.min(1, dt * 3.2);
    this.sound.tickPurr(dt, isSleep && this.sleepBlend > 0.65);

    if (isSleep && this.sleepBlend > 0.7) {
      this.zzzSpawnTimer += dt;
      if (this.zzzSpawnTimer >= 1.35) {
        this.zzzSpawnTimer = 0;
        this.spawnZzzFx();
      }
    } else {
      this.zzzSpawnTimer = 0;
    }

    this.animateCatParts(dt);
    this.updateParticles(dt);
  }

  private animateCatParts(dt: number): void {
    const speed = Math.hypot(this.velX, this.velY);
    const isMoving = this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag';

    // Reset baseline transforms
    let bounceY = 0;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;

    // Gentle breathing
    const breathFreq = this.animState === 'sleep' ? 1.8 : 3.2;
    const breath = Math.sin(this.elapsed * breathFreq);
    scaleY += breath * 0.025;
    scaleX -= breath * 0.014;

    // Gait / Leg animation
    let flX = 0;
    let frX = 0;
    let blX = 0;
    let brX = 0;
    let flY = 0.32;
    let frY = 0.32;
    let blY = 0.32;
    let brY = 0.32;

    if (isMoving) {
      const freq = this.animState === 'run' ? 18 : 11.5;
      this.walkCycle += dt * freq;
      const amp = this.animState === 'run' ? 0.68 : 0.44;

      if (this.animState === 'run') {
        // Bouncy gallop gait
        flX = Math.sin(this.walkCycle) * amp;
        frX = Math.sin(this.walkCycle + 0.45) * amp;
        blX = Math.sin(this.walkCycle + Math.PI) * amp;
        brX = Math.sin(this.walkCycle + Math.PI + 0.45) * amp;
        bounceY = Math.abs(Math.sin(this.walkCycle)) * 0.22;
        bodyPitch = 0.14 + Math.cos(this.walkCycle) * 0.12;
      } else {
        // Smooth alternating trot
        flX = Math.sin(this.walkCycle) * amp;
        brX = Math.sin(this.walkCycle) * amp;
        frX = -Math.sin(this.walkCycle) * amp;
        blX = -Math.sin(this.walkCycle) * amp;
        bounceY = Math.abs(Math.sin(this.walkCycle)) * 0.09;
        bodyPitch = this.animState === 'drag' ? 0.22 : 0.06;
        bodyRoll = Math.sin(this.walkCycle) * 0.07;
      }
      if (this.animState === 'drag') {
        bounceY -= 0.09;
        scaleY *= 0.88;
        scaleZ *= 1.1;
      }
    } else if (this.animState === 'skid') {
      // Braking skid lean back!
      const p = this.skidTimer / 0.36;
      bodyPitch = -0.32 * p;
      flX = -0.75 * p;
      frX = -0.75 * p;
      blX = 0.35 * p;
      brX = 0.35 * p;
      scaleZ = 0.88 + (1 - p) * 0.12;
      scaleY = 1.08;
    } else if (this.animState === 'click') {
      // Energetic paw boop / slam!
      const t = 1 - this.clickTimer / 0.28;
      const slap = Math.sin(t * Math.PI);
      const lift = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) : 0;
      if (this.clickPawToggle > 0) {
        flX = -1.15 * slap;
        flY = 0.32 + lift * 0.28;
      } else {
        frX = -1.15 * slap;
        frY = 0.32 + lift * 0.28;
      }
      const squash = t > 0.45 ? Math.sin(((t - 0.45) / 0.55) * Math.PI) : 0;
      scaleY -= squash * 0.14;
      scaleX += squash * 0.1;
      bodyPitch = slap * 0.16;
    } else if (this.animState === 'pounce') {
      // Happy joyful hop!
      const t = 1 - this.pounceTimer / 0.48;
      const arc = Math.sin(t * Math.PI);
      bounceY = arc * 0.58;
      bodyPitch = -arc * 0.22;
      flX = -0.65 * arc;
      frX = -0.65 * arc;
      blX = 0.55 * arc;
      brX = 0.55 * arc;
      scaleY = 1 + arc * 0.14;
      scaleX = 1 - arc * 0.08;
    } else if (this.animState === 'scroll') {
      // Playful stretch / wiggle on wheel scroll
      const t = 1 - this.scrollTimer / 0.36;
      const wiggle = Math.sin(t * Math.PI * 3);
      bodyRoll = wiggle * 0.24;
      bounceY = Math.sin(t * Math.PI) * 0.16;
      scaleZ = 1 + Math.sin(t * Math.PI) * 0.16;
    } else if (this.animState === 'dizzy') {
      // Wobbly dizzy sway!
      bodyRoll = Math.sin(this.elapsed * 12) * 0.22;
      bodyPitch = Math.cos(this.elapsed * 10) * 0.12;
      bounceY = Math.abs(Math.sin(this.elapsed * 8)) * 0.06;
    }

    // Apply sleeping loaf posture blend
    if (this.sleepBlend > 0.01) {
      const s = this.sleepBlend;
      bounceY = bounceY * (1 - s) - 0.15 * s;
      scaleY *= 1 - 0.22 * s;
      scaleX *= 1 + 0.14 * s;
      scaleZ *= 1 - 0.08 * s;
      flX = flX * (1 - s) + 0.9 * s;
      frX = frX * (1 - s) + 0.9 * s;
      blX = blX * (1 - s) - 0.85 * s;
      brX = brX * (1 - s) - 0.85 * s;
    }

    this.catBounce.position.y = bounceY;
    this.bodyGroup.rotation.x = bodyPitch;
    this.bodyGroup.rotation.z = bodyRoll;
    this.bodyGroup.scale.set(scaleX, scaleY, scaleZ);

    // Shadow reacts to jump height
    const shadowScale = Math.max(0.52, 1 - bounceY * 0.55) * (1 + this.sleepBlend * 0.14);
    this.groundShadow.scale.set(shadowScale, shadowScale, 1);
    (this.groundShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.34 - bounceY * 0.22);

    // Apply paw animations
    this.pawFL.rotation.x = flX;
    this.pawFR.rotation.x = frX;
    this.pawBL.rotation.x = blX;
    this.pawBR.rotation.x = brX;
    this.pawFL.position.y = flY;
    this.pawFR.position.y = frY;
    this.pawBL.position.y = blY;
    this.pawBR.position.y = brY;

    // ===== HEAD TRACKING & EXPRESSION =====
    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;

    if (this.animState === 'dizzy') {
      headRoll = Math.sin(this.elapsed * 14) * 0.32;
      headYaw = Math.cos(this.elapsed * 11) * 0.28;
    } else if (this.sleepBlend > 0.05) {
      headPitch = 0.28 * this.sleepBlend;
      headYaw = 0.34 * this.sleepBlend;
      headRoll = 0.22 * this.sleepBlend;
    } else {
      // Curious look toward cursor
      const relX = this.previewMode ? Math.sin(this.elapsed * 0.7) * 80 : this.targetX - this.catX;
      const relY = this.previewMode ? Math.cos(this.elapsed * 0.9) * 30 : this.targetY - this.catY;
      headYaw = Math.max(-0.42, Math.min(0.42, relX * 0.0035));
      headPitch = Math.max(-0.26, Math.min(0.28, -relY * 0.0028));
      headRoll = -headYaw * 0.28 + Math.sin(this.elapsed * 2.1) * 0.03;
    }

    this.headGroup.position.y = 1.02 - this.sleepBlend * 0.26;
    this.headGroup.position.z = 0.44 - this.sleepBlend * 0.08;
    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * Math.min(1, dt * 10);
    this.headGroup.rotation.y += (headYaw - this.headGroup.rotation.y) * Math.min(1, dt * 10);
    this.headGroup.rotation.z += (headRoll - this.headGroup.rotation.z) * Math.min(1, dt * 10);

    // ===== BLINKING & EYE MODES =====
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkPhase = 1;
      this.blinkTimer = 2.6 + Math.random() * 3.4;
    }
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt * 6.5);
    }

    const showDizzyEyes = this.animState === 'dizzy';
    const showClosedEyes = !showDizzyEyes && (this.sleepBlend > 0.55 || this.blinkPhase > 0.35);

    this.eyeLeftOpen.visible = !showDizzyEyes && !showClosedEyes;
    this.eyeRightOpen.visible = !showDizzyEyes && !showClosedEyes;
    this.eyeLeftClosed.visible = showClosedEyes;
    this.eyeRightClosed.visible = showClosedEyes;
    this.eyeLeftDizzy.visible = showDizzyEyes;
    this.eyeRightDizzy.visible = showDizzyEyes;
    this.dizzyGroup.visible = showDizzyEyes;

    if (showDizzyEyes) {
      this.eyeLeftDizzy.rotation.z += dt * 9;
      this.eyeRightDizzy.rotation.z -= dt * 9;
      this.dizzyGroup.rotation.y += dt * 5.2;
    } else {
      // Subtle pupil tracking toward cursor + excitement dilation
      const lookX = Math.max(-0.028, Math.min(0.028, headYaw * 0.065));
      const lookY = Math.max(-0.022, Math.min(0.022, -headPitch * 0.055));
      this.eyeLeftPupil.position.set(lookX, lookY, 0);
      this.eyeRightPupil.position.set(lookX, lookY, 0);
      const pupilScale = this.animState === 'pounce' || this.animState === 'click' ? 1.15 : 1.0;
      this.eyeLeftPupil.scale.setScalar(pupilScale);
      this.eyeRightPupil.scale.setScalar(pupilScale);
    }

    // ===== EAR TWITCHING =====
    this.earTwitchTimer -= dt;
    if (this.earTwitchTimer <= 0 && this.sleepBlend < 0.5) {
      this.earTwitchPhase = 1;
      this.earTwitchSide = Math.random() > 0.5 ? 1 : -1;
      this.earTwitchTimer = 2.4 + Math.random() * 4.2;
    }
    if (this.earTwitchPhase > 0) {
      this.earTwitchPhase = Math.max(0, this.earTwitchPhase - dt * 7);
    }
    const twitchOffset = Math.sin(this.earTwitchPhase * Math.PI * 2) * 0.24;
    const earDroop = this.animState === 'dizzy' ? 0.25 : this.sleepBlend * 0.16;

    this.earLeft.rotation.z = -0.32 - earDroop + (this.earTwitchSide > 0 ? twitchOffset : 0);
    this.earRight.rotation.z = 0.32 + earDroop + (this.earTwitchSide < 0 ? twitchOffset : 0);

    // ===== EXPRESSIVE MULTI-SEGMENT TAIL =====
    const tailSpeed = isMoving ? 8.5 : this.animState === 'click' || this.animState === 'pounce' ? 12 : 2.6;
    const tailAmp = isMoving ? 0.18 : this.sleepBlend > 0.5 ? 0.04 : 0.22;

    for (let i = 0; i < this.tailJoints.length; i++) {
      const j = this.tailJoints[i];
      if (this.sleepBlend > 0.05) {
        // Wrap tail snugly around right side while sleeping
        const targetY = 0.42 * this.sleepBlend;
        const targetX = i === 0 ? -0.38 * this.sleepBlend : 0.06 * this.sleepBlend;
        const wag = Math.sin(this.elapsed * 2.2 - i * 0.5) * tailAmp * (1 - this.sleepBlend * 0.8);
        j.rotation.y = targetY + wag;
        j.rotation.x = targetX;
      } else {
        const phase = this.elapsed * tailSpeed - i * 0.62;
        j.rotation.y = Math.sin(phase) * tailAmp * (1 + i * 0.12);
        // Perky graceful S-curve tail when sitting, horizontal stream when running
        const lift = i === 0 ? (speed > 260 ? 0.14 : 0.48) : speed > 260 ? 0.05 : 0.16 - i * 0.045;
        j.rotation.x = lift + Math.cos(phase * 0.5) * 0.04;
      }
    }
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}
