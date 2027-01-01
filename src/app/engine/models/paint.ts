import { MeshLambertMaterial, Vector4, WebGLProgramParametersWithUniforms } from 'three';

/** Nivel de detalle con el que se construye y se pinta: 0 bajo, 1 medio, 2 alto */
export let detail: 0 | 1 | 2 = 1;
export const setDetail = (level: 0 | 1 | 2) => (detail = level);

/*
 * En una gráfica modesta lo caro son los píxeles: el césped llena la pantalla y Lambert recalcula en cada uno todas las
 * luces y la niebla. Aquí eso se hace en los vértices, ya en sRGB, y al píxel solo le queda multiplicar por la textura y
 * mirar una vez el mapa de sombras. Con formas tan suaves casi no se distingue.
 */
const VERTEX = /* glsl */ `
uniform vec3 diffuse;
uniform vec3 emissive;
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
#endif
varying vec3 vShade;
varying vec3 vLit;
#ifdef USE_MAP
  varying vec3 vMist;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <shadowmap_pars_vertex>
// Las mismas luces que reparte Three.js; su bloque lights_pars_begin solo compila en el sombreador de píxeles
uniform vec3 ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
  struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
  uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
#if NUM_DIR_LIGHTS > 0
  struct DirectionalLight { vec3 direction; vec3 color; };
  uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
#if NUM_POINT_LIGHTS > 0
  struct PointLight { vec3 position; vec3 color; float distance; float decay; };
  uniform PointLight pointLights[NUM_POINT_LIGHTS];
#endif

vec3 screen(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(0.41666)) - 0.055, step(0.0031308, c));
}

void main() {
  #include <uv_vertex>
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>

  vec3 n = normalize(transformedNormal);
  vec3 soft = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    soft += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 * dot(n, hemisphereLights[0].direction) + 0.5);
  #endif
  #if NUM_POINT_LIGHTS > 0
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 to = pointLights[i].position - mvPosition.xyz;
      float far = length(to);
      float fade = pow2(saturate(1.0 - pow4(far / pointLights[i].distance))) / max(pow(far, pointLights[i].decay), 0.01);
      soft += pointLights[i].color * max(dot(n, to / far), 0.0) * fade;
    }
  #endif
  vec3 sun = vec3(0.0);
  #if NUM_DIR_LIGHTS > 0
    sun = directionalLights[0].color * max(dot(n, directionalLights[0].direction), 0.0);
  #endif
  vec3 tint = diffuse;
  #ifdef USE_COLOR
    tint *= vColor.rgb;
  #endif
  vShade = screen(tint * soft * RECIPROCAL_PI + emissive);
  vLit = screen(tint * (soft + sun) * RECIPROCAL_PI + emissive);
  #ifdef USE_FOG
    float mist = smoothstep(fogNear, fogFar, -mvPosition.z);
    vec3 haze = screen(fogColor) * mist;
    vShade *= 1.0 - mist;
    vLit *= 1.0 - mist;
    #ifdef USE_MAP
      vMist = haze;
    #else
      vShade += haze;
      vLit += haze;
    #endif
  #elif defined(USE_MAP)
    vMist = vec3(0.0);
  #endif
}
`;

const FRAGMENT = /* glsl */ `
uniform float opacity;
varying vec3 vShade;
varying vec3 vLit;
#ifdef USE_MAP
  uniform sampler2D map;
  varying vec2 vMapUv;
  varying vec3 vMist;
#endif
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform bool receiveShadow;
  uniform sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
  varying vec4 vDirectionalShadowCoord[NUM_DIR_LIGHT_SHADOWS];
#endif

void main() {
  vec3 color = vLit;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 at = vDirectionalShadowCoord[0].xyz;
    if (receiveShadow && all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)))) {
      color = mix(vShade, vLit, texture(directionalShadowMap[0], vec3(at.xy, at.z - 0.0008)));
    }
  #endif
  #ifdef USE_MAP
    color = color * texture2D(map, vMapUv).rgb + vMist;
  #endif
  gl_FragColor = vec4(color, opacity);
}
`;

/** Como MeshLambertMaterial, pero barato en Bajo y Medio. Sus texturas van sin espacio de color en esos niveles: ver `mapSpace`. */
export class Paint extends MeshLambertMaterial {
  override onBeforeCompile(shader: WebGLProgramParametersWithUniforms): void {
    if (detail === 2) return;
    shader.vertexShader = VERTEX;
    shader.fragmentShader = FRAGMENT;
  }

  override customProgramCacheKey(): string {
    return detail === 2 ? 'completo' : 'barato';
  }
}

/** Ventana por la que se ve lo que tapan los árboles: centro y radio en píxeles, y profundidad a partir de la que ya no se abre */
export const peep = { value: new Vector4(0, 0, 1, 0) };

/** Lo mismo para los árboles, que se deshacen en puntitos cuando se ponen delante de lo que sigue la cámara */
export class Leafy extends Paint {
  override onBeforeCompile(shader: WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms['peep'] = peep;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', /* glsl */ `
uniform vec4 peep;
void main() {
  if (gl_FragCoord.z < peep.w) {
    float away = distance(gl_FragCoord.xy, peep.xy) / peep.z;
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (grain > smoothstep(0.55, 1.0, away)) discard;
  }
`);
  }

  override customProgramCacheKey(): string {
    return super.customProgramCacheKey() + '-hojas';
  }
}
