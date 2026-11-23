export function getPlacementFromPreset(placementZone, presets) {
  const preset = presets.find((item) => item.id === placementZone)

  if (!preset) {
    throw new Error('Preset penempatan desain tidak dikenali.')
  }

  return {
    area: preset.side || preset.label,
    position_code: preset.code || preset.id,
    position_x_percent: preset.position_x_percent,
    position_y_percent: preset.position_y_percent,
    width_percent: preset.width_percent,
  }
}

/**
 * Hitung skala seragam (tanpa distorsi / gepeng) agar area desain 2D
 * masuk ke dimensi fisik cetak (pixelWidth × pixelHeight) dengan proporsi 1:1 terjaga.
 */
export function computeUniformExportPlacement({
  sourceWidth,
  sourceHeight,
  targetWidth,
  targetHeight,
}) {
  const multiplier = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight)
  const drawWidth = Math.max(1, Math.round(sourceWidth * multiplier))
  const drawHeight = Math.max(1, Math.round(sourceHeight * multiplier))
  const offsetX = Math.round((targetWidth - drawWidth) / 2)
  const offsetY = Math.round((targetHeight - drawHeight) / 2)

  return {
    multiplier,
    drawWidth,
    drawHeight,
    offsetX,
    offsetY,
  }
}
