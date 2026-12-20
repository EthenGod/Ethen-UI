/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

export const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1
export const packRGBA = littleEndian
  ? (r, g, b, a) => r | g << 8 | b << 16 | a << 24
  : (r, g, b, a) => r << 24 | g << 16 | b << 8 | a
export const imageWords = (image) => new Uint32Array(
  image.data.buffer, image.data.byteOffset, image.width * image.height,
)

// Optical constants are identical in every theme and every document. Build
// the curve on demand. Never keep a document, pixels or a canvas here.
let curve
function lensCurve() {
  if (curve) return curve
  const profile = (u) =>
    Math.pow(
      Math.max(0, 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 4)),
      0.25,
    )
  const edgeResponse = []
  const rays = Array.from({ length: 513 }, (_, i) => {
    const u = i / 512,
      delta = 0.0001
    const low = Math.max(0, u - delta),
      high = Math.min(1, u + delta)
    const slope = (profile(high) - profile(low)) / (high - low)
    const incident = Math.atan(slope),
      refracted = Math.asin(Math.sin(incident) / 1.5)
    // Weight the rim by the curved surface normal. Background light supplies its color.
    edgeResponse.push((1 - u) * Math.pow(Math.sin(incident), 0.35))
    return (1.2 + profile(u)) * Math.tan(incident - refracted)
  })
  const rayPeak = Math.max(...rays)
  for (let i = 0; i < rays.length; i++) rays[i] /= rayPeak
  curve = { rays, edgeResponse, rayPeak }
  return curve
}

export function peakRefraction() {
  return lensCurve().rayPeak
}

