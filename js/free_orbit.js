// [2026-11-19] Turntable orbit (owner: unlimited 360 yaw, pitch from nearly straight down to well below
// the floor, NO roll, horizon always level, no flips). Drop-in for the OrbitControls API the studio uses
// (target, update(), enabled, enableRotate / enableZoom / enablePan, screenSpacePanning, min/maxDistance,
// min/maxPolarAngle, zoomSpeed, rotateSpeed, touches, mouseButtons, enableDamping / dampingFactor,
// 'change' / 'start' / 'end' events). Yaw is around world +Y (full 360°, no wrap stop). Pitch is a polar
// angle clamped just short of the poles so the camera never flips. camera.up stays world +Y, so the
// horizon is always level and there is no roll. One finger / left mouse orbits, pinch / wheel zooms,
// two-finger / right mouse pans. RESET VIEW calls level() and recenters.
import * as THREE from 'three';

const _off = new THREE.Vector3(), _sph = new THREE.Spherical(), _rt = new THREE.Vector3(), _up = new THREE.Vector3(), _v = new THREE.Vector3();
const POLE = 0.04;   // radians short of the poles — no gimbal flip

export class FreeOrbitControls extends THREE.EventDispatcher {
  constructor(camera, dom) {
    super();
    this.object = camera; this.domElement = dom;
    this.target = new THREE.Vector3();
    this.enabled = true; this.enableRotate = true; this.enableZoom = true; this.enablePan = true; this.screenSpacePanning = true;
    this.minDistance = 0; this.maxDistance = Infinity;
    this.minPolarAngle = POLE; this.maxPolarAngle = Math.PI - POLE;
    this.zoomSpeed = 1; this.rotateSpeed = 1; this.panSpeed = 1; this.enableDamping = false; this.dampingFactor = 0.05;
    this.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this._rot = new THREE.Vector2(); this._pan = new THREE.Vector3(); this._scale = 1;
    this._ptr = new Map(); this._mode = null; this._last = null; this._pinch = 0; this._mid = new THREE.Vector2();
    dom.style.touchAction = 'none';
    this._down = (e) => this.onDown(e); this._move = (e) => this.onMove(e); this._up = (e) => this.onUp(e);
    this._wheel = (e) => this.onWheel(e); this._ctx = (e) => { if (this.enabled) e.preventDefault(); };
    dom.addEventListener('pointerdown', this._down); dom.addEventListener('pointermove', this._move);
    dom.addEventListener('pointerup', this._up); dom.addEventListener('pointercancel', this._up);
    dom.addEventListener('wheel', this._wheel, { passive: false }); dom.addEventListener('contextmenu', this._ctx);
  }
  dispose() { const d = this.domElement; d.removeEventListener('pointerdown', this._down); d.removeEventListener('pointermove', this._move); d.removeEventListener('pointerup', this._up); d.removeEventListener('pointercancel', this._up); d.removeEventListener('wheel', this._wheel); d.removeEventListener('contextmenu', this._ctx); }
  getDistance() { return this.object.position.distanceTo(this.target); }
  // level the camera again (RESET VIEW / framing): up = world +Y
  level() { this.object.up.set(0, 1, 0); }
  _h() { return this.domElement.clientHeight || 1; }
  _action(e) {
    if (e.pointerType === 'mouse') { const b = e.button === 0 ? this.mouseButtons.LEFT : e.button === 1 ? this.mouseButtons.MIDDLE : e.button === 2 ? this.mouseButtons.RIGHT : -1;
      return b === THREE.MOUSE.ROTATE ? (e.shiftKey || e.ctrlKey || e.metaKey ? 'pan' : 'rotate') : b === THREE.MOUSE.PAN ? 'pan' : b === THREE.MOUSE.DOLLY ? 'dolly' : null; }
    return this.touches.ONE === THREE.TOUCH.PAN ? 'pan' : this.touches.ONE === THREE.TOUCH.ROTATE ? 'rotate' : null;
  }
  onDown(e) {
    if (!this.enabled) return;
    try { this.domElement.setPointerCapture(e.pointerId); } catch {}
    this._ptr.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
    if (this._ptr.size === 1) { this._mode = this._action(e); this._last = new THREE.Vector2(e.clientX, e.clientY); this.dispatchEvent({ type: 'start' }); }
    else if (this._ptr.size === 2) { this._mode = 'two'; const [a, b] = [...this._ptr.values()]; this._pinch = a.distanceTo(b); this._mid.copy(a).add(b).multiplyScalar(0.5); }
  }
  onMove(e) {
    if (!this.enabled || !this._ptr.has(e.pointerId)) return;
    this._ptr.get(e.pointerId).set(e.clientX, e.clientY);
    const h = this._h();
    if (this._mode === 'two' && this._ptr.size >= 2) {
      const [a, b] = [...this._ptr.values()], d = a.distanceTo(b), m = a.clone().add(b).multiplyScalar(0.5);
      if (this.enableZoom && this._pinch > 0 && d > 0) this._scale *= Math.pow(this._pinch / d, 1);
      if (this.enablePan && this.touches.TWO !== THREE.TOUCH.DOLLY_ROTATE) this.panBy(m.x - this._mid.x, m.y - this._mid.y);
      this._pinch = d; this._mid.copy(m); return;
    }
    if (!this._last) return;
    const dx = e.clientX - this._last.x, dy = e.clientY - this._last.y; this._last.set(e.clientX, e.clientY);
    if (this._mode === 'rotate' && this.enableRotate) { this._rot.x += 2 * Math.PI * dx / h * this.rotateSpeed; this._rot.y += 2 * Math.PI * dy / h * this.rotateSpeed; }
    else if (this._mode === 'pan' && this.enablePan) this.panBy(dx, dy);
    else if (this._mode === 'dolly' && this.enableZoom) this._scale *= Math.pow(0.95, -dy * 0.1 * this.zoomSpeed);
  }
  onUp(e) {
    this._ptr.delete(e.pointerId); try { this.domElement.releasePointerCapture(e.pointerId); } catch {}
    if (this._ptr.size === 1) { const p = [...this._ptr.values()][0]; this._mode = this.touches.ONE === THREE.TOUCH.PAN ? 'pan' : 'rotate'; this._last = p.clone(); }
    else if (this._ptr.size === 0) { this._mode = null; this._last = null; this.dispatchEvent({ type: 'end' }); }
  }
  onWheel(e) {
    if (!this.enabled || !this.enableZoom) return; e.preventDefault();
    const s = Math.pow(0.95, this.zoomSpeed * Math.min(3, Math.abs(e.deltaY) / 100 || 1)); this._scale *= e.deltaY > 0 ? 1 / s : s;
  }
  panBy(dx, dy) {
    const cam = this.object, h = this._h(), dist = this.getDistance() * Math.tan((cam.fov || 50) / 2 * Math.PI / 180);
    // pan in the camera's screen plane, but keep the vertical axis as world +Y so the horizon stays level
    _rt.set(1, 0, 0).applyQuaternion(cam.quaternion); _rt.y = 0; if (_rt.lengthSq() < 1e-8) _rt.set(1, 0, 0); _rt.normalize();
    _up.set(0, 1, 0);
    this._pan.addScaledVector(_rt, -2 * dx * dist / h * this.panSpeed / (cam.zoom || 1)).addScaledVector(_up, 2 * dy * dist / h * this.panSpeed / (cam.zoom || 1));
  }
  update() {
    const cam = this.object, k = this.enableDamping ? this.dampingFactor : 1;
    _off.copy(cam.position).sub(this.target);
    if (_off.lengthSq() < 1e-12) _off.set(0, 0, 1e-3);
    _sph.setFromVector3(_off);
    let changed = false;
    if (this._rot.lengthSq() > 1e-10) {
      _sph.theta += this._rot.x * k;
      _sph.phi -= this._rot.y * k;
      this._rot.multiplyScalar(1 - k); if (this._rot.lengthSq() < 1e-10) this._rot.set(0, 0); changed = true;
    }
    const lo = Math.max(POLE * 0.5, this.minPolarAngle), hi = Math.min(Math.PI - POLE * 0.5, this.maxPolarAngle);
    const phi = THREE.MathUtils.clamp(_sph.phi, lo, hi);
    if (phi !== _sph.phi) { _sph.phi = phi; changed = true; }
    if (this._scale !== 1) { _sph.radius *= this._scale; this._scale = 1; changed = true; }
    const R = THREE.MathUtils.clamp(_sph.radius, this.minDistance, this.maxDistance);
    if (R !== _sph.radius) { _sph.radius = R; changed = true; }
    if (this._pan.lengthSq() > 1e-12) { _v.copy(this._pan).multiplyScalar(k); this.target.add(_v); this._pan.sub(_v); if (this._pan.lengthSq() < 1e-10) this._pan.set(0, 0, 0); changed = true; }
    cam.up.set(0, 1, 0);
    _v.copy(cam.position); cam.position.copy(this.target).add(_off.setFromSpherical(_sph)); cam.lookAt(this.target);
    if (changed || !_v.equals(cam.position)) this.dispatchEvent({ type: 'change' });
    return changed;
  }
}
