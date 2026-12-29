/**
 * Global virtual-desktop simulation for multi-monitor overlay rendering.
 * Keeps one authoritative (catX, catY, animState, walkCycle) in Electron DIP coordinates
 * across all connected monitors so the cat smoothly crosses monitor borders even with mixed DPI.
 */
class GlobalCatSimulator {
  constructor(initialSettings, initialDisplays) {
    this.settings = { ...initialSettings };
    this.displays = [];
    this.catX = 400;
    this.catY = 300;
    this.targetX = 400;
    this.targetY = 300;
    this.pointerX = 360;
    this.pointerY = 340;
    this.lastPointerX = 360;
    this.lastPointerY = 340;
    this.velX = 0;
    this.velY = 0;
    this.facing = -1;
    this.swatSide = -1;
    this.animState = 'idle';
    this.lastAnimState = 'idle';

    this.elapsed = 0;
    this.idleTimer = 0;
    this.blinkTimer = 2.6;
    this.blinkDuration = 0;
    this.clickTimer = 0;
    this.pounceTimer = 0;
    this.skidTimer = 0;
    this.scrollTimer = 0;
    this.scrollAngle = 0;
    this.dizzyTimer = 0;
    this.walkDemoTimer = 0;
    this.meowBubbleTimer = 0;
    this.sleepBlend = 0;
    this.zzzSpawnTimer = 0;
    this.isMouseDown = false;
    this.walkCycle = 0;
    this.lastClickTime = 0;
    this.shakeHistory = [];
    this.lastShakeDir = 0;

    // Multi-monitor seam jump state (Option 1 physics arc)
    this.jumpState = null;
    this.jumpCooldown = 0;
    this.landSquashTimer = 0;

    this.pendingSound = null;
    this.pendingFx = [];
    this.initializedPos = false;

    this.setDisplays(initialDisplays);
  }

  setDisplays(displays) {
    this.displays = Array.isArray(displays) && displays.length
      ? displays.map((d) => ({
          id: d.id,
          x: d.bounds ? d.bounds.x : d.x,
          y: d.bounds ? d.bounds.y : d.y,
          width: d.bounds ? d.bounds.width : d.width,
          height: d.bounds ? d.bounds.height : d.height
        }))
      : [{ id: 0, x: 0, y: 0, width: 1920, height: 1080 }];

    if (!this.initializedPos) {
      const d = this.displays[0];
      this.catX = d.x + d.width * 0.5;
      this.catY = d.y + d.height * 0.5;
      this.targetX = this.catX;
      this.targetY = this.catY;
      this.pointerX = this.catX - 42;
      this.pointerY = this.catY + 38;
      this.lastPointerX = this.pointerX;
      this.lastPointerY = this.pointerY;
      this.initializedPos = true;
    } else {
      const clamped = this.clampToDisplays(this.catX, this.catY, 34 * (this.settings.size || 1));
      this.catX = clamped.x;
      this.catY = clamped.y;
    }
  }

  applySettings(next) {
    this.settings = { ...this.settings, ...next };
  }

