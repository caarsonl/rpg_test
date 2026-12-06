export class TouchControls {
  constructor(canvas, player, harvestSystem, sound) {
    this.canvas = canvas;
    this.player = player;
    this.harvestSystem = harvestSystem;
    this.sound = sound;

    this.move = { forward: 0, right: 0 };
    this.enabled =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    this.joyBase = document.getElementById('joy-base');
    this.joyKnob = document.getElementById('joy-knob');
    this.btnAttack = document.getElementById('btn-attack');
    this.btnDodge = document.getElementById('btn-dodge');
    this.btnSurge = document.getElementById('btn-surge');
    this.btnHarvest = document.getElementById('btn-harvest');
    this.btnRespawn = document.getElementById('respawn-btn');
    this.btnToggle = document.getElementById('touch-toggle');

    this.joyMaxRadius = 44;
    this.joyTouchId = null;
    this.joyMouseActive = false;
    this.harvestTouchId = null;
    this.camTouches = new Map();
    this.buttonTouches = new Map();
    this.lastPinchDist = null;
    this.lastTouchTime = 0;

    this._applyEnabledState();
    this._installMobileBrowserGuards();
    this._bindJoystick();
    this._bindActionButtons();
    this._bindCameraTouch();
    this._bindGlobalTouchLifecycle();
  }

  _isRecentTouch() {
    return Date.now() - this.lastTouchTime < 550;
  }

  _applyEnabledState() {
    document.body.classList.toggle('touch-active', this.enabled);
    if (this.btnToggle) {
      this.btnToggle.textContent = this.enabled ? 'TOUCH: ON' : 'TOUCH: OFF';
    }
  }

  _installMobileBrowserGuards() {
    const prevent = (e) => e.preventDefault();

    // Prevent iOS Safari/Chrome double-tap zoom, long-press selection callouts, and pinch page zoom
    document.addEventListener('touchstart', (e) => {
      this.lastTouchTime = Date.now();
      this.sound?.unlock();
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('gesturestart', prevent, { passive: false });
    document.addEventListener('gesturechange', prevent, { passive: false });
    document.addEventListener('gestureend', prevent, { passive: false });
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('selectstart', prevent);
    document.addEventListener('dragstart', prevent);
    document.addEventListener('dblclick', prevent, { passive: false });
  }

  _resetJoystick() {
    this.joyTouchId = null;
    this.joyMouseActive = false;
    this.move.forward = 0;
    this.move.right = 0;
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate(-50%, -50%)';
    }
  }

  _releaseHarvest() {
    this.harvestTouchId = null;
    this.harvestSystem.touchHolding = false;
    this.btnHarvest?.classList.remove('pressed');
  }

  resetAll() {
    this._resetJoystick();
    this._releaseHarvest();
    this.camTouches.clear();
    this.lastPinchDist = null;
    for (const el of this.buttonTouches.values()) {
      el.classList.remove('pressed');
    }
    this.buttonTouches.clear();
    this.btnAttack?.classList.remove('pressed');
    this.btnDodge?.classList.remove('pressed');
    this.btnSurge?.classList.remove('pressed');
  }

  _updateJoystickFromClient(clientX, clientY) {
    const rect = this.joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > this.joyMaxRadius) {
      dx = (dx / dist) * this.joyMaxRadius;
      dy = (dy / dist) * this.joyMaxRadius;
    }

    this.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

    const normDist = Math.min(1, dist / this.joyMaxRadius);
    if (normDist < 0.12) {
      this.move.forward = 0;
      this.move.right = 0;
    } else {
      this.move.right = dx / this.joyMaxRadius;
      this.move.forward = -dy / this.joyMaxRadius;
    }
  }

  _reconcileActiveTouches(touchList) {
    if (!touchList || touchList.length === 0) {
      this.resetAll();
      return;
    }

    const activeIds = new Set();
    for (let i = 0; i < touchList.length; i++) {
      activeIds.add(touchList[i].identifier);
    }

    if (this.joyTouchId !== null && !activeIds.has(this.joyTouchId)) {
      this._resetJoystick();
    }
    if (this.harvestTouchId !== null && !activeIds.has(this.harvestTouchId)) {
      this._releaseHarvest();
    }
    for (const id of [...this.camTouches.keys()]) {
      if (!activeIds.has(id)) this.camTouches.delete(id);
    }
    if (this.camTouches.size < 2) this.lastPinchDist = null;

    for (const [id, el] of [...this.buttonTouches.entries()]) {
      if (!activeIds.has(id)) {
        el.classList.remove('pressed');
        this.buttonTouches.delete(id);
      }
    }
  }

  _bindJoystick() {
    if (!this.joyBase) return;

    this.joyBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.lastTouchTime = Date.now();
      this.sound?.unlock();
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.joyTouchId = t.identifier;
      this._updateJoystickFromClient(t.clientX, t.clientY);
    }, { passive: false });

    // Desktop mouse fallback when Touch UI is toggled on manually
    this.joyBase.addEventListener('mousedown', (e) => {
      if (this._isRecentTouch() || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.joyMouseActive = true;
      this._updateJoystickFromClient(e.clientX, e.clientY);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.joyMouseActive) return;
      this._updateJoystickFromClient(e.clientX, e.clientY);
    });

    window.addEventListener('mouseup', () => {
      if (this.joyMouseActive) this._resetJoystick();
    });
  }

  _bindTapButton(el, onPress) {
    if (!el) return;

    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.lastTouchTime = Date.now();
      this.sound?.unlock();
      const t = e.changedTouches[0];
      if (t) this.buttonTouches.set(t.identifier, el);
      el.classList.add('pressed');
      onPress();
    }, { passive: false });

    el.addEventListener('mousedown', (e) => {
      if (this._isRecentTouch() || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('pressed');
      onPress();
    });
    const releaseMouse = () => {
      if (!this._isRecentTouch()) el.classList.remove('pressed');
    };
    el.addEventListener('mouseup', releaseMouse);
    el.addEventListener('mouseleave', releaseMouse);
  }

  _bindActionButtons() {
    this._bindTapButton(this.btnAttack, () => {
      if (!this.player.isDead) this.player.tryAttack();
    });

    this._bindTapButton(this.btnDodge, () => {
      if (!this.player.isDead) this.player.tryDodge();
    });

    this._bindTapButton(this.btnSurge, () => {
      if (!this.player.isDead) this.player.tryMutagenSurge();
    });

    if (this.btnHarvest) {
      this.btnHarvest.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.lastTouchTime = Date.now();
        this.sound?.unlock();
        const t = e.changedTouches[0];
        if (t) this.harvestTouchId = t.identifier;
        this.btnHarvest.classList.add('pressed');
        this.harvestSystem.touchHolding = true;
      }, { passive: false });

      this.btnHarvest.addEventListener('mousedown', (e) => {
        if (this._isRecentTouch() || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        this.btnHarvest.classList.add('pressed');
        this.harvestSystem.touchHolding = true;
      });
      const stopMouseHarvest = () => {
        if (!this._isRecentTouch() && this.harvestTouchId === null) {
          this._releaseHarvest();
        }
      };
      window.addEventListener('mouseup', stopMouseHarvest);
    }

    if (this.btnRespawn) {
      const handleRespawn = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.resetAll();
        this.player.respawn();
      };
      this.btnRespawn.addEventListener('touchstart', (e) => {
        this.lastTouchTime = Date.now();
        handleRespawn(e);
      }, { passive: false });
      this.btnRespawn.addEventListener('click', (e) => {
        if (this._isRecentTouch()) return;
        handleRespawn(e);
      });
    }

    if (this.btnToggle) {
      const handleToggle = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.enabled = !this.enabled;
        if (!this.enabled) this.resetAll();
        this._applyEnabledState();
      };
      this.btnToggle.addEventListener('touchstart', (e) => {
        this.lastTouchTime = Date.now();
        handleToggle(e);
      }, { passive: false });
      this.btnToggle.addEventListener('click', (e) => {
        if (this._isRecentTouch()) return;
        handleToggle(e);
      });
    }
  }

  _bindCameraTouch() {
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.lastTouchTime = Date.now();
      this.sound?.unlock();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this.camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      if (this.camTouches.size === 2) {
        const pts = [...this.camTouches.values()];
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    }, { passive: false });
  }

  _bindGlobalTouchLifecycle() {
    window.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this.lastTouchTime = Date.now();

      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          this._updateJoystickFromClient(t.clientX, t.clientY);
        } else if (this.camTouches.has(t.identifier)) {
          const prev = this.camTouches.get(t.identifier);
          const dx = t.clientX - prev.x;
          const dy = t.clientY - prev.y;
          this.camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });

          if (this.camTouches.size === 1) {
            this.player.orbitBy(-dx * 0.0055, dy * 0.0045);
          } else if (this.camTouches.size === 2) {
            const pts = [...this.camTouches.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            if (this.lastPinchDist !== null) {
              this.player.zoomBy((this.lastPinchDist - dist) * 0.025);
            }
            this.lastPinchDist = dist;
          }
        }
      }

      this._reconcileActiveTouches(e.touches);
    }, { passive: false });

    const onTouchEndOrCancel = (e) => {
      e.preventDefault();
      this.lastTouchTime = Date.now();

      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === this.joyTouchId) this._resetJoystick();
        if (id === this.harvestTouchId) this._releaseHarvest();
        if (this.camTouches.has(id)) {
          this.camTouches.delete(id);
          if (this.camTouches.size < 2) this.lastPinchDist = null;
        }
        if (this.buttonTouches.has(id)) {
          this.buttonTouches.get(id).classList.remove('pressed');
          this.buttonTouches.delete(id);
        }
      }

      this._reconcileActiveTouches(e.touches);
    };

    window.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
    window.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });

    window.addEventListener('blur', () => this.resetAll());
    window.addEventListener('pagehide', () => this.resetAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.resetAll();
    });
  }

  update(player, harvestSystem) {
    if (!this.enabled) return;
    if (this.btnDodge) {
      this.btnDodge.classList.toggle('cooldown', player.dodgeCooldown > 0);
    }
    if (this.btnSurge) {
      this.btnSurge.classList.toggle('ready', player.radiation >= 35);
      this.btnSurge.classList.toggle('cooldown', player.radiation < 35);
    }
    if (this.btnHarvest) {
      this.btnHarvest.classList.toggle('ready', harvestSystem.hasTarget);
      this.btnHarvest.classList.toggle('cooldown', !harvestSystem.hasTarget);
    }
  }
}
