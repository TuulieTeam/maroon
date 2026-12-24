/** One of yours, in bronze, on a plinth. 22 wide and 52 tall, standing on (x, y). */
export const STATUE = { w: 22, h: 52 }

const LIT = '#e3ab62'
const BRONZE = '#b0743a'
const SHADE = '#7a4b24'
const DARK = '#4a2b14'

/** Three poses, handed out in the order they go up, so no two neighbours match and nobody's ever changes. */
export const poseOf = (order: number) => order % 3

export function paintStatue(ctx: CanvasRenderingContext2D, x: number, y: number, pose: number, bird = false): void {
  // A dark edge first, or he's lost in whatever he's standing in front of.
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1]]) cast(ctx, x + ox, y + oy, pose, bird, '#12060c')
  cast(ctx, x, y, pose, bird)
}

/** His own dark archway in the grandstand, for when there's a crowd behind him. */
export function paintArch(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#1d0a14'
  ctx.fillRect(x - 14, y - 55, 28, 49)
  ctx.fillRect(x - 12, y - 57, 24, 2)
  ctx.fillStyle = 'rgba(244,196,48,0.1)'
  ctx.fillRect(x - 9, y - 55, 18, 49)
}

function cast(ctx: CanvasRenderingContext2D, x: number, y: number, pose: number, bird: boolean, flat?: string): void {
  const px = (c: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = flat ?? c
    ctx.fillRect(x - 11 + dx, y - STATUE.h + dy, w, h)
  }
  // Sandstone, with a plaque nobody can read from here.
  px('#2a1a22', 2, 51, 18, 2)
  px('#8b7f86', 3, 38, 16, 13)
  px('#b3a7ac', 3, 38, 16, 2)
  px('#6a5f67', 16, 40, 3, 11)
  px('#f4c430', 7, 43, 7, 4)
  px(DARK, 5, 36, 12, 2)

  // Head, body, shorts: the same man three ways.
  px(BRONZE, 9, 8, 5, 6)
  px(LIT, 9, 8, 2, 4)
  px(BRONZE, 7, 14, 9, 10)
  px(LIT, 7, 14, 3, 8)
  px(SHADE, 14, 15, 2, 9)
  px(SHADE, 7, 24, 9, 4)
  if (pose === 1) {
    // Mid-stride, ball tucked away.
    px(BRONZE, 4, 27, 5, 3)
    px(BRONZE, 4, 29, 3, 7)
    px(SHADE, 13, 28, 3, 4)
    px(SHADE, 15, 31, 4, 3)
    px(LIT, 14, 17, 5, 4)
    px(BRONZE, 4, 16, 3, 7)
  } else {
    px(BRONZE, 7, 28, 3, 8)
    px(SHADE, 13, 28, 3, 8)
    if (pose === 0) {
      // Ball held up to the crowd.
      px(BRONZE, 15, 5, 3, 11)
      px(LIT, 14, 0, 6, 5)
      px(BRONZE, 4, 15, 3, 9)
    } else {
      // The big fend.
      px(BRONZE, 0, 15, 8, 3)
      px(LIT, 0, 13, 3, 4)
      px(LIT, 14, 18, 5, 5)
    }
  }
  if (bird) {
    // Every statue in Brisbane has an ibis on it sooner or later.
    px('#f2ede4', 9, 2, 7, 4)
    px('#1c1418', 15, 3, 3, 2)
    px('#1c1418', 7, 0, 3, 3)
    px('#1c1418', 5, 1, 2, 1)
    px('#1c1418', 4, 2, 1, 3)
    px('#1c1418', 11, 6, 1, 2)
    px('#1c1418', 13, 6, 1, 2)
  }
}
