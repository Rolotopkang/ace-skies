// 体积云：在低分辨率下对云层做光线步进，再按深度合成回主画面
import * as THREE from 'three'; import { ATMO, atmoU } from './atmo.js';
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
export const cloudMat = (n3) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, defines: { STEPS: 150 }, uniforms: atmoU({ n3: { value: n3 }, tD: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2() }, uFrame: { value: 0 } }), vertexShader: VS, fragmentShader: /* glsl */`
precision highp sampler3D; varying vec2 vUv; layout( location = 0 ) out vec4 oC; layout( location = 1 ) out vec4 oD; uniform sampler3D n3; uniform sampler2D tD; uniform mat4 uInv; uniform vec3 uCam; uniform vec2 uNF; uniform float uFrame;
${ATMO.replace(/texture2D/g, 'texture')}
float rm( float v, float a, float b ) { return clamp( ( v - a ) / ( b - a ), 0., 1. ); }
float cv( vec2 p ) { return smoothstep( 1. - uCloud.z, 1. - uCloud.z + .42, textureLod( tWeather, p * uCloud.w + uWind, 0. ).r ); }
float dens( vec3 p, float c, float lod ) {
  float h = ( p.y - uCloud.x ) / ( uCloud.y - uCloud.x ); if ( h <= 0. || h >= 1. ) return 0.; float top = .22 + .78 * c, g = smoothstep( 0., .09, h ) * ( 1. - smoothstep( top * .55, top, h ) ); vec3 q = p + vec3( uWind.x, 0., uWind.y ) * 9000.;
  float b = textureLod( n3, q * vec3( 1., 1.25, 1. ) / 3900., 0. ).r, d = rm( b * g, 1. - c * .82, 1. ); if ( d <= 0. || lod > .5 ) return d;
  vec4 e = textureLod( n3, q / 790., 0. ); float f = e.g * .6 + e.b * .4; if ( lod < -.5 ) f = mix( f, textureLod( n3, q.zxy / 210., 0. ).g, .3 ); return rm( d, f * .62 * ( 1. - d * .5 ), 1. ) * 1.3; }
float hg( float c, float g ) { float k = 1. + g * g - 2. * g * c; return ( 1. - g * g ) / ( k * sqrt( k ) ); }
void main() {
  vec4 w = uInv * vec4( vUv * 2. - 1., 1., 1. ); vec3 rd = normalize( w.xyz / w.w - uCam ); float z = texture( tD, vUv ).r; vec4 pw = uInv * vec4( vUv * 2. - 1., z * 2. - 1., 1. ); float far = z >= 1. ? 6e4 : length( pw.xyz / pw.w - uCam );
  float b = uCloud.x, t = uCloud.y, t0 = 0., t1 = far, a0 = ( b - uCam.y ) / rd.y, a1 = ( t - uCam.y ) / rd.y; oC = vec4( 0., 0., 0., 1. ); oD = vec4( 6e4 );
  if ( abs( rd.y ) < 1e-4 ) { if ( uCam.y < b || uCam.y > t ) return; } else { t0 = max( 0., min( a0, a1 ) ); t1 = min( far, max( a0, a1 ) ); } t1 = min( t1, 5e4 ); if ( t1 <= t0 ) return;
  float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + uFrame * .618 ), mu = dot( rd, uSun ), ph = mix( hg( mu, .62 ), hg( mu, -.18 ), .45 ) * .42 + .16;
  float s = t0, T = 1., zd = 0., zw = 0.; vec3 C = vec3( 0. ), ambT = uZen * .5 + uHorB * .42, ambB = uHorB * .3 + uZen * .2 + uSunCol * .022 + .4 * uFlash; s += max( 30., t0 * .013 ) * j;
  for ( int i = 0; i < STEPS; i++ ) {
    if ( s >= t1 || T < .012 ) break; float dt = max( 30., s * .013 ); vec3 p = uCam + rd * s; float c = cv( p.xz ); if ( c < .02 ) { s += dt * 3.; continue; }
    float d = dens( p, c, s > 30000. ? 1. : s < 3500. ? -1. : 0. ); if ( d <= .004 ) dt *= 1.4;
    else { float od = 0., l = 48.; vec3 q = p; for ( int k = 0; k < 5; k++ ) { q += uSun * l; od += dens( q, cv( q.xz ), k > 1 ? 1. : 0. ) * l; l *= 1.75; }
      d *= .1 + .9 * smoothstep( 80., 1300., s ); float h = ( p.y - b ) / ( t - b ), sg = d * .032, tr = exp( -sg * dt ), be = exp( -od * .026 ) * .8 + exp( -od * .0045 ) * .24; be *= 1. - .6 * exp( -d * 9. ) * ( 1. - max( mu, 0. ) * .7 );
      float ao = exp( -1.1 * dens( p + vec3( 0., 170., 0. ), c, 1. ) ); vec3 S = uSunCol * be * ph * ( .5 + .34 * ao ) + ( .34 + .66 * ao ) * mix( ambB, ambT, smoothstep( 0., .75, h ) ) * 1.05; float g = T * ( 1. - tr ); C += S * g; zd += s * g; zw += g; T *= tr; } s += dt; }
  if ( zw > 0. ) { zd /= zw; float f = fogAmt( uCam + rd * zd, uCam ); C = mix( C, fogCol( rd ) * ( 1. - T ), f ); float e = smoothstep( 3e4, 4.8e4, zd ); C *= 1. - e; T = mix( T, 1., e ); oD = vec4( zd ); } oC = vec4( C, T ); }` });
