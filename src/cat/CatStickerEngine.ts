import {
  CatAnimState,
  CatPalette,
  CatSettings,
  DEFAULT_SETTINGS
} from '../types';
import { getPaletteForSettings } from './breeds';
import { CatSoundEngine } from './sound';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'dust' | 'sparkle' | 'zzz' | 'heart' | 'ring' | 'meow';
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
  private palette: CatPalette;
  private sound = new CatSoundEngine();

  // Offscreen buffers for razor-sharp white sticker outline with zero internal seams
  private catBuf: HTMLCanvasElement;
  private catCtx: CanvasRenderingContext2D;
  private outBuf: HTMLCanvasElement;
  private outCtx: CanvasRenderingContext2D;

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
  private facing = 1; // 1 = right, -1 = left
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerX = 0;
  private pointerY = 0;
  private animState: CatAnimState = 'idle';

  // Timers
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
  private scrollTimer = 0;
  private scrollAngle = 0;
  private dizzyTimer = 0;
  private meowBubbleTimer = 0;
  private sleepBlend = 0;
  private zzzSpawnTimer = 0;
  private isMouseDown = false;
  private walkCycle = 0;
  private lastClickTime = 0;
  private shakeHistory: ShakeSample[] = [];
  private lastShakeDir = 0;

  private particles: Particle[] = [];
  private rafId = 0;
  private lastFrameMs = 0;
  private running = false;
  private disposed = false;

  constructor(options: CatStickerOptions) {
    this.canvas = options.canvas;
    this.ctx = this.canvas.getContext('2d')!;
    this.previewMode = Boolean(options.previewMode);
    this.settings = { ...DEFAULT_SETTINGS, ...(options.initialSettings ?? {}) };
    this.palette = getPaletteForSettings(this.settings);
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);

    this.catBuf = document.createElement('canvas');
    this.catBuf.width = 320;
    this.catBuf.height = 320;
    this.catCtx = this.catBuf.getContext('2d')!;

    this.outBuf = document.createElement('canvas');
    this.outBuf.width = 320;
    this.outBuf.height = 320;
    this.outCtx = this.outBuf.getContext('2d')!;

    this.resize(
      this.canvas.clientWidth || window.innerWidth,
      this.canvas.clientHeight || window.innerHeight
    );

    this.catX = this.width / 2;
    this.catY = this.height / 2;
    this.targetX = this.catX;
    this.targetY = this.catY;
    this.pointerX = this.catX;
    this.pointerY = this.catY;
    this.lastPointerX = this.catX;
    this.lastPointerY = this.catY;
  }

  public applySettings(next: Partial<CatSettings>): void {
    this.settings = { ...this.settings, ...next };
    this.palette = getPaletteForSettings(this.settings);
    this.sound.setConfig(this.settings.soundEnabled, this.settings.soundVolume);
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
      this.catY = this.height * 0.56;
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

    if (button === 2) {
      this.triggerPounce();
      return;
    }

    this.isMouseDown = true;
    const now = performance.now();
    if (now - this.lastClickTime < 280) {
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
    this.scrollTimer = 0.48;
    if (Math.abs(deltaY) > 10) {
      this.sound.playTrill();
    }
  }

  public triggerMeowDemo(): void {
    this.triggerPounce();
  }

  public triggerDizzy(): void {
    this.idleTimer = 0;
    this.dizzyTimer = 2.1;
    this.sound.playDizzy();
  }

  public triggerPounce(): void {
    this.idleTimer = 0;
    this.pounceTimer = 0.48;
    this.meowBubbleTimer = 1.15;
    this.sound.playMeow(true);
    this.spawnHeartFx();
    this.spawnClickFx();
  }

  public triggerScrollDemo(): void {
    this.idleTimer = 0;
    this.scrollTimer = 0.65;
    this.sound.playTrill();
  }

  public triggerSleepDemo(): void {
    this.idleTimer = this.settings.sleepAfterSec + 1;
  }

  public triggerSkid(): void {
    this.skidTimer = 0.34;
    this.spawnDustFx();
  }

  private wakeUp(): void {
    this.idleTimer = 0;
    this.pounceTimer = 0.26;
    this.sound.playTrill();
  }

  // ===== PARTICLES =====

  private spawnClickFx(): void {
    const x = this.previewMode ? this.catX : this.pointerX;
    const y = this.previewMode ? this.catY + 12 : this.pointerY;
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0, maxLife: 0.3, kind: 'ring' });
    const colors = ['#ffd166', '#ff8fab', '#7cc7ff'];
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
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: this.catX + (Math.random() - 0.5) * 28,
        y: this.catY + 18 + (Math.random() - 0.5) * 8,
        vx: -this.facing * (30 + Math.random() * 35),
        vy: -18 - Math.random() * 20,
        life: 0,
        maxLife: 0.44,
        kind: 'dust'
      });
    }
  }

  private spawnHeartFx(): void {
    this.particles.push({
      x: this.catX + (Math.random() - 0.5) * 16,
      y: this.catY - 44 * this.settings.size,
      vx: (Math.random() - 0.5) * 20,
      vy: -42,
      life: 0,
      maxLife: 0.85,
      kind: 'heart'
    });
  }

  private spawnZzzFx(): void {
    this.particles.push({
      x: this.catX + 18 * this.settings.size,
      y: this.catY - 22 * this.settings.size,
      vx: 12,
      vy: -28,
      life: 0,
      maxLife: 1.4,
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
    this.elapsed += dt;

    if (this.clickTimer > 0) this.clickTimer = Math.max(0, this.clickTimer - dt);
    if (this.pounceTimer > 0) this.pounceTimer = Math.max(0, this.pounceTimer - dt);
    if (this.skidTimer > 0) this.skidTimer = Math.max(0, this.skidTimer - dt);
    if (this.scrollTimer > 0) {
      this.scrollTimer = Math.max(0, this.scrollTimer - dt);
      this.scrollAngle += dt * 15;
    } else {
      this.scrollAngle = 0;
    }
    if (this.dizzyTimer > 0) this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
    if (this.meowBubbleTimer > 0) this.meowBubbleTimer = Math.max(0, this.meowBubbleTimer - dt);

    if (this.previewMode) {
      this.catX = this.width / 2;
      this.catY = this.height * 0.58;
      this.velX = 0;
      this.velY = 0;
      this.idleTimer += dt;
      if (this.dizzyTimer > 0) this.animState = 'dizzy';
      else if (this.scrollTimer > 0) this.animState = 'scroll';
      else if (this.pounceTimer > 0) this.animState = 'pounce';
      else if (this.clickTimer > 0) this.animState = 'click';
      else if (this.idleTimer >= this.settings.sleepAfterSec) this.animState = 'sleep';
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

      const pad = 34 * this.settings.size;
      this.catX = Math.max(pad, Math.min(this.width - pad, this.catX));
      this.catY = Math.max(pad, Math.min(this.height - pad, this.catY));

      if (Math.abs(this.velX) > 22) {
        this.facing = this.velX >= 0 ? 1 : -1;
      } else if (Math.abs(dx) > 12) {
        this.facing = dx >= 0 ? 1 : -1;
      }

      if (this.dizzyTimer > 0) this.animState = 'dizzy';
      else if (this.pounceTimer > 0) this.animState = 'pounce';
      else if (this.clickTimer > 0) this.animState = 'click';
      else if (this.skidTimer > 0) this.animState = 'skid';
      else if (this.scrollTimer > 0) this.animState = 'scroll';
      else if (this.isMouseDown && speedNow > 25) this.animState = 'drag';
      else if (speedNow > 310) this.animState = 'run';
      else if (speedNow > 26) this.animState = 'walk';
      else if (this.idleTimer >= this.settings.sleepAfterSec) this.animState = 'sleep';
      else this.animState = 'idle';
    }

    if (this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag') {
      this.walkCycle += dt * (this.animState === 'run' ? 16 : 11);
    }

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
      this.blinkPhase = 1;
      this.blinkTimer = 2.6 + Math.random() * 3.4;
    }
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt * 6.5);
    }

    this.earTwitchTimer -= dt;
    if (this.earTwitchTimer <= 0 && !isSleep) {
      this.earTwitchPhase = 1;
      this.earTwitchSide = Math.random() > 0.5 ? 1 : -1;
      this.earTwitchTimer = 2.4 + Math.random() * 4.2;
    }
    if (this.earTwitchPhase > 0) {
      this.earTwitchPhase = Math.max(0, this.earTwitchPhase - dt * 7);
    }
  }

  // ===== RENDERING =====

  private render(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (!this.settings.visible) {
      ctx.restore();
      return;
    }

    const unit = (this.previewMode ? Math.min(this.width, this.height) * 0.0052 : 1.0) * this.settings.size;

    // 1. Draw pointer indicator (dot or paw print) at cursor spot when in follow mode
    if (!this.previewMode && this.settings.mode === 'follow' && this.settings.pointerStyle !== 'none') {
      this.drawPointerMarker(ctx, this.pointerX, this.pointerY, this.settings.pointerStyle);
    }

    // 2. Render cat into offscreen buffer at crisp internal resolution
    const bufSize = 320;
    const c = this.catCtx;
    c.clearRect(0, 0, bufSize, bufSize);
    c.save();
    c.translate(bufSize / 2, bufSize * 0.62);
    c.scale(2.2, 2.2);

    this.drawCatIllustration(c);
    c.restore();

    // 3. Create solid white silhouette in outBuf for crisp sticker outline
    const oc = this.outCtx;
    oc.globalCompositeOperation = 'source-over';
    oc.clearRect(0, 0, bufSize, bufSize);
    oc.drawImage(this.catBuf, 0, 0);
    oc.globalCompositeOperation = 'source-in';
    oc.fillStyle = '#ffffff';
    oc.fillRect(0, 0, bufSize, bufSize);
    oc.globalCompositeOperation = 'source-over';

    // 4. Soft ground shadow on main canvas
    const drawSize = (bufSize / 2.2) * unit;
    const hopY = this.animState === 'pounce'
      ? -Math.sin((1 - this.pounceTimer / 0.48) * Math.PI) * 26 * unit
      : (this.animState === 'walk' || this.animState === 'run')
        ? -Math.abs(Math.sin(this.walkCycle)) * (this.animState === 'run' ? 8 : 4) * unit
        : 0;

    ctx.save();
    const shScale = Math.max(0.65, 1 + hopY / (60 * unit));
    const shY = this.catY + 22 * unit;
    const grad = ctx.createRadialGradient(this.catX, shY, 2, this.catX, shY, 30 * unit * shScale);
    grad.addColorStop(0, 'rgba(15, 18, 28, 0.28)');
    grad.addColorStop(1, 'rgba(15, 18, 28, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(this.catX, shY, 30 * unit * shScale, 11 * unit * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Stamp crisp white sticker outline + draw cat on top
    const dx = this.catX - drawSize * 0.5;
    const dy = this.catY + hopY - drawSize * 0.62;
    const outlineR = Math.max(2.0, 2.8 * unit);
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.drawImage(
        this.outBuf,
        dx + Math.cos(a) * outlineR,
        dy + Math.sin(a) * outlineR,
        drawSize,
        drawSize
      );
    }
    ctx.drawImage(this.catBuf, dx, dy, drawSize, drawSize);

    // 6. Dizzy orbiting stars + MEOW! comic bubble
    if (this.animState === 'dizzy') {
      this.drawDizzyStars(ctx, this.catX, this.catY - 26 * unit, unit);
    }
    if (this.meowBubbleTimer > 0) {
      this.drawMeowBubble(ctx, this.catX, this.catY + hopY - 56 * unit, unit);
    }

    // 7. Particles
    this.updateAndDrawParticles(ctx, dt, unit);

    ctx.restore();
  }

  private drawPointerMarker(ctx: CanvasRenderingContext2D, x: number, y: number, style: 'dot' | 'paw'): void {
    ctx.save();
    if (style === 'dot') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181a22';
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.translate(x, y);
      ctx.fillStyle = '#ffffff';
      const drawPaw = (rScale: number) => {
        ctx.beginPath();
        ctx.ellipse(0, 2.5, 5.2 * rScale, 4.2 * rScale, 0, 0, Math.PI * 2);
        ctx.fill();
        const toes: Array<[number, number]> = [[-5.2, -3.2], [-1.8, -5.4], [1.8, -5.4], [5.2, -3.2]];
        for (const [tx, ty] of toes) {
          ctx.beginPath();
          ctx.ellipse(tx, ty, 2.0 * rScale, 2.5 * rScale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawPaw(1.35);
      ctx.fillStyle = '#181a22';
      drawPaw(0.95);
    }
    ctx.restore();
  }

  // ===== 2.5D ILLUSTRATED STICKER CAT POSES =====

  private drawCatIllustration(c: CanvasRenderingContext2D): void {
    if (this.animState === 'scroll') {
      this.drawScrollBallPose(c);
    } else if (this.animState === 'dizzy') {
      this.drawDizzyBackPose(c);
    } else if (this.animState === 'sleep' || this.sleepBlend > 0.5) {
      this.drawSleepPose(c);
    } else if (this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag') {
      this.drawWalkPose(c);
    } else {
      this.drawSitPose(c);
    }
  }

  /** Signature graceful seated pose from catcursor.space */
  private drawSitPose(c: CanvasRenderingContext2D): void {
    const p = this.palette;
    const breath = Math.sin(this.elapsed * 3.0) * 0.025;
    const lookX = this.previewMode
      ? Math.sin(this.elapsed * 0.8) * 3.5
      : Math.max(-4.5, Math.min(4.5, (this.targetX - this.catX) * 0.035));
    const lookY = this.previewMode
      ? Math.cos(this.elapsed * 1.1) * 1.8
      : Math.max(-2.8, Math.min(2.8, (this.targetY - this.catY) * 0.03));

    const swat = this.animState === 'click' ? Math.sin((1 - this.clickTimer / 0.28) * Math.PI) : 0;

    c.save();
    c.scale(1 - breath * 0.4, 1 + breath);

    // 1. Slender resting tail curled out to the side
    const tailWag = Math.sin(this.elapsed * 2.4) * 3.2;
    const tailDir = this.facing;
    c.save();
    c.strokeStyle = p.tailTip ?? (p.pattern === 'siamese' || p.pattern === 'calicoWhite' ? p.accent : p.body);
    c.lineWidth = 5.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(tailDir * 11, 14);
    c.quadraticCurveTo(tailDir * 28, 17 + tailWag * 0.5, tailDir * 36, 11 + tailWag);
    c.stroke();
    // Base segment in body color if tailTip differs
    if (p.tailTip || p.pattern === 'siamese' || p.pattern === 'calicoWhite') {
      c.strokeStyle = p.body;
      c.beginPath();
      c.moveTo(tailDir * 11, 14);
      c.quadraticCurveTo(tailDir * 20, 16 + tailWag * 0.25, tailDir * 25, 15 + tailWag * 0.5);
      c.stroke();
    }
    c.restore();

    // 2. Seated pear-shaped body (sleek & graceful!)
    c.save();
    c.beginPath();
    c.moveTo(-13, -10);
    c.bezierCurveTo(-15, 2, -17, 13, -14, 18);
    c.quadraticCurveTo(0, 21, 14, 18);
    c.bezierCurveTo(17, 13, 15, 2, 13, -10);
    c.closePath();
    c.fillStyle = p.body;
    c.fill();

    c.save();
    c.clip();
    this.drawTorsoCoat(c, p, 'sit');
    // Soft 2.5D studio rim highlight on upper-left shoulder
    const bodyGrad = c.createLinearGradient(-16, -12, 16, 18);
    bodyGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
    bodyGrad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    bodyGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
    c.fillStyle = bodyGrad;
    c.fillRect(-20, -16, 40, 42);
    c.restore();
    c.restore();

    // 3. Cute front paws tucked neatly (or swatting on click!)
    const pawColor = p.paw ?? (p.pattern === 'tuxedo' || p.pattern === 'siamese' ? p.secondary : p.body);
    const drawFrontPaw = (px: number, py: number, liftY: number, reachX: number) => {
      c.save();
      c.translate(px + reachX, py - liftY);
      c.fillStyle = pawColor;
      c.beginPath();
      c.ellipse(0, 0, 4.4, 3.2, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    const lSwat = this.clickPawToggle > 0 ? swat : 0;
    const rSwat = this.clickPawToggle < 0 ? swat : 0;
    drawFrontPaw(-6.5, 17.5, lSwat * 11, -lSwat * 7);
    drawFrontPaw(6.5, 17.5, rSwat * 11, rSwat * 7);

    // 4. Collar & bell (if enabled)
    if (this.settings.showCollar) {
      this.drawCollar2D(c, p, 0, -9.5, 12.5);
    }

    // 5. Sleek expressive Head + Ears + Big Glowing Eyes
    c.save();
    c.translate(lookX * 0.45, -20 + lookY * 0.35 - swat * 2);
    c.rotate(lookX * 0.025);
    this.drawCatHead2D(c, p, lookX, lookY);
    c.restore();

    c.restore();
  }

  /** Trotting / Running 3/4 side profile pose with happy upright tail */
  private drawWalkPose(c: CanvasRenderingContext2D): void {
    const p = this.palette;
    const dir = this.facing;
    const bounce = Math.abs(Math.sin(this.walkCycle)) * (this.animState === 'run' ? 4.2 : 2.2);
    const legA = Math.sin(this.walkCycle) * 7;
    const legB = -legA;
    const pawCol = p.paw ?? (p.pattern === 'tuxedo' || p.pattern === 'siamese' ? p.secondary : p.body);

    c.save();
    c.scale(dir, 1);
    c.translate(0, -bounce);

    // 1. Happy upright S-curved tail
    const tailSway = Math.sin(this.elapsed * 7) * 3;
    c.save();
    c.strokeStyle = p.tailTip ?? (p.pattern === 'siamese' || p.pattern === 'calicoWhite' ? p.accent : p.body);
    c.lineWidth = 5.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-16, 2);
    c.bezierCurveTo(-28, -4, -27, -20, -21 + tailSway * 0.5, -26);
    c.stroke();
    c.restore();

    // 2. Far legs
    const drawLeg = (lx: number, offset: number, back: boolean) => {
      c.save();
      c.translate(lx + offset * 0.6, 10);
      c.rotate((-offset * 0.055));
      c.fillStyle = back ? shadeHex(p.body, -14) : p.body;
      c.beginPath();
      c.roundRect(-3.4, -2, 6.8, 12, 3.4);
      c.fill();
      c.fillStyle = back ? shadeHex(pawCol, -12) : pawCol;
      c.beginPath();
      c.ellipse(1, 9.5, 4.2, 2.8, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    drawLeg(-11, legB, true);
    drawLeg(9, legA, true);

    // 3. Sleek elongated walking torso
    c.save();
    c.beginPath();
    c.ellipse(-1, 3, 18, 11.5, -0.06, 0, Math.PI * 2);
    c.fillStyle = p.body;
    c.fill();
    c.save();
    c.clip();
    this.drawTorsoCoat(c, p, 'walk');
    const g = c.createLinearGradient(-18, -10, 18, 14);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.16)');
    c.fillStyle = g;
    c.fillRect(-24, -14, 48, 32);
    c.restore();
    c.restore();

    // 4. Near legs
    drawLeg(-9, legA, false);
    drawLeg(11, legB, false);

    // 5. Collar
    if (this.settings.showCollar) {
      this.drawCollar2D(c, p, 10, -4, 9.5);
    }

    // 6. Head turned forward toward movement
    c.save();
    c.translate(14, -11);
    c.rotate(Math.sin(this.walkCycle) * 0.04);
    this.drawCatHead2D(c, p, 3.2, 0.5);
    c.restore();

    c.restore();
  }

  /** Curled into an adorable rolling furball when scrolling */
  private drawScrollBallPose(c: CanvasRenderingContext2D): void {
    const p = this.palette;
    c.save();
    c.translate(0, 4);
    c.rotate(this.scrollAngle * this.facing);

    // Outer furball
    c.beginPath();
    c.arc(0, 0, 19, 0, Math.PI * 2);
    c.fillStyle = p.body;
    c.fill();

    c.save();
    c.clip();
    this.drawTorsoCoat(c, p, 'sit');
    const g = c.createRadialGradient(-6, -7, 2, 0, 0, 21);
    g.addColorStop(0, 'rgba(255,255,255,0.2)');
    g.addColorStop(0.6, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    c.fillStyle = g;
    c.fillRect(-22, -22, 44, 44);
    c.restore();

    // Little tucked ear nubs & happy closed eyes
    c.fillStyle = p.body;
    c.beginPath();
    c.moveTo(-11, -13); c.lineTo(-7, -23); c.lineTo(-2, -16); c.closePath();
    c.moveTo(11, -13); c.lineTo(7, -23); c.lineTo(2, -16); c.closePath();
    c.fill();

    c.strokeStyle = isDarkColor(p.body) ? '#f7ba32' : '#1b1d24';
    c.lineWidth = 2.0;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(-6, -2, 3.2, Math.PI + 0.3, -0.3);
    c.stroke();
    c.beginPath();
    c.arc(6, -2, 3.2, Math.PI + 0.3, -0.3);
    c.stroke();
    c.restore();
  }

  /** Flipped upside-down on its back with 4 paws up when shaken dizzy! */
  private drawDizzyBackPose(c: CanvasRenderingContext2D): void {
    const p = this.palette;
    const wobble = Math.sin(this.elapsed * 14) * 0.1;
    const pawCol = p.paw ?? (p.pattern === 'tuxedo' || p.pattern === 'siamese' ? p.secondary : p.body);

    c.save();
    c.translate(0, 8);
    c.rotate(wobble);

    // Tail sprawled out
    c.strokeStyle = p.tailTip ?? p.body;
    c.lineWidth = 5.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-17, 5);
    c.quadraticCurveTo(-28, 9, -34, 3);
    c.stroke();

    // Lying body
    c.beginPath();
    c.ellipse(0, 2, 20, 11.5, 0, 0, Math.PI * 2);
    c.fillStyle = p.body;
    c.fill();
    c.save();
    c.clip();
    this.drawTorsoCoat(c, p, 'walk');
    c.restore();

    // 4 cute paws waving up in the air!
    const pawsUp = [[-13, -10], [-5, -12], [5, -12], [13, -10]];
    for (let i = 0; i < pawsUp.length; i++) {
      const [px, py] = pawsUp[i];
      const kick = Math.sin(this.elapsed * 16 + i * 1.4) * 2.5;
      c.fillStyle = p.body;
      c.beginPath();
      c.roundRect(px - 2.8, py + kick, 5.6, 11, 2.8);
      c.fill();
      c.fillStyle = pawCol;
      c.beginPath();
      c.ellipse(px, py + kick, 3.6, 2.6, 0, 0, Math.PI * 2);
      c.fill();
    }

    // Head tilted back with dizzy spiral eyes
    c.save();
    c.translate(15, -2);
    c.rotate(0.45);
    this.drawCatHead2D(c, p, 0, 0, true);
    c.restore();

    c.restore();
  }

  /** Cozy curled-up sleeping cat loaf */
  private drawSleepPose(c: CanvasRenderingContext2D): void {
    const p = this.palette;
    const breath = Math.sin(this.elapsed * 1.9) * 0.035;

    c.save();
    c.translate(0, 10);
    c.scale(1 + breath * 0.5, 1 - breath * 0.4);

    // Curled body loaf
    c.beginPath();
    c.ellipse(-2, 0, 21, 13, 0, 0, Math.PI * 2);
    c.fillStyle = p.body;
    c.fill();
    c.save();
    c.clip();
    this.drawTorsoCoat(c, p, 'walk');
    const g = c.createLinearGradient(-20, -14, 20, 14);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.55, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.16)');
    c.fillStyle = g;
    c.fillRect(-24, -16, 48, 32);
    c.restore();

    // Tail tucked snugly around front
    c.strokeStyle = p.tailTip ?? (p.pattern === 'siamese' || p.pattern === 'calicoWhite' ? p.accent : p.body);
    c.lineWidth = 5.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-18, 5);
    c.quadraticCurveTo(-8, 15, 7, 11);
    c.stroke();

    // Tucked head resting peacefully with closed eyes
    c.save();
    c.translate(10, -2);
    c.rotate(0.12);
    this.drawCatHead2D(c, p, 0, 0, false, true);
    c.restore();

    c.restore();
  }

  /** Expressive illustrated cat head with crisp pointed-soft ears, big round eyes, and coat markings */
  private drawCatHead2D(
    c: CanvasRenderingContext2D,
    p: CatPalette,
    lookX: number,
    lookY: number,
    isDizzy = false,
    isSleeping = false
  ): void {
    const twitch = Math.sin(this.earTwitchPhase * Math.PI * 2) * 0.18;
    const earLCol = p.pattern === 'siamese' || p.pattern === 'calico'
      ? p.secondary
      : p.pattern === 'calicoWhite'
        ? (p.extra ?? p.secondary)
        : p.body;
    const earRCol = p.pattern === 'siamese'
      ? p.secondary
      : p.pattern === 'calico'
        ? p.accent
        : p.pattern === 'calicoWhite' || p.pattern === 'tortie'
          ? p.secondary
          : p.body;

    // 1. Sleek pointed-yet-soft ears
    const drawEar = (side: number, col: string, extraRot: number) => {
      c.save();
      c.translate(side * 10.5, -10);
      c.rotate(side * 0.22 + extraRot);
      c.beginPath();
      c.moveTo(-6.5, 4);
      c.quadraticCurveTo(-5.5, -9, -1.2, -13);
      c.quadraticCurveTo(0, -14.5, 1.4, -13);
      c.quadraticCurveTo(5.8, -8.5, 6.2, 4);
      c.closePath();
      c.fillStyle = col;
      c.fill();

      // Inner ear
      c.beginPath();
      c.moveTo(-3.2, 2);
      c.quadraticCurveTo(-2.5, -5.5, 0, -9);
      c.quadraticCurveTo(2.5, -5.5, 3.2, 2);
      c.closePath();
      c.fillStyle = p.innerEar;
      c.globalAlpha = 0.85;
      c.fill();
      c.globalAlpha = 1;
      c.restore();
    };
    drawEar(-1, earRCol, this.earTwitchSide < 0 ? twitch : 0);
    drawEar(1, earLCol, this.earTwitchSide > 0 ? twitch : 0);

    // 2. Soft rounded-cheek head silhouette
    c.save();
    c.beginPath();
    c.moveTo(0, -15.5);
    c.bezierCurveTo(11, -15.5, 17, -8, 16.5, 1);
    c.bezierCurveTo(16, 9, 10, 13.5, 0, 13.5);
    c.bezierCurveTo(-10, 13.5, -16, 9, -16.5, 1);
    c.bezierCurveTo(-17, -8, -11, -15.5, 0, -15.5);
    c.closePath();
    c.fillStyle = p.body;
    c.fill();

    c.save();
    c.clip();
    this.drawHeadCoat(c, p);
    // Soft 2.5D top-left studio rim highlight
    const hGrad = c.createRadialGradient(-7, -9, 2, 0, 0, 20);
    hGrad.addColorStop(0, 'rgba(255,255,255,0.18)');
    hGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
    hGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
    c.fillStyle = hGrad;
    c.fillRect(-20, -18, 40, 36);
    c.restore();
    c.restore();

    // 3. Big expressive eyes (Open / Blink-Sleep / Dizzy)
    const showClosed = !isDizzy && (isSleeping || this.blinkPhase > 0.35);
    const eyeY = 0.5 + lookY * 0.45;
    const eyeSpacing = 6.6;

    for (const [side, irisCol] of [[-1, p.eyeRight], [1, p.eyeLeft]] as Array<[number, string]>) {
      const ex = side * eyeSpacing + lookX * 0.55;
      if (isDizzy) {
        // Swirling dizzy @ eyes
        c.save();
        c.translate(ex, eyeY);
        c.rotate(this.elapsed * 9 * side);
        c.strokeStyle = isDarkColor(p.body) ? '#ffd166' : '#1b1d24';
        c.lineWidth = 1.7;
        c.lineCap = 'round';
        c.beginPath();
        for (let t = 0; t < Math.PI * 3.2; t += 0.35) {
          const r = 0.6 + t * 0.38;
          const px = Math.cos(t) * r;
          const py = Math.sin(t) * r;
          if (t === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();
        c.restore();
      } else if (showClosed) {
        c.save();
        c.strokeStyle = isDarkColor(p.body) ? '#f7ba32' : '#1c1e26';
        c.lineWidth = 2.0;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(ex, eyeY + 1, 3.6, Math.PI + 0.35, -0.35);
        c.stroke();
        c.restore();
      } else {
        // Glowing round iris + deep pupil + crisp white catchlights
        c.save();
        c.translate(ex, eyeY);
        c.fillStyle = irisCol;
        c.beginPath();
        c.ellipse(0, 0, 4.3, 4.7, 0, 0, Math.PI * 2);
        c.fill();

        const px = Math.max(-1.1, Math.min(1.1, lookX * 0.25));
        const py = Math.max(-1.0, Math.min(1.0, lookY * 0.25));
        c.fillStyle = '#0e1016';
        c.beginPath();
        c.ellipse(px, py, 2.8, 3.4, 0, 0, Math.PI * 2);
        c.fill();

        // Crisp white specular dots
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(px + 1.1, py - 1.5, 1.15, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(px - 1.0, py + 1.3, 0.55, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    // 4. Tiny cute nose & subtle ":3" mouth
    const nx = lookX * 0.55;
    const ny = 5.4 + lookY * 0.35;
    c.fillStyle = p.nose;
    c.beginPath();
    c.ellipse(nx, ny, 2.0, 1.35, 0, 0, Math.PI * 2);
    c.fill();

    if (!isDarkColor(p.body) || p.pattern === 'tuxedo' || p.pattern === 'calicoWhite') {
      c.strokeStyle = 'rgba(25, 25, 34, 0.65)';
      c.lineWidth = 1.25;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(nx - 1.8, ny + 1.8, 1.8, 0.1, Math.PI - 0.1);
      c.stroke();
      c.beginPath();
      c.arc(nx + 1.8, ny + 1.8, 1.8, 0.1, Math.PI - 0.1);
      c.stroke();
    }

    // 5. Delicate whiskers
    c.strokeStyle = isDarkColor(p.body) ? 'rgba(255,255,255,0.45)' : 'rgba(60,65,80,0.38)';
    c.lineWidth = 0.9;
    c.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (const wy of [-1.2, 1.4]) {
        c.beginPath();
        c.moveTo(nx + side * 9, ny + wy);
        c.lineTo(nx + side * 18, ny + wy * 1.8 - 0.6);
        c.stroke();
      }
    }
  }

  private drawHeadCoat(c: CanvasRenderingContext2D, p: CatPalette): void {
    if (p.pattern === 'calicoWhite') {
      // Grey tabby patch on cat's left (+X), orange patch on right (-X), clean white blaze
      c.fillStyle = p.extra ?? p.secondary;
      c.beginPath();
      c.ellipse(10.5, -7, 10, 9.5, 0.25, 0, Math.PI * 2);
      c.fill();
      // Subtle tabby stripes inside grey patch
      c.strokeStyle = p.accent;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(5, -12); c.lineTo(14, -9);
      c.moveTo(6, -7); c.lineTo(15, -5);
      c.stroke();

      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(-10.5, -7, 9.5, 9, -0.25, 0, Math.PI * 2);
      c.fill();
      // Faint ginger whisker pad blush
      c.globalAlpha = 0.35;
      c.beginPath();
      c.ellipse(-4, 6.5, 3.5, 2.5, 0, 0, Math.PI * 2);
      c.ellipse(4, 6.5, 3.5, 2.5, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    } else if (p.pattern === 'tortie') {
      // Rich tortoiseshell mottling + forehead orange blaze + white chin
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(-7, -8, 8, 7, -0.3, 0, Math.PI * 2);
      c.ellipse(8, 3, 6, 5, 0.2, 0, Math.PI * 2);
      c.ellipse(-1, -10, 3.5, 6, -0.15, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(9, -7, 5, 4.5, 0.3, 0, Math.PI * 2);
      c.ellipse(-10, 4, 4.5, 4, 0, 0, Math.PI * 2);
      c.fill();
      // Crisp white chin
      c.fillStyle = p.chin ?? '#f6f4f0';
      c.beginPath();
      c.ellipse(0, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'tabby') {
      // Light cream muzzle + forehead M stripes + cheek eyeliner
      c.fillStyle = p.accent;
      c.globalAlpha = 0.72;
      c.beginPath();
      c.ellipse(0, 6.5, 8.5, 5.8, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;

      c.strokeStyle = p.secondary;
      c.lineWidth = 1.7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -13); c.lineTo(0, -6.5);
      c.moveTo(-4, -12.5); c.lineTo(-2.5, -7);
      c.moveTo(4, -12.5); c.lineTo(2.5, -7);
      c.moveTo(-14, 1); c.lineTo(-9, 2);
      c.moveTo(14, 1); c.lineTo(9, 2);
      c.stroke();
    } else if (p.pattern === 'calico') {
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(9, -8, 9, 8.5, 0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(-9.5, -7, 8.5, 8, -0.2, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'tuxedo') {
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(0, 7.5, 10, 6.5, 0, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'siamese') {
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(0, 2, 10.5, 8.5, 0, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawTorsoCoat(c: CanvasRenderingContext2D, p: CatPalette, pose: 'sit' | 'walk'): void {
    if (p.pattern === 'calicoWhite') {
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(pose === 'walk' ? -6 : 9, pose === 'walk' ? -4 : 3, 9.5, 7, 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(pose === 'walk' ? 2 : -9, pose === 'walk' ? -5 : 6, 7, 5.5, -0.2, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'tortie') {
      const spots = [
        [-8, -2, 6, 4.5, 0.2, p.secondary],
        [7, 4, 6.5, 5, -0.3, p.secondary],
        [-3, 9, 5.5, 4, 0.1, p.accent],
        [9, -5, 4.5, 3.8, 0.4, p.accent],
        [-11, 8, 5, 4, -0.2, p.secondary]
      ] as const;
      for (const [x, y, rx, ry, rot, col] of spots) {
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        c.fill();
      }
      // White chest bib
      c.fillStyle = p.chin ?? '#f6f4f0';
      c.beginPath();
      c.ellipse(pose === 'walk' ? 13 : 0, pose === 'walk' ? 1 : -4, 5.5, 7, 0, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'tabby') {
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(pose === 'walk' ? 2 : 0, pose === 'walk' ? 8 : 5, 9, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = p.secondary;
      c.lineWidth = 2.0;
      c.lineCap = 'round';
      for (const oz of [-6, 0, 6]) {
        c.beginPath();
        if (pose === 'walk') {
          c.moveTo(oz, -10); c.quadraticCurveTo(oz - 2, -2, oz + 1, 3);
        } else {
          c.moveTo(-15, oz + 3); c.lineTo(-8, oz + 4);
          c.moveTo(15, oz + 3); c.lineTo(8, oz + 4);
        }
        c.stroke();
      }
    } else if (p.pattern === 'calico') {
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(8, 2, 8.5, 7, 0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(-8, 7, 8, 6.5, -0.2, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'tuxedo') {
      c.fillStyle = p.secondary;
      c.beginPath();
      c.ellipse(pose === 'walk' ? 11 : 0, pose === 'walk' ? 2 : 4, 7.5, 11, 0, 0, Math.PI * 2);
      c.fill();
    } else if (p.pattern === 'siamese') {
      c.fillStyle = p.accent;
      c.globalAlpha = 0.35;
      c.beginPath();
      c.ellipse(pose === 'walk' ? -2 : 0, -2, 12, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
  }

  private drawCollar2D(c: CanvasRenderingContext2D, p: CatPalette, x: number, y: number, halfW: number): void {
    c.save();
    c.strokeStyle = p.collar;
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - halfW, y - 1.5);
    c.quadraticCurveTo(x, y + 4.5, x + halfW, y - 1.5);
    c.stroke();

    // Cute little bell
    c.fillStyle = p.bell ?? '#ffd15c';
    c.beginPath();
    c.arc(x, y + 4.8, 3.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.arc(x - 1, y + 3.8, 1.0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawDizzyStars(ctx: CanvasRenderingContext2D, cx: number, cy: number, unit: number): void {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = this.elapsed * 4.5 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * 22 * unit;
      const sy = cy + Math.sin(a) * 6 * unit;
      ctx.fillStyle = '#ffcf40';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMeowBubble(ctx: CanvasRenderingContext2D, cx: number, cy: number, unit: number): void {
    const t = Math.min(1, this.meowBubbleTimer / 0.25);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1d1f27';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-24 * unit, -13 * unit, 48 * unit, 22 * unit, 11 * unit);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d1f27';
    ctx.font = `800 ${Math.round(10 * unit)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEOW!', 0, -2 * unit);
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
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * 0.78})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (8 + t * 24) * unit, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'sparkle') {
        p.vy += 140 * dt;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color ?? '#ffd166';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.6 * (1 - t * 0.5) * unit, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.fillStyle = '#f1f4f9';
        ctx.beginPath();
        ctx.arc(p.x, p.y, (4 + t * 7) * unit, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.globalAlpha = 1 - t * t;
        ctx.font = `${Math.round(16 * unit)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('💗', p.x, p.y);
      } else if (p.kind === 'zzz') {
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.font = `800 ${Math.round((11 + t * 8) * unit)}px "Segoe UI", sans-serif`;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        const zx = p.x + Math.sin(t * 5) * 4;
        ctx.strokeText('Z', zx, p.y);
        ctx.fillStyle = '#6f9dff';
        ctx.fillText('Z', zx, p.y);
      }
      ctx.restore();
    }
  }
}

function isDarkColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 0.299 + g * 0.587 + b * 0.114) < 115;
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 255) + delta);
  const g = clamp(((n >> 8) & 255) + delta);
  const b = clamp((n & 255) + delta);
  return `rgb(${r}, ${g}, ${b})`;
}
