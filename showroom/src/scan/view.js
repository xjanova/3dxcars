// Shows a scanned car: real shape, real photographs. From any place it uses the two pictures taken nearest to where you look from.
import * as THREE from 'three';
import { unpack } from './wrap.js';

const BINS = 48, TAU = Math.PI * 2;
const VERT = 'attribute vec3 tint;varying vec3 P,N,T;void main(){P=position;N=normal;T=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FRAG = (n) => `varying vec3 P,N,T;uniform sampler2D map,deep;uniform vec2 dz[${n}];uniform vec4 m[${n * 3}];uniform vec4 cam[${n}];uniform vec4 box[${n}];uniform vec3 eye;uniform float far,gain,fade;uniform int near[${BINS}];
vec2 at(int i,vec3 q){vec4 p=vec4(q,1.);return vec2(dot(m[i*3],p),dot(m[i*3+1],p))/dot(m[i*3+2],p);}
float inside(int i,vec2 u){vec4 b=box[i];vec2 e=min(u-b.xy,b.zw-u)/(b.zw-b.xy);return smoothstep(.0,.012,min(e.x,e.y));}
// is something else of the car in between, like the mirror in front of the door?
float open(int i,vec2 u,float f){float z=dot(m[i*3+2],vec4(P,1.))-dz[i].x-texture2D(deep,u).r*dz[i].y,b=.06+.03/max(f,.2);return 1.-smoothstep(b,b*1.6,z);}
void main(){
  // past the edge of a wheel arch one looks into the car: dark in there, not the scenery behind it
  if(!gl_FrontFacing){gl_FragColor=vec4(vec3(.004),fade);return;}
  vec2 d=eye.xz-P.xz;float l=length(d);d=l>.01?d/l:vec2(1.,0.);vec3 n=normalize(N);
  // a panel seen edge-on is a smear in the nearest picture, so lean towards a picture that faces it
  float nl=length(n.xz);if(nl>.2){vec2 h=n.xz/nl;float g=1.-clamp(dot(h,d),0.,1.);d=normalize(d+h*nl*g*g*.9);}
  float b=dot(P.xz,d);vec2 q=P.xz+d*(-b+sqrt(max(0.,b*b+far*far-dot(P.xz,P.xz))));
  int k=int(floor(mod(atan(q.y,q.x)/${TAU.toFixed(6)}+1.,1.)*${BINS}.));k=clamp(k,0,${BINS - 1});int i=near[k],j=i+1;if(j==${n})j=0;
  vec2 a=normalize(cam[i].xz-P.xz),c=normalize(cam[j].xz-P.xz);float x=abs(atan(a.x*d.y-a.y*d.x,dot(a,d))),y=abs(atan(c.x*d.y-c.y*d.x,dot(c,d)));
  // the table is coarse: step over when the eye is already past the second picture
  float s=(a.x*c.y-a.y*c.x),r=(c.x*d.y-c.y*d.x);if(s*r>0.&&y<x){i=j;j=i+1;if(j==${n})j=0;a=c;x=y;c=normalize(cam[j].xz-P.xz);y=abs(atan(c.x*d.y-c.y*d.x,dot(c,d)));}
  float fi=dot(n,normalize(cam[i].xyz-P)),fj=dot(n,normalize(cam[j].xyz-P)),t=y/(x+y+1e-4),w=smoothstep(.15,.85,t),z=smoothstep(.44,.56,t),si=smoothstep(-.02,.16,fi)+.002,sj=smoothstep(-.02,.16,fj)+.002;
  // a borrowed side shows badges and plates the wrong way round: nose and tail come from the real picture next to it
  float nose=smoothstep(.6,.85,abs(n.x))*.98;si*=1.-cam[i].w*nose;sj*=1.-cam[j].w*nose;
  // light changes softly from picture to picture, but lamps, handles and lines come from one picture only: never a double wheel
  float wi=w*si,wj=(1.-w)*sj,zi=z*si,zj=(1.-z)*sj;
  // steps between neighbouring pixels are worked out by hand, otherwise a line shows where one pair of pictures hands over to the next
  vec3 dx=dFdx(P),dy=dFdy(P);vec2 u=at(i,P),v=at(j,P);float bi=inside(i,u)*open(i,u,fi),bj=inside(j,v)*open(j,v,fj);wi=wi*bi+1e-5;wj=wj*bj+1e-5;zi=zi*bi+1e-5;zj=zj*bj+1e-5;
  vec3 li=textureLod(map,u,4.).rgb,lj=textureLod(map,v,4.).rgb,e=(li*wi+lj*wj)/(wi+wj)+((textureGrad(map,u,at(i,P+dx)-u,at(i,P+dy)-u).rgb-li)*zi+(textureGrad(map,v,at(j,P+dx)-v,at(j,P+dy)-v).rgb-lj)*zj)/(zi+zj);e=max(e,vec3(0.));
  float up=smoothstep(.12,.0,max(fi*step(.05,w),fj*step(.05,1.-w)))*step(0.,n.y);e=mix(e,T,max(up,smoothstep(.02,.0,wi+wj)));if(P.y<.4)e*=mix(1.,.3,smoothstep(.35,.7,-n.y));
  // multisampling pushes the colours a hair below zero at the outline: pow of that is NaN, and one such dot turns the whole lot black through the bloom
  e=clamp(e,vec3(0.),vec3(1.));if(!(e.r+e.g+e.b>=0.))e=vec3(.03);gl_FragColor=vec4(pow(e,vec3(2.2))*gain,fade);}`;

export async function loadScan(url, sheet) {
  const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('scan ' + r.status); return r; }, [buf, tex] = await Promise.all([typeof url === 'string' ? get(url).then((r) => r.arrayBuffer()) : url.arrayBuffer(), typeof sheet === 'string' ? new THREE.TextureLoader().loadAsync(sheet) : Promise.resolve(new THREE.CanvasTexture(sheet))]); return buildScan(await unpack(buf), tex);
}
/** The shape is made anew now and then: puts a point somebody marked earlier back on the surface. @returns the place, or the old one when nothing is near */
export function snap(mesh, p, n, reach = .5) {
  const d = new THREE.Vector3(...n).normalize(), at = new THREE.Vector3(...p), r = new THREE.Raycaster(at.clone().addScaledVector(d, reach), d.clone().negate(), 0, reach * 2), o = new THREE.Mesh(mesh.geometry, SOLID), h = r.intersectObject(o); let best = null; for (const x of h) if (!best || x.point.distanceTo(at) < best.distanceTo(at)) best = x.point; return best ? best.toArray() : p;
}
const SOLID = new THREE.MeshBasicMaterial();
export function buildScan(s, tex) {
  if (!Array.isArray(s.views) || s.views.length < 4 || s.views.length > 40 || s.views.some((v) => v.m?.length !== 12 || v.c?.length !== 3 || v.z?.length !== 2)) throw new Error('scan views');
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3, true)); g.setAttribute('tint', new THREE.BufferAttribute(s.col, 3, true)); g.setIndex(new THREE.BufferAttribute(s.i, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.needsUpdate = true;
  const deep = new THREE.DataTexture(s.deep.d, s.deep.w, s.deep.h, THREE.RedFormat, THREE.UnsignedByteType); deep.minFilter = deep.magFilter = THREE.LinearFilter; deep.unpackAlignment = 1; deep.needsUpdate = true;
  const V = s.views.map((v) => ({ ...v, a: ((Math.atan2(v.c[2], v.c[0]) / TAU) % 1 + 1) % 1 })).sort((a, b) => a.a - b.a), n = V.length, near = [...Array(BINS)].map((_, k) => { const x = (k + .5) / BINS; let i = n - 1; for (let j = 0; j < n; j++) if (V[j].a <= x) i = j; return i; });
  const u = { map: { value: tex }, deep: { value: deep }, dz: { value: V.map((v) => new THREE.Vector2(v.z[0], (v.z[1] - v.z[0]) * 255 / 254)) }, m: { value: V.flatMap((v) => [0, 4, 8].map((o) => new THREE.Vector4(...v.m.slice(o, o + 4)))) }, cam: { value: V.map((v) => new THREE.Vector4(...v.c, v.t ? 1 : 0)) }, box: { value: V.map((v) => new THREE.Vector4(...(v.b || [0, 0, 1, 1]))) }, eye: { value: new THREE.Vector3(5, 1.5, 0) }, far: { value: V.reduce((a, v) => a + Math.hypot(v.c[0], v.c[2]), 0) / n }, near: { value: near }, gain: { value: 1 }, fade: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG(n), side: THREE.DoubleSide })), inv = new THREE.Matrix4(); mesh.castShadow = true; mesh.name = 'scan'; mesh.onBeforeRender = (_r, _s, c) => { u.eye.value.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inv.copy(mesh.matrixWorld).invert()); mesh.material.uniformsNeedUpdate = true; }; mesh.userData.size = s.box; mesh.userData.borrowed = V.filter((v) => v.t).map((v) => Math.round(v.a * 360)); return mesh;
}