  findDisplayAt(x, y) {
    const displays = this.displays;
    if (!displays.length) return null;
    for (const d of displays) {
      if (x >= d.x && x < d.x + d.width && y >= d.y && y < d.y + d.height) {
        return d;
      }
    }
    let best = displays[0];
    let bestDistSq = Infinity;
    for (const d of displays) {
      const px = Math.max(d.x, Math.min(d.x + d.width - 1, x));
      const py = Math.max(d.y, Math.min(d.y + d.height - 1, y));
      const dSq = (x - px) * (x - px) + (y - py) * (y - py);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = d;
      }
    }
    return best;
  }

  /**
   * Keeps the cat inside the union of all connected displays while NEVER blocking
   * movement across shared edges between neighboring displays.
   */
  clampToDisplays(x, y, outerPad) {
    const displays = this.displays;
    if (!displays.length) return { x, y };

    // 1. Find display containing (x, y), or pick nearest display
    let host = null;
    for (const d of displays) {
      if (x >= d.x && x < d.x + d.width && y >= d.y && y < d.y + d.height) {
        host = d;
        break;
      }
    }

    let cx = x;
    let cy = y;

    if (!host) {
      let bestDistSq = Infinity;
      for (const d of displays) {
        const px = Math.max(d.x, Math.min(d.x + d.width - 1, x));
        const py = Math.max(d.y, Math.min(d.y + d.height - 1, y));
        const dSq = (x - px) * (x - px) + (y - py) * (y - py);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          host = d;
          cx = px;
          cy = py;
        }
      }
    }

    if (!host) return { x: cx, y: cy };

    // 2. Apply edge cushion ONLY on outer edges that do NOT touch another display
    const tol = 8;
    const band = outerPad + 16;
    const hasLeftNeighbor = displays.some(
      (o) =>
        o !== host &&
        Math.abs(o.x + o.width - host.x) <= tol &&
        cy >= o.y - band &&
        cy <= o.y + o.height + band
    );
    const hasRightNeighbor = displays.some(
      (o) =>
        o !== host &&
        Math.abs(o.x - (host.x + host.width)) <= tol &&
        cy >= o.y - band &&
        cy <= o.y + o.height + band
    );
    const hasTopNeighbor = displays.some(
      (o) =>
        o !== host &&
        Math.abs(o.y + o.height - host.y) <= tol &&
        cx >= o.x - band &&
        cx <= o.x + o.width + band
    );
    const hasBottomNeighbor = displays.some(
      (o) =>
        o !== host &&
        Math.abs(o.y - (host.y + host.height)) <= tol &&
        cx >= o.x - band &&
        cx <= o.x + o.width + band
    );

    const minX = hasLeftNeighbor ? host.x - 1 : host.x + outerPad;
    const maxX = hasRightNeighbor ? host.x + host.width + 1 : host.x + host.width - outerPad;
    const minY = hasTopNeighbor ? host.y - 1 : host.y + outerPad;
    const maxY = hasBottomNeighbor ? host.y + host.height + 1 : host.y + host.height - outerPad;

    return {
      x: Math.max(minX, Math.min(maxX, cx)),
      y: Math.max(minY, Math.min(maxY, cy))
    };
  }

  onPointerMove(screenX, screenY) {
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

      if (Math.abs(dx) > 15) {
        const dir = Math.sign(dx);
        const now = Date.now();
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
      if (speed > 500 && this.skidTimer <= 0) {
        const dot = (dx * this.velX + dy * this.velY) / (dist * speed);
        if (dot < -0.55) {
          this.triggerSkid();
        }
      }
    }

    this.lastPointerX = screenX;
    this.lastPointerY = screenY;
    this.targetX = screenX;
    this.targetY = screenY;
  }

  onMouseDown(button) {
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
    const now = Date.now();
    if (now - this.lastClickTime < 280) {
      this.triggerPounce();
    } else {
      this.clickTimer = 0.34;
      this.swatSide = this.pointerX <= this.catX ? -1 : 1;
      this.pendingSound = 'boop';
      this.pendingFx.push({ kind: 'click', x: this.pointerX, y: this.pointerY, facing: this.facing });
    }
    this.lastClickTime = now;
  }

  onMouseUp() {
    this.isMouseDown = false;
  }

  onWheel(deltaY) {
    if (this.animState === 'sleep') {
      this.wakeUp();
    }
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.scrollTimer = 0.55;
    if (Math.abs(deltaY) > 10) {
      this.pendingSound = 'trill';
    }
  }

  triggerDemo(action) {
    if (action === 'walk') {
      this.idleTimer = 0;
      this.dizzyTimer = 0;
      this.scrollTimer = 0;
      this.clickTimer = 0;
      this.walkDemoTimer = 2.2;
      this.walkCycle = 0;
      this.facing = -1;
    } else if (action === 'click') {
      this.idleTimer = 0;
      this.dizzyTimer = 0;
      this.scrollTimer = 0;
      this.walkDemoTimer = 0;
      this.clickTimer = 0.45;
      this.swatSide = -1;
      this.pendingSound = 'boop';
      this.pendingFx.push({ kind: 'click', x: this.pointerX, y: this.pointerY, facing: this.facing });
    } else if (action === 'scroll') {
      this.idleTimer = 0;
      this.walkDemoTimer = 0;
      this.dizzyTimer = 0;
      this.scrollTimer = 0.85;
      this.pendingSound = 'trill';
    } else if (action === 'dizzy') {
      this.triggerDizzy();
    } else if (action === 'sleep') {
      this.walkDemoTimer = 0;
      this.dizzyTimer = 0;
      this.scrollTimer = 0;
      this.clickTimer = 0;
      this.pounceTimer = 0;
      this.idleTimer = this.settings.sleepAfterSec + 1;
    } else if (action === 'meow') {
      this.triggerPounce();
    } else if (action === 'skid') {
      this.triggerSkid();
    }
  }

  triggerDizzy() {
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 2.2;
    this.pendingSound = 'dizzy';
  }

  triggerPounce() {
    this.idleTimer = 0;
    this.walkDemoTimer = 0;
    this.dizzyTimer = 0;
    this.scrollTimer = 0;
    this.pounceTimer = 0.5;
    this.meowBubbleTimer = 1.3;
    this.pendingSound = 'meow';
    this.pendingFx.push({ kind: 'heart', x: this.catX, y: this.catY, facing: this.facing });
    this.pendingFx.push({ kind: 'click', x: this.pointerX, y: this.pointerY, facing: this.facing });
  }

  triggerSkid() {
    this.skidTimer = 0.32;
    this.pendingFx.push({ kind: 'dust', x: this.catX, y: this.catY, facing: this.facing });
  }

  wakeUp() {
    this.idleTimer = 0;
    this.pounceTimer = 0.28;
    this.pendingSound = 'trill';
  }

  checkSeamJumpTrigger(desiredVx, desiredVy, stopRadius) {
    if (
      this.displays.length < 2 ||
      this.settings.mode !== 'follow' ||
      this.settings.seamJump === false ||
      this.jumpState ||
      this.jumpCooldown > 0 ||
      this.dizzyTimer > 0 ||
      this.pounceTimer > 0 ||
      this.clickTimer > 0 ||
      this.walkDemoTimer > 0
    ) {
      return false;
    }

    const catDisp = this.findDisplayAt(this.catX, this.catY);
    const ptrDisp = this.findDisplayAt(this.targetX, this.targetY);
    if (!catDisp || !ptrDisp || catDisp.id === ptrDisp.id) return false;

    const distToPtr = Math.hypot(this.targetX - this.catX, this.targetY - this.catY);
    if (distToPtr <= stopRadius + 16) return false;

    const size = this.settings.size || 1;
    const outerPad = 36 * size;
    const seamTol = 16;
    const hysteresisPx = 44;
    const band = outerPad + 48;

    const clampTargetY = (y) =>
      Math.max(ptrDisp.y + outerPad, Math.min(ptrDisp.y + ptrDisp.height - outerPad, y));
    const clampTargetX = (x) =>
      Math.max(ptrDisp.x + outerPad, Math.min(ptrDisp.x + ptrDisp.width - outerPad, x));

    const yOverlap =
      Math.max(catDisp.y, ptrDisp.y) <=
      Math.min(catDisp.y + catDisp.height, ptrDisp.y + ptrDisp.height) + band;
    const xOverlap =
      Math.max(catDisp.x, ptrDisp.x) <=
      Math.min(catDisp.x + catDisp.width, ptrDisp.x + ptrDisp.width) + band;

    // 1. Horizontal neighbors (Left <-> Right)
    if (yOverlap && Math.abs(ptrDisp.x - (catDisp.x + catDisp.width)) <= seamTol) {
      const seamFromX = catDisp.x + catDisp.width;
      const seamToX = ptrDisp.x;
      const ptrPastSeam = this.targetX - seamToX;
      const distToSeam = seamFromX - this.catX;
      if (ptrPastSeam >= hysteresisPx && distToSeam <= 58 * size && distToSeam >= -8 * size && (desiredVx > 15 || this.velX > 15)) {
        this.facing = 1;
        const endX = clampTargetX(seamToX + Math.max(46, 58 * size));
        const endY = clampTargetY(this.catY + (this.targetY - this.catY) * 0.28);
        this.startSeamJump(endX, endY, 54, 0.48);
        return true;
      }
    }

    if (yOverlap && Math.abs((ptrDisp.x + ptrDisp.width) - catDisp.x) <= seamTol) {
      const seamFromX = catDisp.x;
      const seamToX = ptrDisp.x + ptrDisp.width;
      const ptrPastSeam = seamToX - this.targetX;
      const distToSeam = this.catX - seamFromX;
      if (ptrPastSeam >= hysteresisPx && distToSeam <= 58 * size && distToSeam >= -8 * size && (desiredVx < -15 || this.velX < -15)) {
        this.facing = -1;
        const endX = clampTargetX(seamToX - Math.max(46, 58 * size));
        const endY = clampTargetY(this.catY + (this.targetY - this.catY) * 0.28);
        this.startSeamJump(endX, endY, 54, 0.48);
        return true;
      }
    }

    // 2. Vertical neighbors (Top <-> Bottom)
    if (xOverlap && Math.abs(ptrDisp.y - (catDisp.y + catDisp.height)) <= seamTol) {
      const seamFromY = catDisp.y + catDisp.height;
      const seamToY = ptrDisp.y;
      const ptrPastSeam = this.targetY - seamToY;
      const distToSeam = seamFromY - this.catY;
      if (ptrPastSeam >= hysteresisPx && distToSeam <= 52 * size && distToSeam >= -8 * size && (desiredVy > 15 || this.velY > 15)) {
        if (Math.abs(this.targetX - this.catX) > 10) {
          this.facing = this.targetX >= this.catX ? 1 : -1;
        }
        const nudgeX = Math.max(-85 * size, Math.min(85 * size, (this.targetX - this.catX) * 0.35));
        const endX = clampTargetX(this.catX + nudgeX);
        const endY = clampTargetY(seamToY + Math.max(46, 56 * size));
        this.startSeamJump(endX, endY, 38, 0.46);
        return true;
      }
    }

    if (xOverlap && Math.abs((ptrDisp.y + ptrDisp.height) - catDisp.y) <= seamTol) {
      const seamFromY = catDisp.y;
      const seamToY = ptrDisp.y + ptrDisp.height;
      const ptrPastSeam = seamToY - this.targetY;
      const distToSeam = this.catY - seamFromY;
      if (ptrPastSeam >= hysteresisPx && distToSeam <= 52 * size && distToSeam >= -8 * size && (desiredVy < -15 || this.velY < -15)) {
        if (Math.abs(this.targetX - this.catX) > 10) {
          this.facing = this.targetX >= this.catX ? 1 : -1;
        }
        const nudgeX = Math.max(-85 * size, Math.min(85 * size, (this.targetX - this.catX) * 0.35));
        const endX = clampTargetX(this.catX + nudgeX);
        const endY = clampTargetY(seamToY - Math.max(46, 56 * size));
        this.startSeamJump(endX, endY, 48, 0.48);
        return true;
      }
    }

    return false;
  }

  startSeamJump(endX, endY, arcHeight, duration) {
    this.idleTimer = 0;
    this.skidTimer = 0;
    this.scrollTimer = 0;
    this.jumpState = {
      startX: this.catX,
      startY: this.catY,
      endX,
      endY,
      arcHeight: arcHeight || 54,
      duration: duration || 0.48,
      timer: 0,
      takeoffFxSpawned: true,
      landFxSpawned: false
    };
    this.pendingSound = 'trill';
    this.pendingFx.push({ kind: 'dust', x: this.catX, y: this.catY, facing: this.facing });
  }

  step(dt) {
    this.elapsed += dt;

    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.landSquashTimer > 0) this.landSquashTimer = Math.max(0, this.landSquashTimer - dt);
    if (this.clickTimer > 0) this.clickTimer = Math.max(0, this.clickTimer - dt);
    if (this.pounceTimer > 0) this.pounceTimer = Math.max(0, this.pounceTimer - dt);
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

    let jumpProgress = 0;
    let jumpArcHeight = 52;
    let speedNow = 0;

    if (this.jumpState && this.dizzyTimer <= 0 && this.pounceTimer <= 0) {
      this.idleTimer = 0;
      const js = this.jumpState;
      js.timer += dt;
      const p = Math.min(1, js.timer / js.duration);
      jumpProgress = p;
      jumpArcHeight = js.arcHeight;

      if (p < 0.15) {
        this.catX = js.startX;
        this.catY = js.startY;
      } else if (p < 0.86) {
        const airU = (p - 0.15) / 0.71;
        const easeU = 1 - Math.pow(1 - airU, 1.45);
        this.catX = js.startX + (js.endX - js.startX) * easeU;
        this.catY = js.startY + (js.endY - js.startY) * easeU;
      } else {
        this.catX = js.endX;
        this.catY = js.endY;
        if (!js.landFxSpawned) {
          js.landFxSpawned = true;
          this.pendingFx.push({ kind: 'dust', x: this.catX, y: this.catY, facing: this.facing });
        }
      }

      if (p >= 1) {
        this.jumpState = null;
        this.jumpCooldown = 1.5;
        this.landSquashTimer = 0.14;
        this.velX = 0;
        this.velY = 0;
        jumpProgress = 0;
      }
    } else {
      if (this.dizzyTimer > 0 || this.pounceTimer > 0) {
        this.jumpState = null;
      }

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

      if (!this.checkSeamJumpTrigger(desiredVx, desiredVy, stopRadius)) {
        const prevSpeed = Math.hypot(this.velX, this.velY);
        const smoothing = this.settings.mode === 'cursor' ? 22 : 10.5;
        this.velX += (desiredVx - this.velX) * Math.min(1, dt * smoothing);
        this.velY += (desiredVy - this.velY) * Math.min(1, dt * smoothing);

        speedNow = Math.hypot(this.velX, this.velY);
        if (prevSpeed > 460 && desiredVx === 0 && desiredVy === 0 && this.skidTimer <= 0) {
          this.triggerSkid();
        }

        const nextPos = this.clampToDisplays(
          this.catX + this.velX * dt,
          this.catY + this.velY * dt,
          36 * this.settings.size
        );
        this.catX = nextPos.x;
        this.catY = nextPos.y;

        if (Math.abs(this.velX) > 18) {
          this.facing = this.velX >= 0 ? 1 : -1;
        }

        this.checkSeamJumpTrigger(desiredVx, desiredVy, stopRadius);
      } else {
        jumpProgress = 0.001;
        jumpArcHeight = this.jumpState.arcHeight;
      }
    }

    if (this.dizzyTimer > 0) this.animState = 'dizzy';
    else if (this.pounceTimer > 0) this.animState = 'pounce';
    else if (this.jumpState) this.animState = 'jump';
    else if (this.clickTimer > 0) this.animState = 'click';
    else if (this.skidTimer > 0) this.animState = 'skid';
    else if (this.scrollTimer > 0) this.animState = 'scroll';
    else if (this.walkDemoTimer > 0) this.animState = 'walk';
    else if (this.isMouseDown && speedNow > 25) this.animState = 'drag';
    else if (speedNow > 310) this.animState = 'run';
    else if (speedNow > 24) this.animState = 'walk';
    else if (this.idleTimer >= this.settings.sleepAfterSec) this.animState = 'sleep';
    else this.animState = 'idle';

    const isWalkLike = this.animState === 'walk' || this.animState === 'run' || this.animState === 'drag';
    const wasWalkLike = this.lastAnimState === 'walk' || this.lastAnimState === 'run' || this.lastAnimState === 'drag';
    if (isWalkLike && !wasWalkLike) {
      this.walkCycle = 0;
    }
    if (isWalkLike) {
      const walkFps = this.walkDemoTimer > 0
        ? 11.5
        : Math.max(9.5, Math.min(20.0, 9.0 + speedNow / 52));
      this.walkCycle += dt * walkFps;
    }
    this.lastAnimState = this.animState;

    const isSleep = this.animState === 'sleep';
    this.sleepBlend += ((isSleep ? 1 : 0) - this.sleepBlend) * Math.min(1, dt * 3.4);

    if (isSleep && this.sleepBlend > 0.7) {
      this.zzzSpawnTimer += dt;
      if (this.zzzSpawnTimer >= 1.35) {
        this.zzzSpawnTimer = 0;
        this.pendingFx.push({ kind: 'zzz', x: this.catX, y: this.catY, facing: this.facing });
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

    const snap = {
      catX: this.catX,
      catY: this.catY,
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      facing: this.facing,
      swatSide: this.swatSide,
      animState: this.animState,
      walkCycle: this.walkCycle,
      elapsed: this.elapsed,
      blinkOpen: this.blinkDuration <= 0,
      clickTimer: this.clickTimer,
      pounceTimer: this.pounceTimer,
      jumpProgress,
      jumpArcHeight,
      landSquashTimer: this.landSquashTimer,
      scrollAngle: this.scrollAngle,
      dizzyTimer: this.dizzyTimer,
      meowBubbleTimer: this.meowBubbleTimer,
      sleepBlend: this.sleepBlend,
      soundEvent: this.pendingSound,
      purrActive: isSleep && this.sleepBlend > 0.65,
      fxEvents: this.pendingFx.length ? this.pendingFx : undefined
    };

    this.pendingSound = null;
    this.pendingFx = [];
    return snap;
  }
}

module.exports = { GlobalCatSimulator };
