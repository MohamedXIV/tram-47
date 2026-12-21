import { Camera, Effect, PostProcess } from '@babylonjs/core';

const SHADER_NAME = 'tram47Monochrome';

Effect.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
  precision highp float;
  varying vec2 vUV;
  uniform sampler2D textureSampler;
  uniform float uEnabled;
  uniform float uTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main(void) {
    vec4 base = texture2D(textureSampler, vUV);
    vec3 col = base.rgb;

    vec2 centered = vUV - 0.5;
    float dist = dot(centered, centered);
    float vignette = smoothstep(0.68, 0.12, dist);

    if (uEnabled > 0.5) {
      float luma = dot(col, vec3(0.32, 0.56, 0.12));
      luma = clamp((luma - 0.5) * 1.18 + 0.52, 0.0, 1.0);
      vec3 mono = vec3(luma * 1.02, luma * 0.99, luma * 0.94);
      float grain = (hash(vUV * 640.0 + vec2(uTime * 17.0, uTime * 31.0)) - 0.5) * 0.032;
      col = clamp(mono + grain, 0.0, 1.0);
    }

    col *= mix(0.76, 1.0, vignette);
    gl_FragColor = vec4(col, base.a);
  }
`;

export interface MonochromeController {
  postProcess: PostProcess;
  setEnabled: (enabled: boolean) => void;
}

export function attachMonochromePostProcess(
  camera: Camera,
  initialEnabled: boolean
): MonochromeController {
  let enabled = initialEnabled;
  let elapsed = 0;

  const postProcess = new PostProcess(
    'tram47MonochromePP',
    SHADER_NAME,
    ['uEnabled', 'uTime'],
    null,
    1.0,
    camera
  );

  postProcess.onApply = (effect) => {
    elapsed += 0.016;
    effect.setFloat('uEnabled', enabled ? 1.0 : 0.0);
    effect.setFloat('uTime', elapsed);
  };

  return {
    postProcess,
    setEnabled: (value: boolean) => {
      enabled = value;
    },
  };
}
