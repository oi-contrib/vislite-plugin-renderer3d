/**
 * 顶点布局：position(3) + normal(3) + color(4) + size(1) = 11 floats。
 * aSize 同时承担“图元类型”标记：
 *   正数 -> 散点，按 gl_PointCoord 裁圆；
 *   0    -> 三角形，参与漫反射；法线为 0 的三角形不参与光照（宽线、阴影）；
 *   负数 -> 线，跳过光照，直接输出顶点色。
 */
export const VERTEX_SHADER = [
    "attribute vec3 aPosition;",
    "attribute vec3 aNormal;",
    "attribute vec4 aColor;",
    "attribute float aSize;",
    "uniform mat4 uMvp;",
    "uniform mat4 uView;",
    "uniform float uPointScale;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying float vPointSize;",
    "varying float vDepth;",
    "void main(){",
    "  gl_Position = uMvp * vec4(aPosition, 1.0);",
    "  gl_PointSize = aSize * uPointScale;",
    "  vNormal = aNormal;",
    "  vColor = aColor;",
    "  vPointSize = aSize;",
    "  vDepth = -(uView * vec4(aPosition, 1.0)).z;",
    "}"
].join("\n")

export const FRAGMENT_SHADER = [
    "precision mediump float;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying float vPointSize;",
    "varying float vDepth;",
    "uniform vec3 uLight;",
    "uniform vec3 uLightColor;",
    "uniform float uAmbient;",
    "uniform float uLightIntensity;",
    "uniform vec3 uFogColor;",
    "uniform float uFogNear;",
    "uniform float uFogFar;",
    "void main(){",
    "  vec3 color = vColor.rgb;",
    "  float alpha = vColor.a;",
    "  if(vPointSize > 0.0){",
    "    float distanceToCenter = length(gl_PointCoord - vec2(0.5));",
    "    if(distanceToCenter > 0.5) discard;",
    "    alpha *= 1.0 - smoothstep(0.46, 0.5, distanceToCenter);",
    "  } else if(vPointSize == 0.0){",
    "    // 法线为 0 表示不需要光照（宽线、平面阴影），直接输出顶点色。",
    "    if(dot(vNormal, vNormal) > 0.000001){",
    "      // abs() 让网格/曲面的背面也有光照，避免绕序不同时整块变黑。",
    "      float diffuse = abs(dot(normalize(vNormal), normalize(uLight)));",
    "      color = vColor.rgb * (uAmbient + (1.0 - uAmbient) * diffuse * uLightIntensity * uLightColor);",
    "    }",
    "  }",
    "  // uFogFar <= 0 表示不开雾，这里用一个统一的判断，省掉额外开关 uniform。",
    "  if(uFogFar > 0.0){",
    "    float fogFactor = clamp((vDepth - uFogNear) / max(0.0001, uFogFar - uFogNear), 0.0, 1.0);",
    "    color = mix(color, uFogColor, fogFactor);",
    "  }",
    "  gl_FragColor = vec4(color, alpha);",
    "}"
].join("\n")
