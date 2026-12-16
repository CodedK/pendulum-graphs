import * as THREE from '../../vendor/three/three.module.min.js'
import { Bloom } from './bloom'
import vertex from './trajectory.vert.glsl?raw'
import fragment from './trajectory.frag.glsl?raw'
import { channels, colorModes, type Look, type View } from './options'
import { type Tape, frameIndex } from '../simulation/tape'
import type { Snapshot } from '../simulation/client'
import { coordinates } from '../physics/engine'
const quad = new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0])
function texture(a: Float32Array, w: number, h: number) {
  const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType)
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}
export interface CameraState {
  zoom: number
  pan: [number, number]
  rotation: [number, number]
}
export const defaultCamera = (): CameraState => ({ zoom: 1, pan: [0, 0], rotation: [-0.72, 0.37] })
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  private bloom = new Bloom()
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private textures: THREE.DataTexture[] = []
  private exact: Float32Array
  private metadata: Float32Array
  private layers: {
    kind: number
    mat: THREE.RawShaderMaterial
    geo: THREE.InstancedBufferGeometry
    mesh: THREE.Mesh
  }[] = []
  private lastSnap: Snapshot | null = null
  private w = 1
  private h = 1
  private dpr = 0
  private lastLabels: number[] | null = null
  constructor(
    canvas: HTMLCanvasElement,
    readonly tape: Tape,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0, 0)
    const n = tape.config.count,
      w = Math.min(this.renderer.capabilities.maxTextureSize, 4096),
      h = Math.ceil(tape.frames.length / (4 * w)),
      history = new Float32Array(w * h * 4)
    if (h > this.renderer.capabilities.maxTextureSize) {
      this.bloom.dispose()
      this.renderer.dispose()
      this.renderer.forceContextLoss()
      throw Error('Trajectory texture exceeds this GPU limit. Reduce the display sample rate.')
    }
    history.set(tape.frames)
    this.exact = new Float32Array(n * 8)
    this.metadata = new Float32Array(n * 4)
    const order = Array.from(tape.offsets.keys()).sort(
        (a, b) => tape.offsets[a] - tape.offsets[b] || a - b,
      ),
      min = tape.offsets[order[0]],
      extent = tape.offsets[order[n - 1]] - min
    for (let i = 0; i < n; i++) {
      this.metadata[4 * i] = extent ? (tape.offsets[i] - min) / extent : 0.5
      this.metadata[4 * i + 2] = order[i]
    }
    this.textures = [texture(history, w, h), texture(this.exact, n * 2, 1), texture(this.metadata, n, 1)]
    for (const kind of [5, 1, 6, 0, 4, 7, 3, 2]) {
      const uniforms: Record<string, { value: unknown }> = {}
      for (const [key, val] of Object.entries({
        historyTex: this.textures[0],
        exactTex: this.textures[1],
        metadataTex: this.textures[2],
        texW: w,
        count: n,
        frameTotal: tape.frameCount,
        kind,
        rate: tape.rate,
        physical: [tape.config.l1, tape.config.l2, tape.config.m1, tape.config.m2],
        gravity: tape.config.g,
      }))
        uniforms[key] = { value: val }
      for (const key of 'startF endF mode colorMode selected exactFlag viewport pan rotation span zoom ageWindow lineWidth alpha persistence zScale timeNow perspectiveOn selectAll wrapped phaseAxes orderStride surfaceStride metallic'.split(
        ' ',
      ))
        uniforms[key] = { value: 0 }
      const mat = new THREE.RawShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        glslVersion: THREE.GLSL3,
        uniforms,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: kind === 6 ? THREE.AdditiveBlending : THREE.NormalBlending,
        forceSinglePass: true,
      })
      const geo = new THREE.InstancedBufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(quad, 3),
      )
      const mesh = new THREE.Mesh(geo, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = this.layers.length
      this.scene.add(mesh)
      this.layers.push({ kind, geo, mat, mesh })
    }
  }
  draw(
    w: number,
    h: number,
    time: number,
    look: Look,
    view: View,
    cam: CameraState,
    snap: Snapshot | null,
    selected: number,
    detail = 1,
    span = this.tape.config.l1 + this.tape.config.l2,
    overrideRatio?: number,
  ) {
    const dpr = overrideRatio ?? Math.min(window.devicePixelRatio || 1, look.quality)
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w
      this.h = h
      this.dpr = dpr
      this.renderer.setPixelRatio(dpr)
      this.renderer.setSize(w, h, false)
    }
    const n = this.tape.config.count,
      last = frameIndex(this.tape, time),
      exact = !!snap && Math.abs(time - snap.observation.time) < 1e-8,
      mode = ['XY plane', 'Space-time', 'X / time', 'Phase plane', 'Phase volume', 'Y / time'].indexOf(
        view,
      )
    if (exact && snap !== this.lastSnap) {
      const xy = coordinates(this.tape.config, snap!.state)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 4; j++) {
          this.exact[8 * i + j] = xy[4 * i + j]
          this.exact[8 * i + j + 4] = snap!.state[4 * i + j]
        }
      this.textures[1].needsUpdate = true
      this.lastSnap = snap
    }
    const labels = snap?.network?.labels ?? null
    if (labels !== this.lastLabels) {
      for (let i = 0; i < n; i++) this.metadata[4 * i + 1] = labels?.[i] ?? 0
      this.textures[2].needsUpdate = true
      this.lastLabels = labels
    }
    const full = mode !== 0 || !look.fade,
      start = full ? 0 : Math.max(0, last - Math.ceil(this.tape.rate * look.trail)),
      segments = last - start,
      all = mode === 3 || mode === 4 ? look.all : true
    const stride = Math.max(1, Math.ceil((segments * (all ? n : 1)) / Math.max(18000, 180000 / detail))),
      group = all ? Math.ceil(n / stride) : 1,
      surfaceStride = Math.max(1, Math.ceil((segments * (n - 1)) / 90000))
    for (const { kind, geo, mat, mesh } of this.layers) {
      const trail = kind === 0 || kind === 4 || kind === 6
      let alpha = look.opacity,
        width = look.thickness,
        instances = segments * group
      if (kind === 5) {
        instances =
          look.fan === 'Ribbon' || look.fan === 'Combined'
            ? Math.ceil(segments / surfaceStride) * (n - 1)
            : 0
        alpha = 0.045
      }
      if (kind === 7) {
        instances = look.fan === 'Endpoint fan' || look.fan === 'Combined' ? n - 1 : 0
        alpha = 0.55
        width = 1.1
      }
      if (kind === 6) {
        alpha = (0.018 * look.glow) / Math.max(1, Math.sqrt(n / 90))
        width = look.thickness + 7 * look.glow
        if (!look.glow) instances = 0
      }
      if (kind === 4) {
        if (!look.jointTrails || mode !== 0) instances = 0
        alpha *= 0.36
      }
      if (kind === 1) {
        instances = mode === 0 && look.rods > 0 ? n * 2 : 0
        alpha = look.rods
        width = look.rodWidth
      }
      if (kind === 2 || kind === 3) {
        instances = look.markers ? (all ? n : 1) : 0
        if (kind === 3 && mode !== 0) instances = 0
        alpha = kind === 2 ? 0.8 : 0.36
        width = kind === 2 ? 3.5 : 2
      }
      if (trail && look.fan === 'Ribbon') instances = 0
      if (look.layers === 'Endpoints only' && kind !== 2) instances = 0
      if (look.layers === 'Trails only' && (kind === 1 || kind === 3)) instances = 0
      mesh.visible = instances > 0
      geo.instanceCount = instances
      if (!instances) continue
      const values = {
        startF: start,
        endF: last,
        mode,
        colorMode: colorModes.indexOf(look.color),
        selected,
        exactFlag: exact ? 1 : 0,
        viewport: [w, h],
        pan: cam.pan,
        rotation: cam.rotation,
        span,
        zoom: cam.zoom,
        ageWindow: Math.max(1 / this.tape.rate, mode === 0 ? look.trail : time),
        lineWidth: width,
        alpha,
        persistence: look.fade ? 0 : 1,
        zScale: look.timeScale,
        timeNow: time,
        perspectiveOn: +look.perspective,
        selectAll: +all,
        wrapped: +look.wrapped,
        phaseAxes: [
          channels.indexOf(look.phaseX),
          channels.indexOf(look.phaseY),
          channels.indexOf(look.phaseZ),
        ],
        orderStride: stride,
        surfaceStride,
        metallic: +look.metallic,
      }
      for (const [k, v] of Object.entries(values)) mat.uniforms[k].value = v
    }
    this.bloom.draw(
      this.renderer,
      this.scene,
      this.camera,
      Math.round(w * dpr),
      Math.round(h * dpr),
      look.glow,
      look.bloomResolution,
    )
  }
  dispose() {
    this.bloom.dispose()
    this.layers.forEach((l) => {
      l.geo.dispose()
      l.mat.dispose()
    })
    this.textures.forEach((t) => t.dispose())
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
