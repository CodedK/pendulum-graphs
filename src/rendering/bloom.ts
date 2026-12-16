import * as T from '../../vendor/three/three.module.min.js'
const vs = `precision highp float;in vec3 position;out vec2 uv;void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
const blur = `precision highp float;in vec2 uv;out vec4 outColor;uniform sampler2D source;uniform vec2 axis;void main(){vec4 c=texture(source,uv)*.227027;c+=(texture(source,uv+axis*1.384615)+texture(source,uv-axis*1.384615))*.316216;c+=(texture(source,uv+axis*3.230769)+texture(source,uv-axis*3.230769))*.070270;outColor=c;}`
const composite = `precision highp float;in vec2 uv;out vec4 outColor;uniform sampler2D base,halo;uniform float strength;void main(){vec4 a=texture(base,uv),b=texture(halo,uv);outColor=vec4(min(vec3(1.),a.rgb+b.rgb*strength*.62),min(1.,a.a+b.a*strength*.40));}`
/** Separable low-resolution convolution of the rendered radiance. All inputs are simulated geometry. */
export class Bloom {
  private base = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false })
  private horizontal = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false })
  private vertical = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false })
  private geo = new T.InstancedBufferGeometry().setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  )
  private camera = new T.Camera()
  private filter = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vs,
    fragmentShader: blur,
    uniforms: { source: { value: null }, axis: { value: [0, 0] } },
    depthTest: false,
    depthWrite: false,
  })
  private finish = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vs,
    fragmentShader: composite,
    uniforms: {
      base: { value: this.base.texture },
      halo: { value: this.vertical.texture },
      strength: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  })
  private blurScene = new T.Scene()
  private finishScene = new T.Scene()
  constructor() {
    this.geo.instanceCount = 1
    for (const [mat, s] of [
      [this.filter, this.blurScene],
      [this.finish, this.finishScene],
    ] as const) {
      const mesh = new T.Mesh(this.geo, mat)
      mesh.frustumCulled = false
      s.add(mesh)
    }
  }
  draw(
    r: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.Camera,
    w: number,
    h: number,
    intensity: number,
    res: number,
  ) {
    if (!intensity) {
      r.render(scene, camera)
      return
    }
    this.base.setSize(w, h)
    const bw = Math.max(1, Math.round(w * res)),
      bh = Math.max(1, Math.round(h * res))
    this.horizontal.setSize(bw, bh)
    this.vertical.setSize(bw, bh)
    r.setRenderTarget(this.base)
    r.render(scene, camera)
    this.filter.uniforms.source.value = this.base.texture
    this.filter.uniforms.axis.value = [1.8 / bw, 0]
    r.setRenderTarget(this.horizontal)
    r.render(this.blurScene, this.camera)
    this.filter.uniforms.source.value = this.horizontal.texture
    this.filter.uniforms.axis.value = [0, 1.8 / bh]
    r.setRenderTarget(this.vertical)
    r.render(this.blurScene, this.camera)
    this.finish.uniforms.strength.value = intensity
    r.setRenderTarget(null)
    r.render(this.finishScene, this.camera)
  }
  dispose() {
    this.base.dispose()
    this.horizontal.dispose()
    this.vertical.dispose()
    this.geo.dispose()
    this.filter.dispose()
    this.finish.dispose()
  }
}
