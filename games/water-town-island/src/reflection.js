import * as THREE from 'three';

// A reflected perspective camera with an oblique near plane at the canal.
// Its last view-projection matrix stays paired with the texture between passes.
export class CanalMirror {
  constructor(renderer, scene, water) {
    this.renderer = renderer;
    this.scene = scene;
    this.water = water;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      stencilBuffer: false
    });
    this.target.texture.name = 'Canal reflection';
    water.material.uniforms.uMirror.value = this.target.texture;
    this.eye = new THREE.PerspectiveCamera();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.direction = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.corner = new THREE.Vector4();
    this.lastView = new THREE.Matrix4();
    this.lastProjection = new THREE.Matrix4();
    this.lastTime = -Infinity;
  }
  resize(w, h) {
    const scale = Math.min(0.65, 880 / w, 640 / h);
    this.target.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    this.lastTime = -Infinity;
  }
  render(camera, time, dirty) {
    camera.updateMatrixWorld();
    if (
      !dirty &&
      time - this.lastTime < 1 / 30 &&
      this.lastView.equals(camera.matrixWorld) &&
      this.lastProjection.equals(camera.projectionMatrix)
    )
      return;
    const eye = this.eye;
    eye.position.setFromMatrixPosition(camera.matrixWorld).reflect(this.normal);
    this.direction.set(0, 0, -1).transformDirection(camera.matrixWorld).reflect(this.normal);
    eye.up.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(this.normal);
    eye.lookAt(this.look.copy(eye.position).add(this.direction));
    eye.near = camera.near;
    eye.far = camera.far;
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    // Slightly submerge the cut to keep the masonry at the waterline continuous.
    this.plane.set(this.normal, 0.012).applyMatrix4(eye.matrixWorldInverse);
    const n = this.plane.normal;
    this.clip.set(n.x, n.y, n.z, this.plane.constant);
    this.corner
      .set(Math.sign(n.x) || 1, Math.sign(n.y) || 1, 1, 1)
      .applyMatrix4(camera.projectionMatrixInverse);
    const denom = this.clip.dot(this.corner);
    if (Math.abs(denom) < 1e-6) return;
    this.clip.multiplyScalar(2 / denom);
    const p = eye.projectionMatrix.elements;
    p[2] = this.clip.x;
    p[6] = this.clip.y;
    p[10] = this.clip.z + 1;
    p[14] = this.clip.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    this.water.material.uniforms.uMirrorVP.value.multiplyMatrices(
      eye.projectionMatrix,
      eye.matrixWorldInverse
    );
    const renderer = this.renderer,
      previous = renderer.getRenderTarget();
    const shadowPending = renderer.shadowMap.needsUpdate;
    try {
      this.water.visible = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, eye);
    } finally {
      this.water.visible = true;
      renderer.setRenderTarget(previous);
      renderer.shadowMap.needsUpdate = shadowPending;
    }
    this.lastView.copy(camera.matrixWorld);
    this.lastProjection.copy(camera.projectionMatrix);
    this.lastTime = time;
  }
}
