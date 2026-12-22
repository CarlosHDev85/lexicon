// Project tilted rings of individual glyphs. Cache the defocused glyphs so
// depth of field doesn't require a full-canvas blur on each frame.
export function orbit(canvas: HTMLCanvasElement, pause: HTMLButtonElement, labels: () => { pause: string; resume: string }, advance: () => void) {
  const ctx = canvas.getContext('2d')!
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const letters = 'lexiconábcdefghijklmnñopqrstuvwxyz'
  const sprites = new Map<string, HTMLCanvasElement>()
  function glyph(char: string, lime: boolean, blur: number) {
    const id = char + lime + blur
    if (!sprites.has(id)) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 112
      const pen = tile.getContext('2d')!
      pen.font = (lime ? 'bold ' : '') + 'italic 78px "Times New Roman"'
      pen.fillStyle = lime ? '#d6ff58' : '#f6f4ff'
      pen.textAlign = 'center'
      if (blur) pen.filter = 'blur(' + blur + 'px)'
      pen.fillText(char, 56, 76)
      sprites.set(id, tile)
    }
    return sprites.get(id)!
  }

  const rings = [142, 115, 93, 70, 48, 31].flatMap((count, r) =>
    Array.from({ length: count }, (_, i) => ({
      r, angle: 2 * Math.PI * (i + Math.random() * .3) / count,
      char: letters[Math.floor(Math.random() * letters.length)],
      jitter: (Math.random() - .5) * (.018 + .012 * r),
      lime: Math.random() < .105,
      dx: 0, dy: 0,
    })))
  let pointer: PointerEvent | null = null
  window.addEventListener('pointermove', event => { pointer = event.pointerType === 'touch' ? null : event })
  document.documentElement.addEventListener('pointerleave', () => { pointer = null })
  window.addEventListener('blur', () => { pointer = null })
  let time = 0, previous = 0, frame = 0, paused = false
  let idle = true, changeAt = 7
  const stopRotation = () => { idle = false }
  for (const event of ['pointerdown', 'keydown', 'focusin', 'input']) {
    document.addEventListener(event, e => { if (e.target !== pause) stopRotation() })
  }

  function draw(dt = 0) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    const text = document.querySelector<HTMLElement>('article:not([hidden]), #empty:not([hidden])')!
    const halfHeight = text.offsetHeight / 2
    const halfWidth = text.offsetWidth / 2
    const dpr = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.imageSmoothingQuality = 'medium'
    ctx.clearRect(0, 0, w, h)
    const mobile = w <= 760
    const bounds = canvas.getBoundingClientRect()
    const reach = Math.min(155, w * .14)
    const response = 1 - Math.exp(-dt * 16)
    for (const letter of rings) {
      const { r, angle, jitter, char, lime } = letter
      const a = angle + time * (.135 + r * .025)
      const z = Math.sin(a + r * 1.6 + .19 * time) * .68 + .25 * Math.cos(2 * a - time * .28)
      const perspective = 1 / (1 - z * .34)
      const radius = (.91 + r * .077 + jitter) * (1 + .29 * (perspective - 1))
      const x = Math.cos(a) * radius
      const y = Math.sin(a) * radius - x * (.23 + Math.sin(r + time * .16) * .14)
      let px = (.5 + x * (mobile ? .47 : .394)) * w
      let py = (.5 + y * .431) * h
      // Deflect from the unperturbed orbit so each glyph can ease back to it.
      const dx = pointer ? px + bounds.left - pointer.clientX : 0
      const dy = pointer ? py + bounds.top - pointer.clientY : 0
      const distance = Math.max(1, Math.hypot(dx, dy))
      const push = Math.max(0, reach - distance) * .82 * perspective / distance
      letter.dx += (dx * push - letter.dx) * response
      letter.dy += (dy * push - letter.dy) * response
      px += letter.dx
      py += letter.dy
      const size = (mobile ? 13 : Math.min(w / 85, 24)) * (1 + r * r * .162) * perspective ** 2 * (lime ? 1.24 : 1)
      const edge = (Math.max(Math.abs(px - w / 2) - halfWidth, Math.abs(py - h / 2) - halfHeight) - size * .27) / 26
      if (edge <= 0 || px < -100 || px > w + 100 || py < -100 || py > h + 100) continue
      const blur = size > 125 ? 4 : size > 85 || z < -.66 ? 2 : 0
      ctx.globalAlpha = Math.min(1, edge) * (lime ? 1 : .83) * Math.min(1, .81 + .43 * z)
      const tilt = .32 * Math.sin(angle * 7 + time * .48 + r)
      ctx.setTransform(dpr, tilt * dpr, -tilt * dpr, dpr, px * dpr, py * dpr)
      ctx.drawImage(glyph(char, lime, blur), -size / 2, -size / 2, size, size)
    }
  }
  function tick(now: number) {
    const dt = Math.min(.06, (now - previous) / 1000)
    time += dt
    previous = now
    if (idle && time >= changeAt) {
      advance()
      changeAt = time + 7
    }
    draw(dt)
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    draw()
    previous = performance.now()
    if (!paused && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick)
  }
  pause.onclick = () => {
    paused = !paused
    pause.textContent = paused ? '▷' : 'Ⅱ'
    pause.setAttribute('aria-pressed', String(paused))
    pause.title = paused ? labels().resume : labels().pause
    pause.setAttribute('aria-label', pause.title)
    sync()
  }
  new ResizeObserver(() => draw()).observe(canvas)
  reduced.onchange = sync
  document.addEventListener('visibilitychange', sync)
  sync()
}
