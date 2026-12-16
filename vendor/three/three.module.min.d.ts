export const FloatType:number, RGBAFormat:number,NearestFilter:number,DoubleSide:number,GLSL3:string,NormalBlending:number,AdditiveBlending:number
export class DataTexture{constructor(data:Float32Array,width:number,height:number,format:number,type:number);needsUpdate:boolean;magFilter:number;minFilter:number;dispose():void}
export class InstancedBufferGeometry{instanceCount:number;setAttribute(key:string,attr:BufferAttribute):this;dispose():void}
export class BufferAttribute{constructor(data:Float32Array,size:number)}
export class RawShaderMaterial{constructor(options:Record<string,unknown>);uniforms:Record<string,{value:unknown}>;dispose():void}
export class Mesh{constructor(geometry:InstancedBufferGeometry,material:RawShaderMaterial);frustumCulled:boolean;renderOrder:number;visible:boolean}
export class Scene{add(mesh:Mesh):void}
export class Camera{}
export class WebGLRenderTarget{constructor(w:number,h:number,options:object);texture:object;setSize(w:number,h:number):void;dispose():void}
export class WebGLRenderer{setRenderTarget(t:WebGLRenderTarget|null):void;constructor(options:{canvas:HTMLCanvasElement;alpha:boolean;antialias:boolean;preserveDrawingBuffer:boolean;powerPreference:string});capabilities:{maxTextureSize:number};setPixelRatio(n:number):void;setSize(w:number,h:number,style?:boolean):void;setClearColor(color:number,alpha:number):void;render(scene:Scene,camera:Camera):void;dispose():void;forceContextLoss():void;info:{render:{calls:number;triangles:number};memory:{geometries:number;textures:number}}}

