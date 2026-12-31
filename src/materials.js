import * as T from 'three'
import { random } from './terrain.js'
export const noise = (n, seed) => {
  const rng = random(seed),
    grid = Float32Array.from({ length: n * n }, rng)
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    let u = x - i,
      v = y - j
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const a = (i + n * 1024) % n,
      b = (a + 1) % n,
      c = ((j + n * 1024) % n) * n,
      d = (c + n) % (n * n)
    return (grid[a + c] * (1 - u) + grid[b + c] * u) * (1 - v) + (grid[a + d] * (1 - u) + grid[b + d] * u) * v
  }
}
function maps(mode) {
  const n = 256,
    perlin = noise(n, 844),
    rng = random(13)
  const fields = Array.from({ length: 4 }, () => new Uint8Array(n * n * 4)),
    height = new Float32Array(n * n)
  const stone = mode === 'stone',
    grass = mode === 'grass'
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      let z = 0.35 * (rng() - 0.5)
      for (let s = 4; s <= 128; s *= 2) z += (perlin((x * s) / n, (y * s) / n) - 0.5) * (grass ? 0.52 : 0.22)
      if (stone && (y % 64 < 4 || (x + Math.floor(y / 64) * 64) % 128 < 3)) z -= 0.58
      const grey = Math.min(255, Math.max(45, 214 + z * (grass ? 109 : stone ? 136 : 89)))
      fields[0].set([grey, grey, grey, 255], 4 * i)
      const rough = T.MathUtils.clamp(199 + z * 102, 102, 255)
      fields[1].set([rough, rough, rough, 255], 4 * i)
      fields[3].set([T.MathUtils.clamp(248 + z * 86, 102, 255), 255, 255, 255], 4 * i)
      height[i] = z
    }
  for (let i = 0; i < n * n; i++) {
    const du = height[i] - height[(i + 1) % (n * n)],
      dv = height[i] - height[(i + n) % (n * n)]
    fields[2].set([128 + du * 67, 128 + dv * 67, 255, 255], i * 4)
  }
  const [map, roughnessMap, normalMap, aoMap] = fields.map((data) => {
    const tex = new T.DataTexture(data, n, n)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.magFilter = T.LinearFilter
    tex.generateMipmaps = true
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.anisotropy = 16
    tex.needsUpdate = true
    return tex
  })
  return { map, roughnessMap, normalMap, aoMap }
}
export function materials() {
  const terrain = (mode) =>
    new T.MeshStandardMaterial({
      ...maps(mode),
      vertexColors: true,
      roughness: 1,
      normalScale: new T.Vector2(0.41, 0.41),
      envMapIntensity: 0.19,
      side: T.DoubleSide,
    })
  const cutaway = { value: 0 }
  const leaves = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.cutaway = cutaway
    shader.vertexShader =
      'varying vec3 leafPos;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      #include <worldpos_vertex>
      leafPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`,
      )
    shader.fragmentShader =
      `varying vec3 leafPos; uniform float cutaway;
      float fleck(vec2 p){
        vec2 q=floor(p);
        return fract(52.982*fract(dot(q,vec2(.06711,.005838))));
      }
      ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(cutaway>0. && distance(leafPos,cameraPosition)<cutaway)discard;
      vec2 st=leafPos.xy+leafPos.z*vec2(.76,.28);
      float speckle=fleck(st*vec2(7.,14.))+fleck(st*vec2(17.,32.));
      outgoingLight*=.8+.16*speckle+.31*step(1.37,speckle);
      outgoingLight+=vec3(.046,.062,.009)*step(1.65,speckle);
      float tone = dot(outgoingLight,vec3(.24,.67,.09));
      outgoingLight *= mix(.82,1.04,smoothstep(.076,.094,tone));
      outgoingLight *= mix(.92,1.05,smoothstep(.19,.22,tone));
      #include <opaque_fragment>`,
      )
  }
  return {
    cutaway,
    asphalt: terrain('asphalt'),
    turf: terrain('grass'),
    stone: terrain('stone'),
    paint: new T.MeshLambertMaterial({ color: 0xfff8e1 }),
    grass: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    leaves,
    posts: new T.MeshLambertMaterial(),
  }
}