// 时间累积：把上一帧的云按相机运动重投影后混合，消除步进噪点
export const taaMat = () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tZ: { value: null }, hC: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, vertexShader: VS, fragmentShader: /* glsl */`varying vec2 vUv; layout( location = 0 ) out vec4 oC; layout( location = 1 ) out vec4 oD; uniform sampler2D tC, tZ, hC; uniform mat4 uInv, uPrev; uniform vec3 uCam; uniform vec2 px; uniform float k;
void main() { vec4 c = texture( tC, vUv ), lo = c, hi = c, m = c; float z = texture( tZ, vUv ).r; for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) if ( i != 0 || j != 0 ) { vec2 u = vUv + vec2( i, j ) * px; vec4 q = texture( tC, u ); lo = min( lo, q ); hi = max( hi, q ); m += q; z = min( z, texture( tZ, u ).r ); } m /= 9.;
 vec4 w = uInv * vec4( vUv * 2. - 1., 1., 1. ); vec3 rd = normalize( w.xyz / w.w - uCam ); vec4 p = uPrev * vec4( uCam + rd * min( z, 4e4 ), 1. ); vec2 u = p.xy / p.w * .5 + .5; float a = k; if ( p.w <= 0. || any( lessThan( u, vec2( 0. ) ) ) || any( greaterThan( u, vec2( 1. ) ) ) ) a = 1.; vec4 h = clamp( texture( hC, u ), lo, hi ); oC = a >= 1. ? m : mix( h, c, a ); oD = vec4( z ); }` });
export const compMat = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, tC: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, on: { value: 1 } }, vertexShader: VS, fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D t, tC, tD; uniform vec2 res, uNF; uniform float on;
float lin( float z ) { return uNF.x * uNF.y / ( uNF.y - z * ( uNF.y - uNF.x ) ); }
void main() { vec3 c = texture2D( t, vUv ).rgb; if ( on > .5 ) { float z = lin( texture2D( tD, vUv ).r ); vec4 s = vec4( 0. ); float w = 0.; vec2 q = vUv * res - .5, b = floor( q + .5 ); for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) { vec2 o = b + vec2( i, j ), u = ( o + .5 ) / res, d = abs( o - q ); float k = max( 0., 1.55 - d.x ) * max( 0., 1.55 - d.y ), zz = lin( texture2D( tD, u ).r ); k *= 1. / ( .02 + abs( zz - z ) / max( z, 1. ) ); s += texture2D( tC, u ) * k; w += k; } s /= w; c = c * s.a + s.rgb; } gl_FragColor = vec4( c, 1. ); }` });