const easeUnit = (value) => {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export function renderNormals(document, w, h, r, cap, margin, band, sliced, volumeShift) {
  const { rays, edgeResponse } = lensCurve()
  const mw = w + 2 * margin,
    mh = h + 2 * margin
  const ratio = Math.min(
      1,
      1024 / Math.max(mw, mh),
      Math.sqrt(262144 / (mw * mh)),
    ),
    cw = Math.max(2, Math.round(mw * ratio)),
    ch = Math.max(2, Math.round(mh * ratio))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(cw, ch)
  // Preserve the thin rail's flat corridor. Let the surrounding backdrop
  // bend into the round shoulders with a monotonic source coordinate.
  const data = pixels.data,
    halfW = w / 2,
    halfH = h / 2,
    innerX = halfW - r,
    innerY = halfH - r,
    qxs = new Float64Array(cw),
    signs = new Int8Array(cw),
    shoulders = volumeShift ? new Float64Array(cw) : null
  for (let x = 0; x < cw; x++) {
    const px = ((x + 0.5) * mw) / cw - margin - halfW
    const abs = Math.abs(px)
    qxs[x] = abs - innerX
    signs[x] = Math.sign(px)
    if (shoulders) shoulders[x] = easeUnit(abs / (w * .215) - 1)
  }
  if (!shoulders) {
    const words = imageWords(pixels)
    // Along each straight edge the normal depends only on one axis.
    // Raster the corner pixels separately so their two-axis rounding
    // stays identical. Use the original floating coordinates on both sides.
    const xPixels = new Uint32Array(cw)
    function pixel(distance, nx, ny, i = -1, oppositeX = -1, oppositeY = -1) {
      const position = Math.max(0, Math.min(1, -distance / band)) * 512
      const index = Math.min(511, Math.floor(position)), rest = position - index
      const strength = rays[index] + (rays[index + 1] - rays[index]) * rest
      const rim = sliced
        ? Math.round(255 * (edgeResponse[index] + (edgeResponse[index + 1] - edgeResponse[index]) * rest))
        : 128
      const dx = 127 * nx * strength, dy = 127 * (ny * strength)
      const red = Math.round(128 - dx), green = Math.round(128 - dy)
      const color = packRGBA(red, green, rim, 255)
      if (i >= 0) {
        words[i] = color
        if (oppositeX >= 0) {
          const r2 = Math.round(128 + dx), g2 = Math.round(128 + dy)
          words[oppositeX] = packRGBA(r2, green, rim, 255)
          words[oppositeY] = packRGBA(red, g2, rim, 255)
          words[oppositeY + oppositeX - i] = packRGBA(r2, g2, rim, 255)
        }
      }
      return color
    }
    const mid = (cw + 1) >> 1
    function axialSpan(threshold, lo, hi) {
      // Find both bounds of the contiguous qx <= threshold region.
      let a = lo, b = mid
      while (a < b) {
        const x = (a + b) >> 1
        if (qxs[x] > threshold) a = x + 1
        else b = x
      }
      let c = mid, d = hi
      while (c < d) {
        const x = (c + d) >> 1
        if (qxs[x] > threshold) d = x
        else c = x + 1
      }
      return [a, c]
    }
    const [start, end] = axialSpan(0, 0, cw)
    for (let x = 0; x < cw; x++) xPixels[x] = pixel(qxs[x] - r, signs[x], 0)
    // At full resolution pixel centers are exactly half-integers. The four
    // corners have the same distances; only the signed normals differ.
    // Downscaled maps can have asymmetric rounding; keep both sides there.
    const reflect = cw === mw && ch === mh
    const rows = reflect ? Math.ceil(ch / 2) : ch
    for (let y = 0; y < rows; y++) {
      const py = ((y + .5) * mh) / ch - margin - halfH
      const qy = Math.abs(py) - innerY, signY = Math.sign(py), row = y * cw
      const reflectedRow = (ch - 1 - y) * cw
      const axial = pixel(qy - r, 0, signY)
      const [a, b] = qy <= 0 ? axialSpan(qy, start, end) : [start, end]
      if (qy <= 0) words.set(xPixels, row)
      words.fill(axial, row + a, row + b)
      if (reflect && reflectedRow !== row) {
        if (qy <= 0) words.set(xPixels, reflectedRow)
        words.fill(pixel(qy - r, 0, -signY), reflectedRow + a, reflectedRow + b)
      }
      if (qy <= 0) continue
      const limit = reflect ? start : cw
      for (let x = 0; x < limit; x++) {
        if (x === start) x = end
        if (x === limit) break
        const ax = qxs[x], length = Math.hypot(ax, qy)
        pixel(length - r, ax / length * signs[x], qy / length * signY,
          row + x, reflect ? row + cw - 1 - x : -1, reflectedRow + x)
      }
    }
  } else {
    let i = 0
    for (let y = 0; y < ch; y++) {
      const py = ((y + 0.5) * mh) / ch - margin - halfH,
        absY = Math.abs(py),
        qy = absY - innerY,
        ay = Math.max(0, qy),
        signY = Math.sign(py),
        beyondRail = Math.max(0, Math.min(halfH, absY) - 5),
        depth = .52 * signY * beyondRail * beyondRail / (beyondRail + 3.5),
        sideGain = 1 + .19 * easeUnit((absY - 3) / 7),
        sampleY = Math.max(-halfH, Math.min(halfH, py))
      for (let x = 0; x < cw; x++, i += 4) {
        const qx = qxs[x],
          ax = Math.max(0, qx),
          // A one-axis hypot is exactly the nonzero leg. Only the rounded
          // corners need the two-axis calculation.
          length = ax && ay ? Math.hypot(ax, ay) : ax || ay
        const distance = length + Math.min(Math.max(qx, qy), 0) - r
        const u = Math.max(0, Math.min(1, -distance / band))
        const position = u * 512,
          index = Math.min(511, Math.floor(position))
        const strength =
          rays[index] + (rays[index + 1] - rays[index]) * (position - index)
        const nx = (length ? ax / length : qx > qy ? 1 : 0) * signs[x]
        const ny = (length ? ay / length : qy >= qx ? 1 : 0) * signY
        data[i] = Math.round(128 - 127 * nx * strength * sideGain)
        const shoulder = shoulders[x]
        const vertical = (.42 * sampleY * shoulder + depth * (1 - .76 * shoulder)) / volumeShift
        // Taper the reflection at both ends of the bevel. Its color still
        // comes from the backdrop. Opposite sides reflect at a lower gain.
        const rimWidth = easeUnit((-distance - .6) / 3.6) * easeUnit((13 + distance) / 7)
        const reflection = Math.max(0, -.78 * nx - .62 * ny) + .31 * Math.max(0, .73 * nx + .68 * ny)
        data[i + 1] = Math.round(128 - 127 * vertical)
        data[i + 2] = Math.round(255 * rimWidth * (.10 + .90 * reflection))
        data[i + 3] = 255
      }
    }
  }
  if (sliced) {
    // Nine fixed texture pieces keep corners exact as the lens stretches.
    // Resize changes SVG bounds only: no drawing, PNG encoding or image replacement.
    const starts = [0, margin + cap, margin + cap + 2],
      sizes = [margin + cap, 2, margin + cap]
    return Array.from({ length: 9 }, (_, i) => {
      const x = i % 3, y = Math.floor(i / 3)
      // Copy exact (unscaled) bytes from the original ImageData. Reset
      // the one scratch canvas between tiles so edge pixels never leak.
      canvas.width = sizes[x]
      canvas.height = sizes[y]
      ctx.putImageData(pixels, -starts[x], -starts[y])
      return canvas.toDataURL()
    })
  }
  ctx.putImageData(pixels, 0, 0)
  return [canvas.toDataURL()]
}
