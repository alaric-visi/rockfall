import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

/**
 * A gentle CRT look: slight barrel curvature, scanlines, a touch of RGB fringing and a vignette.
 * WebGL only (the game always asks for WebGL first).
 */
const fragment = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform float uTime;
uniform float uLinePeriod;
uniform float uCurve;

void main(void)
{
  // Normalised screen position (0..1) of this pixel within the filtered area.
  vec2 toUv = uInputSize.xy / uOutputFrame.zw;
  vec2 uv = vTextureCoord * toUv;

  // Barrel distortion around the centre.
  vec2 c = uv * 2.0 - 1.0;
  c *= 1.0 + uCurve * dot(c, c);
  uv = c * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    finalColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 tc = uv / toUv;
  float fringe = 0.0012 * (0.5 + length(c));
  vec4 col;
  col.r = texture(uTexture, tc + vec2(fringe, 0.0) / toUv).r;
  col.g = texture(uTexture, tc).g;
  col.b = texture(uTexture, tc - vec2(fringe, 0.0) / toUv).b;
  col.a = 1.0;

  // Scanlines in output pixels, with a slow roll.
  float line = 0.5 + 0.5 * sin((gl_FragCoord.y + uTime * 18.0) * 6.2831853 / uLinePeriod);
  col.rgb *= 0.86 + 0.14 * line;

  // Vignette and a hint of flicker.
  float v = smoothstep(1.25, 0.35, length(c));
  col.rgb *= mix(0.55, 1.0, v) * (0.985 + 0.015 * sin(uTime * 50.0));

  // Lift the brights a little to compensate for the darkening.
  col.rgb = pow(col.rgb, vec3(0.93)) * 1.06;
  finalColor = col;
}
`;

export class CrtFilter extends Filter {
  constructor(linePeriod: number) {
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'crt-filter' }),
      resources: {
        crtUniforms: new UniformGroup({
          uTime: { value: 0, type: 'f32' },
          uLinePeriod: { value: linePeriod, type: 'f32' },
          uCurve: { value: 0.035, type: 'f32' },
        }),
      },
    });
  }

  set time(t: number) {
    (this.resources.crtUniforms as UniformGroup).uniforms.uTime = t;
  }

  set linePeriod(px: number) {
    (this.resources.crtUniforms as UniformGroup).uniforms.uLinePeriod = px;
  }
}
