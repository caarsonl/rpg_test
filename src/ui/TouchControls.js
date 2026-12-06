export class TouchControls {
  constructor(canvas, player, harvestSystem) {
    this.canvas = canvas;
    this.player = player;
    this.harvestSystem = harvestSystem;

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

    this.joyPointerId = null;
    this.joyMaxRadius = 44;
    this.camPointers = new Map();
    this.lastPinchDist = null;

    this._applyEnabledState();
    this._bindJoystick();
    this._bindActionButtons();
    this._bindCameraTouch();
  }

  _applyEnabledState() {
    document.body.classList.toggle('touch-active', this.enabled);
    if (this.btnToggle) {
      this.btnToggle.textContent = this.enabled ? 'TOUCH: ON' : 'TOUCH: OFF';
    }
  }

  _resetJoystick() {
    this.joyPointerId = null;
    this.move.forward = 0;
    this.move.right = 0;
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate(-50%, -50%)';
    }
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

  _bindJoystick() {
    if (!this.joyBase) return;

    this.joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyBase.setPointerCapture?.(e.pointerId);
      this._updateJoystickFromClient(e.clientX, e.clientY);
    });

    this.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this._updateJoystickFromClient(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this._resetJoystick();
    };
    this.joyBase.addEventListener('pointerup', endJoy);
    this.joyBase.addEventListener('pointercancel', endJoy);
    this.joyBase.addEventListener('lostpointercapture', endJoy);
    window.addEventListener('blur', () => {
      this._resetJoystick();
      this.camPointers.clear();
      this.lastPinchDist = null;
      this.harvestSystem.touchHolding = false;
    });
  }

  _bindTapButton(el, onPress) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('pressed');
      onPress();
    });
    const release = () => el.classList.remove('pressed');
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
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
      let harvestPointerId = null;
      this.btnHarvest.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        harvestPointerId = e.pointerId;
        this.btnHarvest.setPointerCapture?.(e.pointerId);
        this.btnHarvest.classList.add('pressed');
        this.harvestSystem.touchHolding = true;
      });
      const stopHarvest = (e) => {
        if (harvestPointerId !== null && e.pointerId !== harvestPointerId) return;
        harvestPointerId = null;
        this.btnHarvest.classList.remove('pressed');
        this.harvestSystem.touchHolding = false;
      };
      this.btnHarvest.addEventListener('pointerup', stopHarvest);
      this.btnHarvest.addEventListener('pointercancel', stopHarvest);
      this.btnHarvest.addEventListener('lostpointercapture', stopHarvest);
    }

    if (this.btnRespawn) {
      this.btnRespawn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.player.respawn();
      });
    }

    if (this.btnToggle) {
      this.btnToggle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.enabled = !this.enabled;
        if (!this.enabled) {
          this._resetJoystick();
          this.harvestSystem.touchHolding = false;
        }
        this._applyEnabledState();
      });
    }
  }

  _bindCameraTouch() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault();
      this.camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.canvas.setPointerCapture?.(e.pointerId);
      if (this.camPointers.size === 2) {
        const pts = [...this.camPointers.values()];
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || !this.camPointers.has(e.pointerId)) return;
      e.preventDefault();
      const prev = this.camPointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.camPointers.size === 1) {
        this.player.orbitBy(-dx * 0.0055, dy * 0.0045);
      } else if (this.camPointers.size === 2) {
        const pts = [...this.camPointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist !== null) {
          this.player.zoomBy((this.lastPinchDist - dist) * 0.025);
        }
        this.lastPinchDist = dist;
      }
    });

    const endCam = (e) => {
      if (!this.camPointers.has(e.pointerId)) return;
      this.camPointers.delete(e.pointerId);
      if (this.camPointers.size < 2) this.lastPinchDist = null;
    };
    this.canvas.addEventListener('pointerup', endCam);
    this.canvas.addEventListener('pointercancel', endCam);
    this.canvas.addEventListener('lostpointercapture', endCam);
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
