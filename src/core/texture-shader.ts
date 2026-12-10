/**
 * 贴图批次专用着色器。
 * 顶点布局：position(3) + normal(3) + color(4) + size(1) + uv(2) = 13 floats。
 * 贴图三角形不做 point/line 分支，统一按纹理 + 顶点色 + 漫反射输出。
 */
export const TEXTURE_VERTEX_SHADER = [
    "attribute vec3 aPosition;",
    "attribute vec3 aNormal;",
    "attribute vec4 aColor;",
    "attribute vec2 aUv;",
    "uniform mat4 uMvp;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying vec2 vUv;",
    "void main(){",
    "  gl_Position = uMvp * vec4(aPosition, 1.0);",
    "  vNormal = aNormal;",
    "  vColor = aColor;",
    "  vUv = aUv;",
    "}"
].join("\n")

export const TEXTURE_FRAGMENT_SHADER = [
    "precision mediump float;",
    "varying vec3 vNormal;",
    "varying vec4 vColor;",
    "varying vec2 vUv;",
    "uniform sampler2D uTexture;",
    "uniform vec3 uLight;",
    "uniform vec3 uLightColor;",
    "uniform float uAmbient;",
    "uniform float uLightIntensity;",
    "void main(){",
    "  float diffuse = abs(dot(normalize(vNormal), normalize(uLight)));",
    "  vec4 texel = texture2D(uTexture, vUv);",
    "  vec3 color = vColor.rgb * texel.rgb * (uAmbient + (1.0 - uAmbient) * diffuse * uLightIntensity * uLightColor);",
    "  gl_FragColor = vec4(color, vColor.a * texel.a);",
    "}"
].join("\n")
