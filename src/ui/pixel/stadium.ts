/** Shared pixel-art pieces: the ground at night, and the men on it. Drawn on a canvas H pixels tall. */
export const H = 180
export const GROUND = 128

/** The ground on a big night. `blueShare` is how much of the house is wearing blue. */
export function paintStadium(ctx: CanvasRenderingContext2D, W: number, now: number, blueShare = 0.18): void {
  // Night over the ground, in bands: no smooth gradients in a pixel world.
  const sky = ['#090210', '#10041a', '#1a0620', '#260824', '#340b28']
  sky.forEach((c, i) => {
    ctx.fillStyle = c
    ctx.fillRect(0, i * 14, W, 14)
  })
  ctx.fillStyle = '#d9c7d0'
  for (let i = 0; i < W / 10; i++) {
    const on = now === 0 || Math.sin(now / 700 + i * 2.3) > -0.6
    if (on) ctx.fillRect(((i * i * 131 + i * 73) % 997) * (W / 997), (i * i * 17 + i * 29) % 47, 1, 1)
  }

  // Four light towers and their spill.
  const mid = Math.round(W / 2)
  for (const x of [mid - 190, mid - 66, mid + 66, mid + 190]) {
    ctx.fillStyle = '#4b3a48'
    ctx.fillRect(x - 1, 22, 2, 52)
    ctx.fillStyle = 'rgba(255, 244, 205, 0.08)'
    ctx.beginPath()
    ctx.moveTo(x - 9, 20)
    ctx.lineTo(x + 9, 20)
    ctx.lineTo(x + 58, GROUND)
    ctx.lineTo(x - 58, GROUND)
    ctx.fill()
    ctx.fillStyle = '#fff4cd'
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) ctx.fillRect(x - 9 + c * 4, 12 + r * 4, 3, 3)
  }

  // The house: Queensland everywhere, one brave blue bay.
  ctx.fillStyle = '#1b0710'
  ctx.fillRect(0, 64, W, GROUND - 64)
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < W / 4; col++) {
      const id = (row * 97 + col * 57 + ((row * col) % 7)) % 17
      const blue = blueShare > 0.5 ? col > (W / 4) * (1 - blueShare) : col > (W / 4) * (1 - blueShare) && row > 3
      const wave = now === 0 ? 0 : Math.sin(now / 420 - col / 5)
      const up = wave > 0.86 ? 1 : 0
      ctx.fillStyle = blue
        ? id % 3 ? '#3f7fc0' : '#8ec3ee'
        : id % 5 === 0 ? '#f4c430' : id % 4 === 0 ? '#e9d8c4' : id % 2 ? '#8d1839' : '#6a0f2b'
      ctx.fillRect(col * 4 + (row % 2) * 2, 66 + row * 4 - up, 3, 3)
    }
  }
  // Camera flashes.
  if (now > 0) {
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < W / 64; i++) {
      const seed = Math.floor(now / 160) * 31 + i * 977
      ctx.fillRect((seed * 53) % W, 66 + ((seed * 17) % 54), 2, 2)
    }
  }

  // Turf.
  ctx.fillStyle = '#e9d8c4'
  ctx.fillRect(0, GROUND - 4, W, 3)
  for (let i = 0; i < W / 40; i++) {
    ctx.fillStyle = i % 2 ? '#2f7a3a' : '#2a6e35'
    ctx.fillRect(i * 40, GROUND - 1, 40, H - GROUND + 1)
  }
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.fillRect(mid - 1, GROUND - 1, 2, H - GROUND + 1)
}

const SKIN = ['#e0ac82', '#c68a5c', '#8a5a3a', '#6b4329']

export function man(ctx: CanvasRenderingContext2D, x: number, y: number, shirt: string, trim: string, shorts: string, i: number): void {
  const skin = SKIN[(i * 7) % 4]
  const px = (c: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = c
    ctx.fillRect(x + dx, y + dy, w, h)
  }
  px('rgba(0,0,0,0.3)', 0, 25, 10, 2)
  px(i % 3 === 0 ? '#1a0e0a' : '#3b2417', 3, 0, 4, 2)
  px(skin, 3, 1, 4, 5)
  px(shirt, 0, 6, 10, 9)
  px(trim, 0, 9, 10, 2)
  px(skin, 0, 12, 2, 4)
  px(skin, 8, 12, 2, 4)
  px(shorts, 2, 15, 6, 4)
  px(skin, 2, 19, 2, 3)
  px(skin, 6, 19, 2, 3)
  px(shirt, 2, 22, 2, 3)
  px(shirt, 6, 22, 2, 3)
}
