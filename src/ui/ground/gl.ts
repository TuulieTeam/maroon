/** The little bit of WebGL2 plumbing the ground needs. No library: it's boxes, seats and a pitch. */
export type Mat4 = Float32Array
export type Vec3 = [number, number, number]

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}

/** `shiftX` and `shiftY` slide the picture, in half-screens, so panels can cover part of it. */
export function perspective(fovY: number, aspect: number, near: number, far: number, shiftX: number, shiftY: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2)
  const o = new Float32Array(16)
  o[0] = f / aspect
  o[5] = f
  o[8] = -shiftX
  o[9] = -shiftY
  o[10] = (far + near) / (near - far)
  o[11] = -1
  o[14] = (2 * far * near) / (near - far)
  return o
}

export function lookAt(eye: Vec3, at: Vec3): { view: Mat4; right: Vec3; up: Vec3; forward: Vec3 } {
  const f = norm(sub(at, eye))
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const dot = (a: Vec3) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]
  const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r), -dot(u), dot(f), 1])
  return { view, right: r, up: u, forward: f }
}

export interface Program {
  use(): void
  at(name: string): WebGLUniformLocation | null
}

export function program(gl: WebGL2RenderingContext, vert: string, frag: string): Program {
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link')
  const places = new Map<string, WebGLUniformLocation | null>()
  return {
    use: () => gl.useProgram(p),
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name))
      return places.get(name)!
    },
  }
}

/** Lay out attributes 0, 1, 2… back to back in one buffer. */
export function attributes(gl: WebGL2RenderingContext, sizes: number[], perInstance = false, first = 0): void {
  const stride = sizes.reduce((a, b) => a + b, 0) * 4
  let offset = 0
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(first + i)
    gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, offset)
    if (perInstance) gl.vertexAttribDivisor(first + i, 1)
    offset += size * 4
  })
}

/** "#rrggbb" to 0..1. */
export function rgb(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
