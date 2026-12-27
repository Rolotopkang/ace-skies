// 天空与大气：所有材质共用同一套颜色，远处景物自然融进天际
import * as THREE from 'three';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), u = (v) => ({ value: v });
export const G = { uSun: u(V3(0, 1, 0)), uSunCol: u(V3(1, 1, 1)), uZen: u(V3()), uHor: u(V3()), uHorB: u(V3()), uGlow: u(V3()), uFog: u(new THREE.Vector4(1 / 30000, 2600, 1, 0)), uTime: u(0), uNight: u(0), tWeather: u(null), uCloud: u(new THREE.Vector4(1300, 3100, .5, 1 / 26000)), uWind: u(new THREE.Vector2()), uCamP: u(V3()), uFlash: u(0) };
const hex = (r, g, b, k = 1) => [r * k, g * k, b * k];
// el 太阳高度角，az 方位角；cloud: [底, 顶, 覆盖]
export const TOD = {
  day: { el: 33, az: 212, sun: hex(1, .89, .71, 5.2), zen: hex(.052, .185, .52), hor: hex(.60, .70, .82), horB: hex(.36, .57, .86), glow: hex(1.05, .98, .86, .8), fog: 1 / 30000, exp: 1.02, night: 0, cloud: [2300, 4500, .44], env: 1 },
  dawn: { el: 12, az: 118, sun: hex(1, .69, .44, 4.4), zen: hex(.1, .2, .43), hor: hex(1.02, .66, .47), horB: hex(.42, .5, .7), glow: hex(1.2, .68, .38, 1), fog: 1 / 23000, exp: 1.2, night: .12, cloud: [2200, 4200, .46], env: 1 },
  dusk: { el: 8, az: 247, sun: hex(1, .57, .28, 4.8), zen: hex(.085, .15, .36), hor: hex(1.12, .56, .3), horB: hex(.36, .38, .58), glow: hex(1.4, .62, .25, 1.1), fog: 1 / 24000, exp: 1.3, night: .25, cloud: [2300, 4300, .44], env: 1 },
  storm: { el: 34, az: 200, sun: hex(.84, .9, 1, 1.25), zen: hex(.11, .145, .19), hor: hex(.33, .39, .45), horB: hex(.27, .33, .4), glow: hex(.7, .75, .8, .25), fog: 1 / 15000, exp: 1.65, night: .15, cloud: [2000, 4900, .66], env: 1, rain: 1 },
  night: { el: 38, az: 160, sun: hex(.52, .66, 1, .62), zen: hex(.008, .016, .042), hor: hex(.04, .065, .115), horB: hex(.03, .05, .095), glow: hex(.3, .4, .6, .16), fog: 1 / 24000, exp: 2.7, night: 1, cloud: [2350, 4100, .38], env: 1 },
};
export const ATMO = /* glsl */`
uniform vec3 uSun, uSunCol, uZen, uHor, uHorB, uGlow; uniform vec4 uFog, uCloud; uniform float uTime, uNight, uFlash; uniform sampler2D tWeather; uniform vec2 uWind;
vec3 skyGrad( vec3 d ) {
  float y = max( d.y, 0. ), s = dot( d, uSun ), a = clamp( dot( normalize( d.xz + 1e-5 ), normalize( uSun.xz + 1e-5 ) ) * .5 + .5, 0., 1. ), k = max( s, 0. );
  vec3 c = mix( mix( uHorB, uHor, a * a ), uZen, 1. - exp( -y * 4.2 ) );
  return c + uGlow * ( pow( k, 6. ) * .3 * exp( -y * 2. ) + pow( k, 40. ) * .34 + pow( k, 420. ) * 1.1 ) + uFlash * vec3( .5, .6, .8 );
}
float fogAmt( vec3 wp, vec3 cam ) { vec3 v = wp - cam; float d = length( v ), H = uFog.y, dy = v.y / H, k = abs( dy ) < 1e-3 ? 1. : ( 1. - exp( -dy ) ) / dy; return 1. - exp( -uFog.x * d * exp( -max( cam.y, 0. ) / H ) * k ); }
vec3 fogCol( vec3 r ) { return skyGrad( normalize( vec3( r.x, max( r.y, 0. ), r.z ) ) ); }
vec3 aerial( vec3 c, vec3 wp, vec3 cam ) { return mix( c, fogCol( normalize( wp - cam ) ), fogAmt( wp, cam ) ); }
vec3 ambC() { vec3 a = uZen * .6 + uHorB * .34 + uHor * .05; return mix( vec3( dot( a, vec3( .3, .5, .2 ) ) ), a, .5 ) * 1.18; }
float cover( vec2 p ) { return texture2D( tWeather, p * uCloud.w + uWind ).r; }
// 云在地面投下的影子
float cloudShade( vec3 p ) { vec2 q = p.xz + uSun.xz / max( uSun.y, .22 ) * ( uCloud.x + 300. - p.y ); return 1. - .62 * smoothstep( 1. - uCloud.z + .04, 1. - uCloud.z + .4, cover( q ) ) * step( p.y, uCloud.x + 300. ); }
`;
export const atmoU = (o = {}) => ({ uSun: G.uSun, uSunCol: G.uSunCol, uZen: G.uZen, uHor: G.uHor, uHorB: G.uHorB, uGlow: G.uGlow, uFog: G.uFog, uTime: G.uTime, uNight: G.uNight, tWeather: G.tWeather, uCloud: G.uCloud, uWind: G.uWind, uFlash: G.uFlash, ...o });
export function setTod(id, map) {
  const t = TOD[id] || TOD.day, e = t.el * Math.PI / 180, a = t.az * Math.PI / 180; G.uSun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
  for (const [k, v] of [['uSunCol', t.sun], ['uZen', t.zen], ['uHor', t.hor], ['uHorB', t.horB], ['uGlow', t.glow]]) G[k].value.set(...v); G.uFog.value.set(t.fog, id === 'storm' ? 3400 : 2300, 1, 0); G.uNight.value = t.night; const up = { ridge: 800, dune: 200 }[map] || 0; G.uCloud.value.set(t.cloud[0] + up, t.cloud[1] + up, t.cloud[2], 1 / 26000); return t;
}
// 给 three 自带材质加上大气与云影
export function patch(mat, o = {}) {
  const prev = o.edit; mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, atmoU(o.uniforms)); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wp4 = vec4( transformed, 1. );\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvWP = ( modelMatrix * wp4 ).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + ATMO).replace('#include <tonemapping_fragment>', o.noFog ? '' : 'gl_FragColor.rgb = aerial( gl_FragColor.rgb, vWP, cameraPosition );'); prev?.(s);
  }; mat.customProgramCacheKey = () => (o.key || '') + (o.noFog ? 'n' : ''); return mat;
}
// 全屏天空
export function makeSky(sat = 1) {
  const m = new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, side: THREE.BackSide, uniforms: atmoU(), vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position = p.xyww; }', fragmentShader: `varying vec3 vD; ${ATMO}
  float hs( vec3 p ) { p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
  void main() { vec3 d = normalize( vD ), c = skyGrad( d ); if ( d.y < 0. ) c = mix( c, fogCol( d ), 1. ); float s = dot( d, uSun );
    c += uSunCol * mix( smoothstep( .99985, .99996, s ) * 26., smoothstep( .99972, .9998, s ) * 5., uNight ) * ( 1. - smoothstep( .6, .8, uCloud.z ) );
    if ( uNight > .5 && d.y > 0. ) { vec3 q = d * 260., i = floor( q ); float r = hs( i ); if ( r > .985 ) { float f = length( fract( q ) - .5 ); c += vec3( .8, .9, 1. ) * smoothstep( .32, 0., f ) * ( r - .985 ) * 66. * smoothstep( 0., .25, d.y ) * .5; } }
    // 高空卷云
    if ( d.y > .02 ) { vec2 p = d.xz / ( d.y + .12 ); float n = texture2D( tWeather, p * .085 + uWind * .5 ).g * .65 + texture2D( tWeather, p * vec2( .31, .19 ) + .3 ).g * .35; float k = smoothstep( .5, .85, n ) * smoothstep( .02, .25, d.y ) * .4; c = mix( c, uSunCol * .26 + uHor * .5, k ); }
    gl_FragColor = vec4( ${sat < 1 ? `mix( vec3( dot( c, vec3( .3, .5, .2 ) ) ), c, ${sat} )` : 'c'}, 1. ); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
