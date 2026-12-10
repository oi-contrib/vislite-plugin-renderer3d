/**
 * 顶点布局：position(3) + normal(3) + color(4) + size(1) = 11 floats。
 * aSize 同时承担“图元类型”标记：
 *   正数 -> 散点，按 gl_PointCoord 裁圆；
 *   0    -> 三角形，参与漫反射；
 *   负数 -> 线，跳过光照，直接输出顶点色。
 */
export const VERTEX_SHADER = [
    "attribute vec3 aPosition;",
    "attribute vec3 aNormal;",
    "attribute vec4 aColor;",
    "attribute float aSize;",
    "uniform mat4 uMvp;",
    "uniform float uPointScale;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying float vPointSize;",
    "void main(){",
    "  gl_Position = uMvp * vec4(aPosition, 1.0);",
    "  gl_PointSize = aSize * uPointScale;",
    "  vNormal = aNormal;",
    "  vColor = aColor;",
    "  vPointSize = aSize;",
    "}"
].join("\n")

export const FRAGMENT_SHADER = [
    "precision mediump float;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying float vPointSize;",
    "uniform vec3 uLight;",
    "uniform vec3 uLightColor;",
    "uniform float uAmbient;",
    "uniform float uLightIntensity;",
    "void main(){",
    "  vec3 color = vColor.rgb;",
    "  float alpha = vColor.a;",
    "  if(vPointSize > 0.0){",
    "    float distanceToCenter = length(gl_PointCoord - vec2(0.5));",
    "    if(distanceToCenter > 0.5) discard;",
    "    alpha *= 1.0 - smoothstep(0.46, 0.5, distanceToCenter);",
    "  } else if(vPointSize == 0.0){",
    "    // abs() 让网格/曲面的背面也有光照，避免绕序不同时整块变黑。",
    "    float diffuse = abs(dot(normalize(vNormal), normalize(uLight)));",
    "    color = vColor.rgb * (uAmbient + (1.0 - uAmbient) * diffuse * uLightIntensity * uLightColor);",
    "  }",
    "  gl_FragColor = vec4(color, alpha);",
    "}"
].join("\n")
