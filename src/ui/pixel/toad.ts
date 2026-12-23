import { H } from './stadium'

/**
 * Every so often a cane toad crosses the ground. Queensland are the Cane Toads, so nobody chases it
 * off. It only turns up once you've sat there a while, and it never asks for anything.
 */
const FIRST = 14_000
const EVERY = 47_000
const HOP = 760
const REACH = 17

export function paintToad(ctx: CanvasRenderingContext2D, W: number, now: number): void {
  if (now < FIRST) return
  const since = (now - FIRST) % EVERY
  const trip = Math.floor((now - FIRST) / EVERY)
  const hops = since / HOP
  // Airborne for the first half of each hop, then it sits and has a think. Longer at halfway.
  const mid = Math.ceil((W / 2 + 20) / REACH)
  const rest = hops > mid ? Math.min(3, hops - mid) : 0
  const done = hops - rest
  const t = rest > 0 && rest < 3 ? 1 : Math.min(1, (done % 1) * 2)
  const step = rest > 0 && rest < 3 ? mid - 1 : Math.floor(done)
  const along = -14 + (step + t) * REACH
  if (along > W + 14) return

  const right = trip % 2 === 0
  const x = Math.round(right ? along : W - along)
  const lift = t < 1 ? Math.round(Math.sin(Math.PI * t) * 9) : 0
  const y = H - 9 - lift
  const px = (c: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = c
    ctx.fillRect(right ? x + dx : x - dx - w, y + dy, w, h)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fillRect(x - 6, H - 3, 12, 1)
  px('#7a5a2c', -6, 0, 11, 5)
  px('#94713a', -4, -2, 8, 3)
  px('#5c421e', -3, 0, 2, 1)
  px('#5c421e', 0, 1, 2, 1)
  px('#d9c48a', -3, 4, 8, 1)
  px('#94713a', 3, -4, 3, 3)
  px('#f4c430', 4, -4, 1, 1)
  if (lift > 0) px('#7a5a2c', -10, 3, 5, 2)
  else {
    px('#5c421e', -7, 3, 4, 3)
    px('#5c421e', 3, 5, 3, 1)
  }
}
