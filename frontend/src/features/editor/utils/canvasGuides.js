import { Polygon, Rect, StaticCanvas } from 'fabric'
import { EDITOR_CONFIG } from './editorConfig'
import { useConfiguratorStore } from '../../configurator/store/configuratorStore'

const DEFAULT_TSHIRT_SILHOUETTE = [
  { u: 0.36, v: 0.02 },
  { u: 0.50, v: 0.05 },
  { u: 0.64, v: 0.02 },
  { u: 0.82, v: 0.08 },
  { u: 0.98, v: 0.24 },
  { u: 0.88, v: 0.44 },
  { u: 0.74, v: 0.36 },
  { u: 0.74, v: 0.97 },
  { u: 0.26, v: 0.97 },
  { u: 0.26, v: 0.36 },
  { u: 0.12, v: 0.44 },
  { u: 0.02, v: 0.24 },
  { u: 0.18, v: 0.08 },
]

const DEFAULT_SLEEVE_SILHOUETTE = [
  { u: 0.18, v: 0.04 },
  { u: 0.82, v: 0.04 },
  { u: 0.94, v: 0.94 },
  { u: 0.06, v: 0.94 },
]

export function sendAllPrintBoundariesToBack(canvas) {
  if (!canvas) return
  const boundaries = canvas.getObjects().filter((item) => item.isPrintBoundary)
  for (let i = boundaries.length - 1; i >= 0; i--) {
    canvas.sendObjectToBack(boundaries[i])
  }
}

export function syncPrintBoundaryGuides(
  canvas,
  printArea = EDITOR_CONFIG.printArea,
  side = 'front'
) {
  if (!canvas) return

  const existingGuides = canvas
    .getObjects()
    .filter((object) => object.isPrintBoundary)
  existingGuides.forEach((guide) => canvas.remove(guide))

  const guides = []

  const outerFrame = new Rect({
    left: printArea.left,
    top: printArea.top,
    width: printArea.width,
    height: printArea.height,
    originX: 'left',
    originY: 'top',
    fill: 'rgba(0, 0, 0, 0)',
    stroke: '#cbd5e1',
    strokeWidth: 2,
    strokeDashArray: [8, 6],
    selectable: false,
    evented: false,
    excludeFromExport: true,
  })
  outerFrame.isPrintBoundary = true
  guides.push(outerFrame)

  const storeSilhouettes =
    useConfiguratorStore.getState().surfaceMapping?.silhouettes || {}
  const rawSilhouette =
    storeSilhouettes[side] && storeSilhouettes[side].length >= 6
      ? storeSilhouettes[side]
      : side === 'left_sleeve' || side === 'right_sleeve'
        ? DEFAULT_SLEEVE_SILHOUETTE
        : DEFAULT_TSHIRT_SILHOUETTE

  const polygonPoints = rawSilhouette.map((pt) => ({
    x: printArea.left + pt.u * printArea.width,
    y: printArea.top + pt.v * printArea.height,
  }))

  const silhouettePolygon = new Polygon(polygonPoints, {
    fill: 'rgba(241, 245, 249, 0.45)',
    stroke: '#64748b',
    strokeWidth: 2.5,
    strokeDashArray: [10, 6],
    selectable: false,
    evented: false,
    excludeFromExport: true,
    objectCaching: false,
  })
  silhouettePolygon.isPrintBoundary = true
  guides.push(silhouettePolygon)

  if (side === 'front' || side === 'back') {
    const chestGuide = new Rect({
      left: printArea.left + printArea.width * 0.27,
      top: printArea.top + printArea.height * 0.16,
      width: printArea.width * 0.46,
      height: printArea.height * 0.72,
      originX: 'left',
      originY: 'top',
      fill: 'rgba(0, 0, 0, 0)',
      stroke: '#94a3b8',
      strokeWidth: 1.5,
      strokeDashArray: [6, 6],
      selectable: false,
      evented: false,
      excludeFromExport: true,
    })
    chestGuide.isPrintBoundary = true
    guides.push(chestGuide)
  }

  guides.forEach((guide) => {
    canvas.add(guide)
  })
  sendAllPrintBoundariesToBack(canvas)
}

export function fitPrintAreaToPhysicalRatio(
  physicalWidthCm,
  physicalHeightCm,
  side = 'front'
) {
  const base = EDITOR_CONFIG.printArea
  const storeRatios =
    useConfiguratorStore.getState().surfaceMapping?.aspectRatios || {}
  const modelRatio = Number(storeRatios[side])

  const widthCm = Number(physicalWidthCm)
  const heightCm = Number(physicalHeightCm)

  const targetRatio =
    Number.isFinite(modelRatio) && modelRatio > 0.25 && modelRatio < 2.5
      ? modelRatio
      : Number.isFinite(widthCm) &&
          Number.isFinite(heightCm) &&
          widthCm > 0 &&
          heightCm > 0
        ? widthCm / heightCm
        : base.width / base.height

  const maxRatio = base.width / base.height

  let width
  let height

  if (targetRatio >= maxRatio) {
    width = base.width
    height = width / targetRatio
  } else {
    height = base.height
    width = height * targetRatio
  }

  return {
    left: Math.round(base.left + (base.width - width) / 2),
    top: Math.round(base.top + (base.height - height) / 2),
    width: Math.round(width),
    height: Math.round(height),
  }
}

export async function renderHydratedSnapshotPreview(
  hydratedSnapshot,
  side = 'front',
  physicalWidthCm = null,
  physicalHeightCm = null
) {
  if (
    !hydratedSnapshot ||
    !Array.isArray(hydratedSnapshot.objects) ||
    hydratedSnapshot.objects.length === 0
  ) {
    return null
  }

  const offscreenEl = document.createElement('canvas')
  const staticCanvas = new StaticCanvas(offscreenEl, {
    width: EDITOR_CONFIG.width,
    height: EDITOR_CONFIG.height,
    backgroundColor: '',
  })

  try {
    await staticCanvas.loadFromJSON({
      ...hydratedSnapshot,
      background: '',
    })
    staticCanvas.backgroundColor = ''
    staticCanvas.renderAll()

    const fittedArea = fitPrintAreaToPhysicalRatio(
      physicalWidthCm,
      physicalHeightCm,
      side
    )

    return staticCanvas.toDataURL({
      format: 'png',
      left: fittedArea.left,
      top: fittedArea.top,
      width: fittedArea.width,
      height: fittedArea.height,
      multiplier: 1,
      enableRetinaScaling: false,
    })
  } finally {
    staticCanvas.dispose()
  }
}

