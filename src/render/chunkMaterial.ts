import * as THREE from 'three';

export function createChunkMaterial(atlas: THREE.Texture, translucent: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uDaylight: { value: 1.0 },
      uFogColor: { value: new THREE.Vector3(0.6, 0.8, 1.0) },
      uFogNear: { value: 60 }, uFogFar: { value: 90 },
      uAlphaTest: { value: translucent ? 0.0 : 0.5 },
      uOpacity: { value: translucent ? 0.72 : 1.0 },
    },
    vertexShader: /* glsl */`
      attribute float aSky; attribute float aBlock; attribute float aShade;
      uniform float uDaylight;
      varying vec2 vUv; varying float vLight; varying float vFogDepth; varying float vBlockL;
      float curve(float l) { return pow(0.8, (1.0 - l) * 15.0); }
      void main() {
        vUv = uv;
        float sky = curve(aSky) * uDaylight;
        float blk = curve(aBlock) * step(0.01, aBlock);
        vBlockL = blk;
        vLight = max(max(sky, blk), 0.04) * aShade;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uAtlas; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
      uniform float uAlphaTest; uniform float uOpacity;
      varying vec2 vUv; varying float vLight; varying float vFogDepth; varying float vBlockL;
      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < uAlphaTest) discard;
        vec3 warm = mix(vec3(1.0), vec3(1.0, 0.85, 0.65), clamp(vBlockL - vLight * 0.5, 0.0, 1.0) * 0.5);
        vec3 col = tex.rgb * vLight * warm;
        float f = smoothstep(uFogNear, uFogFar, vFogDepth);
        gl_FragColor = vec4(mix(col, uFogColor, f), tex.a * uOpacity);
      }`,
    transparent: translucent,
    depthWrite: !translucent,
    side: THREE.FrontSide,
  });
}

/** Light curve shared with the shader, for entities. */
export function lightCurve(l: number): number {
  return Math.pow(0.8, (1 - l) * 15);
}
