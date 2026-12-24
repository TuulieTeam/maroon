/** Rain, on any pixel scene. `now` = 0 holds it still for anyone who'd rather nothing moved. */
export function paintRain(ctx: CanvasRenderingContext2D, W: number, H: number, now: number): void {
  ctx.fillStyle = 'rgba(8,14,30,0.16)'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(206,224,240,0.34)'
  for (let i = 0; i < (W * H) / 560; i++) {
    const speed = 0.19 + (i % 5) * 0.025
    const y = ((i * 83) % (H + 12)) + ((now * speed) % (H + 12))
    const fall = y % (H + 12)
    // It's coming in on an angle. It always is.
    const x = (((i * 137) % (W + 30)) - fall * 0.16 + W + 30) % (W + 30)
    ctx.fillRect(Math.round(x), Math.round(fall) - 6, 1, 4)
    ctx.fillRect(Math.round(x) - 1, Math.round(fall) - 2, 1, 2)
  }
}
