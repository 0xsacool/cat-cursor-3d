import {
  CatAnimState,
  CatHomeStyle,
  CatOverlaySnapshot,
  CatSettings,
  DEFAULT_SETTINGS
} from '../types';
import {
  ATLAS_CELL_SIZE,
  AtlasPose,
  getAtlasUrlForSettings,
  getCustomTintedAtlas,
  getWalkAtlasUrlForSettings,
  loadImage,
  SPRITE_ATLAS_URLS,
  WALK_ATLAS_URLS,
  WALK_FRAME_COUNT
} from './spriteAtlases';
import { DESKTOP_HOME_SCALE, drawHomeBack, drawHomeFront, getHomeMeta } from './homeRenderer';
import { CatSoundEngine } from './sound';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'dust' | 'sparkle' | 'zzz' | 'heart' | 'ring';
  color?: string;
}

interface ShakeSample {
  t: number;
  dir: number;
}

export interface CatStickerOptions {
  canvas: HTMLCanvasElement;
  previewMode?: boolean;
  initialSettings?: CatSettings;
}

export class CatStickerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private previewMode: boolean;
  private settings: CatSettings;
  private sound = new CatSoundEngine();

  private activeAtlas: HTMLImageElement | null = null;
  private tuxedoTemplate: HTMLImageElement | null = null;
  private activeWalkAtlas: HTMLImageElement | null = null;
  private tuxedoWalkTemplate: HTMLImageElement | null = null;

  private width = window.innerWidth;
  private height = window.innerHeight;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Kinematics & state
  private targetX = 0;
  private targetY = 0;
  private catX = 0;
  private catY = 0;
  private velX = 0;
  private velY = 0;
  private facing = -1; // -1 = left (native walk direction), 1 = right
  private swatSide = -1; // -1 = swat left, 1 = swat right
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerX = 0;
  private pointerY = 0;
  private animState: CatAnimState = 'idle';
  private lastAnimState: CatAnimState = 'idle';

  // Timers
  private elapsed = 0;
  private idleTimer = 0;
  private blinkTimer = 2.6;
  private blinkDuration = 0;
  private clickTimer = 0;
  private pounceTimer = 0;
  private skidTimer = 0;
  private scrollTimer = 0;
  private scrollAngle = 0;
  private dizzyTimer = 0;
  private walkDemoTimer = 0;
  private previewSleeping = false;
  private meowBubbleTimer = 0;
  private sleepBlend = 0;
  private zzzSpawnTimer = 0;
  private isMouseDown = false;
  private walkCycle = 0;
  private lastClickTime = 0;
  private shakeHistory: ShakeSample[] = [];
  private lastShakeDir = 0;
  private jumpProgress = 0;
  private jumpArcHeight = 52;
  private landSquashTimer = 0;

  private particles: Particle[] = [];
  private rafId = 0;
  private lastFrameMs = 0;
  private running = false;
  private disposed = false;

  // Synchronized multi-monitor Electron overlay state
  private externalControl = false;
  private extRenderVisual = true;
  private extPurrActive = false;

  // Cat Home (Condo/Bed/Box/Basket/Cushion) & drag state
  private inHome = false;
  private showHome = false;
  private homeStyle: CatHomeStyle = 'condo';
  private homeX = 0;
  private homeY = 0;
  private dragMode: 'cat' | 'home' | null = null;
  private dragMoved = false;
  private dragTilt = 0;
  private dropReady = false;
  private hoverCat = false;
  private hoverHome = false;
  private hoverMoveHandle = false;
  private homeBounce = 0;
  private toyAngle = 0;
  private landBounce = 0;

  constructor(options: CatStickerOptions) {
    this.canvas = options.canvas;
    this.ctx = this.canvas.getContext('2d')!;
    this.previewMode = Boolean(options.previewMode);
    this.settings = { ...DEFAULT_SETTINGS, ...(options.initialSettings ?? {}) };
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);

    this.resize(
      this.canvas.clientWidth || window.innerWidth,
      this.canvas.clientHeight || window.innerHeight
    );

    this.catX = this.width / 2;
    this.catY = this.previewMode ? this.height * 0.54 : this.height / 2;
    this.targetX = this.catX;
    this.targetY = this.catY;
    this.pointerX = this.catX - 42;
    this.pointerY = this.catY + 38;
    this.lastPointerX = this.pointerX;
    this.lastPointerY = this.pointerY;

    this.syncAtlasImage();
  }

  private syncAtlasImage(): void {
    const url = getAtlasUrlForSettings(this.settings);
    loadImage(url).then((img) => {
      if (!this.disposed && getAtlasUrlForSettings(this.settings) === url) {
        this.activeAtlas = img;
      }
    }).catch(() => {});

    const walkUrl = getWalkAtlasUrlForSettings(this.settings);
    loadImage(walkUrl).then((img) => {
      if (!this.disposed && getWalkAtlasUrlForSettings(this.settings) === walkUrl) {
        this.activeWalkAtlas = img;
      }
    }).catch(() => {});

    if (this.settings.breed === 'custom') {
      if (!this.tuxedoTemplate) {
        loadImage(SPRITE_ATLAS_URLS['tuxedo']).then((img) => {
          if (!this.disposed) this.tuxedoTemplate = img;
        }).catch(() => {});
      }
      if (!this.tuxedoWalkTemplate) {
        loadImage(WALK_ATLAS_URLS['tuxedo']).then((img) => {
          if (!this.disposed) this.tuxedoWalkTemplate = img;
        }).catch(() => {});
      }
    }
  }

  public setExternalControl(enabled: boolean): void {
    this.externalControl = enabled;
    if (enabled) {
      this.extRenderVisual = false;
      this.extPurrActive = false;
    }
  }

  public clearExternalFrame(): void {
    this.extRenderVisual = false;
    this.extPurrActive = false;
    this.canvas.style.cursor = 'default';
  }

  public applyExternalSnapshot(payload: {
    snapshot: CatOverlaySnapshot;
    playAudio: boolean;
    renderVisual: boolean;
  }): void {
    const s = payload.snapshot;
    this.extRenderVisual = payload.renderVisual;
    this.extPurrActive = payload.playAudio && s.purrActive;

    this.catX = s.catX;
    this.catY = s.catY;
    this.pointerX = s.pointerX;
    this.pointerY = s.pointerY;
    this.facing = s.facing;
    this.swatSide = s.swatSide;
    this.animState = s.animState;
    this.walkCycle = s.walkCycle;
    this.elapsed = s.elapsed;
    this.blinkDuration = s.blinkOpen ? 0 : 0.1;
    this.clickTimer = s.clickTimer;
    this.pounceTimer = s.pounceTimer;
    this.jumpProgress = s.jumpProgress ?? 0;
    this.jumpArcHeight = s.jumpArcHeight ?? 52;
    this.landSquashTimer = s.landSquashTimer ?? 0;
    this.inHome = Boolean(s.inHome);
    this.showHome = Boolean(s.showHome);
    this.homeStyle = s.homeStyle ?? this.settings.homeStyle ?? 'condo';
    this.homeX = s.homeX ?? this.homeX;
    this.homeY = s.homeY ?? this.homeY;
    this.dragMode = s.dragMode ?? null;
    this.dragMoved = Boolean(s.dragMoved);
    this.dragTilt = s.dragTilt ?? 0;
    this.dropReady = Boolean(s.dropReady);
    this.hoverCat = Boolean(s.hoverCat);
    this.hoverHome = Boolean(s.hoverHome);
    this.hoverMoveHandle = Boolean(s.hoverMoveHandle);
    this.homeBounce = s.homeBounce ?? 0;
    this.toyAngle = s.toyAngle ?? 0;
    this.landBounce = s.landBounce ?? 0;
    this.scrollAngle = s.scrollAngle;
    this.dizzyTimer = s.dizzyTimer;
    this.meowBubbleTimer = s.meowBubbleTimer;
    this.sleepBlend = s.sleepBlend;

    if (s.hoverKind === 'grab') this.canvas.style.cursor = 'grab';
    else if (s.hoverKind === 'move') this.canvas.style.cursor = 'move';
    else if (s.hoverKind === 'grabbing') this.canvas.style.cursor = 'grabbing';
    else this.canvas.style.cursor = 'default';

    if (payload.playAudio && s.soundEvent) {
      if (s.soundEvent === 'boop') this.sound.playBoop();
      else if (s.soundEvent === 'meow') this.sound.playMeow(true);
      else if (s.soundEvent === 'trill') this.sound.playTrill();
      else if (s.soundEvent === 'dizzy') this.sound.playDizzy();
    }

    if (payload.renderVisual && s.fxEvents) {
      for (const ev of s.fxEvents) {
        if (ev.kind === 'click') this.spawnClickFxAt(ev.x, ev.y);
        else if (ev.kind === 'heart') this.spawnHeartFxAt(ev.x, ev.y - 48 * this.settings.size);
        else if (ev.kind === 'dust') this.spawnDustFxAt(ev.x, ev.y, ev.facing);
        else if (ev.kind === 'zzz') this.spawnZzzFxAt(ev.x + 12 * this.settings.size, ev.y - 14 * this.settings.size);
      }
    }
  }

  public applySettings(next: Partial<CatSettings>): void {
    this.settings = { ...this.settings, ...next };
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);
    this.syncAtlasImage();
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
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    if (this.previewMode) {
      this.catX = this.width / 2;
      this.catY = this.height * 0.52;
    }
  }

  // ===== INPUT HANDLERS =====

  public onPointerMove(screenX: number, screenY: number): void {
    const dx = screenX - this.lastPointerX;
    const dy = screenY - this.lastPointerY;
    const dist = Math.hypot(dx, dy);

    this.pointerX = screenX;
    this.pointerY = screenY;

    if (dist > 2) {
      if (this.animState === 'sleep') {
        this.wakeUp();
      }
      this.idleTimer = 0;

      if (!this.previewMode && Math.abs(dx) > 15) {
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

      const speed = Math.hypot(this.velX, this.velY);
      if (!this.previewMode && speed > 500 && this.skidTimer <= 0) {
        const dot = (dx * this.velX + dy * this.velY) / (dist * speed);
        if (dot < -0.55) {
          this.triggerSkid();
        }
      }
    }

    this.lastPointerX = screenX;
    this.lastPointerY = screenY;

    if (!this.previewMode) {
      this.targetX = screenX;
      this.targetY = screenY;
    }
  }

  public onMouseDown(button: number): void {
    if (this.animState === 'sleep') {
      this.wakeUp();
    }
    this.idleTimer = 0;
    this.walkDemoTimer = 0;

    if (button === 2) {
      this.triggerPounce();
      return;
    }

    this.isMouseDown = true;
    const now = performance.now();
    if (now - this.lastClickTime < 280) {
      this.triggerPounce();
    } else {
      this.clickTimer = 0.34;
      if (this.previewMode) {
        this.swatSide = -1;
      } else {
        this.swatSide = this.pointerX <= this.catX ? -1 : 1;
      }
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
    this.walkDemoTimer = 0;
    this.scrollTimer = 0.55;
    if (Math.abs(deltaY) > 10) {
      this.sound.playTrill();
    }
  }

  public triggerWalkDemo(): void {
    this.previewSleeping = false;
    this.idleTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0;
    this.clickTimer = 0;
    this.walkDemoTimer = 2.2;
    this.walkCycle = 0;
    this.facing = -1;
  }

  public triggerClickDemo(): void {
    this.previewSleeping = false;
    this.idleTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0;
    this.walkDemoTimer = 0;
    this.clickTimer = 0.45;
    this.swatSide = -1;
    this.sound.playBoop();
    this.spawnClickFx();
  }

  public triggerMeowDemo(): void {
    this.previewSleeping = false;
    this.triggerPounce();
  }

  public triggerDizzy(): void {
    this.previewSleeping = false;
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 2.2;
    this.sound.playDizzy();
  }

  public triggerPounce(): void {
    this.previewSleeping = false;
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0;
    this.pounceTimer = 0.5;
    this.meowBubbleTimer = 1.3;
    this.sound.playMeow(true);
    this.spawnHeartFx();
    this.spawnClickFx();
  }

  public triggerScrollDemo(): void {
    this.previewSleeping = false;
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0.85;
    this.sound.playTrill();
  }

  public triggerSleepDemo(): void {
    this.previewSleeping = true;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0;
    this.clickTimer = 0;
    this.pounceTimer = 0;
    this.idleTimer = this.settings.sleepAfterSec + 1;
  }

  public triggerSkid(): void {
    this.skidTimer = 0.32;
    this.spawnDustFx();
  }

  private wakeUp(): void {
    this.idleTimer = 0;
    this.pounceTimer = 0.28;
    this.sound.playTrill();
  }

  // ===== PARTICLES =====

  private spawnClickFx(): void {
    const x = this.previewMode ? this.catX - 38 : this.pointerX;
    const y = this.previewMode ? this.catY + 34 : this.pointerY;
    this.spawnClickFxAt(x, y);
  }

  private spawnClickFxAt(x: number, y: number): void {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0, maxLife: 0.3, kind: 'ring' });
    const colors = ['#f5b82e', '#ff8fab', '#7cc7ff'];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 55 + Math.random() * 45;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 25,
        life: 0,
        maxLife: 0.42,
        kind: 'sparkle',
        color: colors[i % colors.length]
      });
    }
  }

  private spawnDustFx(): void {
    this.spawnDustFxAt(this.catX, this.catY, this.facing);
  }

  private spawnDustFxAt(cx: number, cy: number, facing: number): void {
    const size = this.settings.size || 1;
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 28 * size,
        y: cy + 32 * size + (Math.random() - 0.5) * 8,
        vx: -facing * (30 + Math.random() * 35),
        vy: -18 - Math.random() * 20,
        life: 0,
        maxLife: 0.44,
        kind: 'dust'
      });
    }
  }

  private spawnHeartFx(): void {
    this.spawnHeartFxAt(this.catX, this.catY - 48 * this.settings.size);
  }

  private spawnHeartFxAt(x: number, y: number): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vx: (Math.random() - 0.5) * 20,
      vy: -42,
      life: 0,
      maxLife: 0.85,
      kind: 'heart'
    });
  }

  private spawnZzzFx(): void {
    this.spawnZzzFxAt(this.catX + 12 * this.settings.size, this.catY - 14 * this.settings.size);
  }

  private spawnZzzFxAt(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 10,
      vy: -26,
      life: 0,
      maxLife: 1.45,
      kind: 'zzz'
    });
  }

  // ===== MAIN LOOP =====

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
      this.render(dt);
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
  }

  private step(dt: number): void {
    if (this.externalControl) {
      this.sound.tickPurr(dt, this.settings.visible && this.extPurrActive);
      return;
    }
    this.elapsed += dt;

    if (this.clickTimer > 0) this.clickTimer = Math.max(0, this.clickTimer - dt);
    if (this.pounceTimer > 0) this.pounceTimer = Math.max(0, this.pounceTimer - dt);
    if (this.landSquashTimer > 0) this.landSquashTimer = Math.max(0, this.landSquashTimer - dt);
    if (this.skidTimer > 0) this.skidTimer = Math.max(0, this.skidTimer - dt);
    if (this.walkDemoTimer > 0) this.walkDemoTimer = Math.max(0, this.walkDemoTimer - dt);
    if (this.scrollTimer > 0) {
      this.scrollTimer = Math.max(0, this.scrollTimer - dt);
      this.scrollAngle += dt * 11;
    } else {
      this.scrollAngle = 0;
    }
    if (this.dizzyTimer > 0) this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
    if (this.meowBubbleTimer > 0) this.meowBubbleTimer = Math.max(0, this.meowBubbleTimer - dt);

    if (this.previewMode) {
      this.catX = this.width / 2;
      this.catY = this.height * 0.50;
      this.velX = 0;
      this.velY = 0;
      if (this.dizzyTimer > 0) this.animState = 'dizzy';
      else if (this.scrollTimer > 0) this.animState = 'scroll';
      else if (this.walkDemoTimer > 0) this.animState = 'walk';
      else if (this.pounceTimer > 0) this.animState = 'pounce';
      else if (this.clickTimer > 0) this.animState = 'click';
      else if (this.previewSleeping) this.animState = 'sleep';
      else this.animState = 'idle';
    } else {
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

      const speedNow = Math.hypot(this.velX, this.velY);
      if (prevSpeed > 460 && desiredVx === 0 && desiredVy === 0 && this.skidTimer <= 0) {
        this.triggerSkid();
      }

      this.catX += this.velX * dt;
      this.catY += this.velY * dt;

      const pad = 40 * this.settings.size;
      this.catX = Math.max(pad, Math.min(this.width - pad, this.catX));
      this.catY = Math.max(pad, Math.min(this.height - pad, this.catY));

      if (Math.abs(this.velX) > 18) {
        this.facing = this.velX >= 0 ? 1 : -1;
      }

      if (this.dizzyTimer > 0) this.animState = 'dizzy';
      else if (this.pounceTimer > 0) this.animState = 'pounce';
      else if (this.clickTimer > 0) this.animState = 'click';
      else if (this.skidTimer > 0) this.animState = 'skid';
      else if (this.scrollTimer > 0) this.animState = 'scroll';
      else if (this.isMouseDown && speedNow > 25) this.animState = 'drag';
      else if (speedNow > 310) this.animState = 'run';
      else if (speedNow > 24) this.animState = 'walk';
      else if (this.idleTimer >= this.settings.sleepAfterSec) this.animState = 'sleep';
      else this.animState = 'idle';
    }

    const isWalkLike = this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag';
    const wasWalkLike = this.lastAnimState === 'walk' || this.lastAnimState === 'run' || this.lastAnimState === 'drag';
    if (isWalkLike && !wasWalkLike) {
      this.walkCycle = 0;
    }
    if (isWalkLike) {
      const speedNow = Math.hypot(this.velX, this.velY);
      const walkFps = this.previewMode
        ? 11.5
        : Math.max(9.5, Math.min(20.0, 9.0 + speedNow / 52));
      this.walkCycle += dt * walkFps;
    }
    this.lastAnimState = this.animState;

    const isSleep = this.animState === 'sleep';
    this.sleepBlend += ((isSleep ? 1 : 0) - this.sleepBlend) * Math.min(1, dt * 3.4);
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

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkDuration = 0.17;
      this.blinkTimer = 2.8 + Math.random() * 3.5;
    }
    if (this.blinkDuration > 0) {
      this.blinkDuration = Math.max(0, this.blinkDuration - dt);
    }
  }

  // ===== RENDERING =====

  private getAtlasSource(): CanvasImageSource | null {
    if (this.settings.breed === 'custom') {
      const base = this.tuxedoTemplate ?? this.activeAtlas;
      if (!base) return null;
      return getCustomTintedAtlas(
        base,
        this.settings.customBody,
        this.settings.customAccent,
        this.settings.customEye,
        'main'
      );
    }
    return this.activeAtlas;
  }

  private getWalkAtlasSource(): CanvasImageSource | null {
    if (this.settings.breed === 'custom') {
      const base = this.tuxedoWalkTemplate ?? this.activeWalkAtlas;
      if (!base) return null;
      return getCustomTintedAtlas(
        base,
        this.settings.customBody,
        this.settings.customAccent,
        this.settings.customEye,
        'walk'
      );
    }
    return this.activeWalkAtlas;
  }

  private pickPose(): AtlasPose {
    switch (this.animState) {
      case 'dizzy':
        return AtlasPose.Dizzy;
      case 'scroll':
        return AtlasPose.Scroll;
      case 'sleep':
        return AtlasPose.Sleep;
      case 'click':
      case 'jump':
      case 'held':
        return AtlasPose.Click;
      case 'walk':
      case 'run':
      case 'drag':
      case 'skid':
        return Math.floor(this.walkCycle) % 2 === 0 ? AtlasPose.WalkA : AtlasPose.WalkB;
      case 'pounce':
        return this.pounceTimer > 0.25 ? AtlasPose.Click : AtlasPose.Sit;
      case 'idle':
      default:
        return this.blinkDuration > 0 ? AtlasPose.Blink : AtlasPose.Sit;
    }
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (!this.settings.visible) {
      ctx.restore();
      return;
    }

    const basePx = this.previewMode ? Math.min(this.width, this.height) * 0.62 : 96;
    const drawSize = basePx * (this.previewMode ? 1.0 : this.settings.size);
    const fxScale = drawSize / 96;

    if (this.externalControl && !this.extRenderVisual) {
      this.updateAndDrawParticles(ctx, dt, fxScale);
      ctx.restore();
      return;
    }

    const drawDesktopHome = this.showHome && !this.previewMode;
    const homeState = drawDesktopHome
      ? {
          style: this.homeStyle,
          cx: this.homeX,
          cy: this.homeY,
          scale: DESKTOP_HOME_SCALE,
          bounce: this.homeBounce,
          toyAngle: this.toyAngle,
          showDropTarget: this.dragMode === 'cat' && this.dragMoved,
          dropReady: this.dropReady,
          hoverAny: this.hoverHome || this.hoverCat || this.hoverMoveHandle,
          hoverMoveHandle: this.hoverMoveHandle,
          draggingHome: this.dragMode === 'home',
          inHome: this.inHome,
          viewportW: this.width
        }
      : null;

    if (homeState) {
      drawHomeBack(ctx, homeState);
      if (!this.inHome) {
        drawHomeFront(ctx, homeState);
      }
    }

    // 1. Draw pointer indicator (dot or paw print)
    if (this.settings.pointerStyle !== 'none') {
      if (this.previewMode) {
        this.drawPointerMarker(
          ctx,
          this.catX - drawSize * 0.34,
          this.catY + drawSize * 0.42,
          this.settings.pointerStyle,
          1.15
        );
      } else if (this.settings.mode === 'follow') {
        this.drawPointerMarker(ctx, this.pointerX, this.pointerY, this.settings.pointerStyle, 1.0);
      }
    }

    const isJumpAir = this.animState === 'jump' && this.jumpProgress >= 0.15 && this.jumpProgress < 0.86;
    const wantsWalkSheet =
      this.animState === 'walk' ||
      this.animState === 'run' ||
      this.animState === 'drag' ||
      this.animState === 'skid' ||
      isJumpAir;
    const walkSource = wantsWalkSheet ? this.getWalkAtlasSource() : null;
    const drawSource = walkSource ?? this.getAtlasSource();

    if (drawSource) {
      let sx = 0;
      let sy = 0;
      if (walkSource) {
        const frameIdx =
          this.animState === 'skid' || isJumpAir
            ? 0
            : Math.floor(this.walkCycle) % WALK_FRAME_COUNT;
        sx = frameIdx * ATLAS_CELL_SIZE;
        sy = 0;
      } else {
        const pose = this.pickPose();
        sx = (pose % 4) * ATLAS_CELL_SIZE;
        sy = Math.floor(pose / 4) * ATLAS_CELL_SIZE;
      }

      // Subtle sprint lean only (8-frame art already contains smooth body bob & tail wave)
      let hopY = 0;
      let rot = 0;
      let scaleX = 1;
      let scaleY = 1;
      let flipX = 1;

      if (this.inHome && drawDesktopHome) {
        const br = Math.sin(this.elapsed * 1.9) * 0.024;
        const bSq = this.homeBounce > 0 ? Math.sin(this.homeBounce * Math.PI) * 0.12 : 0;
        scaleX = 1 + br + bSq;
        scaleY = 1 - br * 0.8 - bSq * 0.9;
        hopY = -bSq * 22 * DESKTOP_HOME_SCALE;
        flipX = 1;
      } else if (this.animState === 'held') {
        scaleX = 0.93;
        scaleY = 1.09;
        rot = this.dragTilt + Math.sin(this.elapsed * 9) * 0.035;
        hopY = -12 * fxScale;
        flipX = this.facing === 1 ? -1 : 1;
      } else if (this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag') {
        const phase = (this.walkCycle / WALK_FRAME_COUNT) * Math.PI * 2;
        const passingPeak = this.animState === 'run' ? Math.abs(Math.sin(phase)) : 0;
        hopY = -passingPeak * 1.4 * fxScale;
        rot = this.animState === 'run' ? Math.sin(phase) * 0.015 : 0;
        // Walk cells face LEFT (-1); flip horizontally when moving RIGHT (+1)
        flipX = this.facing === 1 ? -1 : 1;
      } else if (this.animState === 'jump') {
        const p = Math.max(0, Math.min(1, this.jumpProgress));
        flipX = this.facing === 1 ? -1 : 1;
        if (p < 0.15) {
          const c = Math.sin((p / 0.15) * Math.PI * 0.5);
          scaleX = 1 + 0.13 * c;
          scaleY = 1 - 0.15 * c;
          hopY = 3 * c * fxScale;
        } else if (p < 0.86) {
          const airU = (p - 0.15) / 0.71;
          const arcVal = Math.sin(airU * Math.PI);
          hopY = -arcVal * this.jumpArcHeight * fxScale;
          rot = -this.facing * 0.28 * Math.cos(airU * Math.PI);
          scaleX = 1 + 0.08 * arcVal;
          scaleY = 1 - 0.05 * arcVal;
        } else {
          const lU = (p - 0.86) / 0.14;
          const sq = Math.sin(lU * Math.PI);
          scaleX = 1 + 0.14 * sq;
          scaleY = 1 - 0.14 * sq;
          hopY = 2 * sq * fxScale;
        }
      } else if (this.animState === 'skid') {
        rot = this.facing * -0.10;
        flipX = this.facing === 1 ? -1 : 1;
      } else if (this.animState === 'pounce') {
        const arc = Math.sin((1 - this.pounceTimer / 0.5) * Math.PI);
        hopY = -arc * 24 * fxScale;
        scaleY = 1 + arc * 0.08;
        scaleX = 1 - arc * 0.05;
      } else if (this.animState === 'click') {
        const swat = Math.sin((1 - this.clickTimer / 0.34) * Math.PI);
        scaleY = 1 + swat * 0.05;
        scaleX = 1 - swat * 0.03;
        // Click cell in atlas swats LEFT (-1); flip if swatting RIGHT (+1)
        flipX = this.swatSide === 1 ? -1 : 1;
      } else if (this.animState === 'scroll') {
        rot = this.scrollAngle * (this.facing === 1 ? 1 : -1);
      } else if (this.animState === 'dizzy') {
        rot = Math.sin(this.elapsed * 11) * 0.09;
      } else if (this.animState === 'sleep') {
        const br = Math.sin(this.elapsed * 1.9) * 0.025;
        scaleX = 1 + br;
        scaleY = 1 - br * 0.8;
      } else {
        // Gentle idle breathing + subtle curious tilt toward cursor
        const br = Math.sin(this.elapsed * 2.8) * 0.018;
        scaleX = 1 - br * 0.5;
        scaleY = 1 + br;
        if (!this.previewMode) {
          const lookDx = Math.max(-1, Math.min(1, (this.pointerX - this.catX) / 180));
          rot = lookDx * 0.035;
        }
      }

      if (!this.inHome && this.animState !== 'jump' && this.animState !== 'held') {
        if (this.landSquashTimer > 0) {
          const u = Math.min(1, this.landSquashTimer / 0.14);
          const sq = Math.sin(u * Math.PI);
          scaleX *= 1 + 0.07 * sq;
          scaleY *= 1 - 0.07 * sq;
        }
        if (this.landBounce > 0) {
          const sq = Math.sin(this.landBounce * Math.PI);
          scaleX *= 1 + 0.12 * sq;
          scaleY *= 1 - 0.12 * sq;
        }
      }

      // Soft ground contact shadow (skip duplicate shadow on golden rug or inside home cushion)
      if (!this.previewMode && !(this.inHome && drawDesktopHome)) {
        ctx.save();
        const shY = this.catY + drawSize * 0.42;
        const shScale = this.animState === 'held'
          ? 0.62
          : Math.max(0.42, 1 + hopY / (72 * fxScale));
        const shAlpha = this.animState === 'held'
          ? 0.14
          : Math.max(0.11, 0.26 + hopY / (190 * fxScale));
        const grad = ctx.createRadialGradient(this.catX, shY, 2, this.catX, shY, drawSize * 0.34 * shScale);
        grad.addColorStop(0, `rgba(15, 18, 28, ${shAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(15, 18, 28, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(this.catX, shY, drawSize * 0.34 * shScale, drawSize * 0.11 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Hover highlight ring when free cat can be grabbed
      if (this.hoverCat && !this.dragMode && !this.inHome && !this.previewMode) {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(this.catX, this.catY - 6 * fxScale, 38 * fxScale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Draw crisp HD Soft-Matte Vinyl sprite
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (this.inHome && drawDesktopHome) {
        const homeMeta = getHomeMeta(this.homeStyle);
        const catInSize = homeMeta.drawSize * DESKTOP_HOME_SCALE;
        const bedFloorY = this.catY + hopY + 9 * DESKTOP_HOME_SCALE;
        ctx.translate(this.catX, bedFloorY);
        ctx.scale(flipX * scaleX, scaleY);
        ctx.drawImage(
          drawSource,
          sx,
          sy,
          ATLAS_CELL_SIZE,
          ATLAS_CELL_SIZE,
          -catInSize / 2,
          -catInSize * 0.92,
          catInSize,
          catInSize
        );
      } else if (this.animState === 'scroll') {
        // Rotate scroll ball around its visual center
        ctx.translate(this.catX, this.catY + drawSize * 0.06);
        ctx.rotate(rot);
        ctx.scale(flipX * scaleX, scaleY);
        ctx.drawImage(drawSource, sx, sy, ATLAS_CELL_SIZE, ATLAS_CELL_SIZE, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      } else {
        // Pivot near feet baseline so breathing & bounces stay grounded
        const footY = this.catY + hopY + drawSize * 0.44;
        ctx.translate(this.catX, footY);
        ctx.rotate(rot);
        ctx.scale(flipX * scaleX, scaleY);
        ctx.drawImage(
          drawSource,
          sx,
          sy,
          ATLAS_CELL_SIZE,
          ATLAS_CELL_SIZE,
          -drawSize / 2,
          -drawSize * 0.95,
          drawSize,
          drawSize
        );
      }
      ctx.restore();

      // Front rim / blanket / cardboard panel overlaps sleeping cat inside home!
      if (homeState && this.inHome) {
        drawHomeFront(ctx, homeState);
      }

      // 4-point golden dizzy stars (matching Soft-Matte Vinyl mockup!)
      if (this.animState === 'dizzy') {
        this.drawDizzySparkles(ctx, this.catX, this.catY - drawSize * 0.15, fxScale);
      }

      // Crisp comic MEOW! speech bubble (matching Soft-Matte Vinyl mockup!)
      if (this.meowBubbleTimer > 0) {
        this.drawMeowBubble(
          ctx,
          this.catX - drawSize * 0.38,
          this.catY + hopY - drawSize * 0.44,
          fxScale
        );
      }
    }

    this.updateAndDrawParticles(ctx, dt, fxScale);
    ctx.restore();
  }

  private drawPointerMarker(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    style: 'dot' | 'paw',
    scale = 1
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (style === 'dot') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16181f';
      ctx.beginPath();
      ctx.arc(0, 0, 4.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const drawPaw = (rScale: number) => {
        ctx.beginPath();
        ctx.ellipse(0, 2.8, 5.6 * rScale, 4.4 * rScale, 0, 0, Math.PI * 2);
        ctx.fill();
        const toes: Array<[number, number]> = [[-5.6, -3.2], [-1.9, -5.8], [1.9, -5.8], [5.6, -3.2]];
        for (const [tx, ty] of toes) {
          ctx.beginPath();
          ctx.ellipse(tx, ty, 2.1 * rScale, 2.7 * rScale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      ctx.fillStyle = '#ffffff';
      drawPaw(1.38);
      ctx.fillStyle = '#16181f';
      drawPaw(0.96);
    }
    ctx.restore();
  }

  private drawDizzySparkles(ctx: CanvasRenderingContext2D, cx: number, cy: number, unit: number): void {
    const drawFourPointStar = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = this.elapsed * 3.8 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * 28 * unit;
      const sy = cy + Math.sin(a) * 10 * unit;
      const pulse = 0.8 + 0.25 * Math.sin(this.elapsed * 8 + i * 2);
      ctx.fillStyle = '#f6c23e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      drawFourPointStar(sx, sy, 6.2 * unit * pulse);
    }
    ctx.restore();
  }

  private drawMeowBubble(ctx: CanvasRenderingContext2D, cx: number, cy: number, unit: number): void {
    const t = Math.min(1, this.meowBubbleTimer / 0.22);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1e26';
    ctx.lineWidth = 1.8 * Math.max(0.85, unit * 0.75);
    const bw = 54 * unit;
    const bh = 25 * unit;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    ctx.fill();
    ctx.stroke();

    // Little tail pointing toward cat's mouth
    ctx.beginPath();
    ctx.moveTo(bw * 0.22, bh * 0.42);
    ctx.lineTo(bw * 0.42, bh * 0.72);
    ctx.lineTo(bw * 0.06, bh * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1c1e26';
    ctx.font = `800 ${Math.max(10, Math.round(10.5 * unit))}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEOW!', 0, 0);
    ctx.restore();
  }

  private updateAndDrawParticles(ctx: CanvasRenderingContext2D, dt: number, unit: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      ctx.save();
      if (p.kind === 'ring') {
        ctx.strokeStyle = `rgba(240, 185, 61, ${(1 - t) * 0.75})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (8 + t * 24) * unit, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'sparkle') {
        p.vy += 140 * dt;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color ?? '#f5b82e';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.6 * (1 - t * 0.5) * unit, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, (4 + t * 7) * unit, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.globalAlpha = 1 - t * t;
        ctx.font = `${Math.max(13, Math.round(16 * unit))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('💗', p.x, p.y);
      } else if (p.kind === 'zzz') {
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.font = `800 ${Math.max(11, Math.round((11 + t * 8) * unit))}px "Segoe UI", sans-serif`;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        const zx = p.x + Math.sin(t * 5) * 4;
        ctx.strokeText('Z', zx, p.y);
        ctx.fillStyle = '#5a6376';
        ctx.fillText('Z', zx, p.y);
      }
      ctx.restore();
    }
  }
}
