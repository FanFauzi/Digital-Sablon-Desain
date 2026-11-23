import api from '../../../services/api'
import { addPngDpiMetadata } from './pngDpiMetadata'
import { computeUniformExportPlacement } from './placementUtils'

export async function exportCanvasDesignToPng(canvas, printAreaRect, options = {}) {
  if (!canvas) {
    throw new Error('Kanvas desain belum siap.')
  }

  const { printArea, shirtName = 'desain', side = 'front', projectId = null } = options
  const physicalWidthCm = Number(printArea?.physical_width_cm)
  const physicalHeightCm = Number(printArea?.physical_height_cm)
  const dpi = Number(printArea?.dpi) || 300

  if (
    !Number.isFinite(physicalWidthCm) ||
    !Number.isFinite(physicalHeightCm) ||
    physicalWidthCm <= 0 ||
    physicalHeightCm <= 0
  ) {
    throw new Error('Informasi ukuran fisik area cetak belum tersedia untuk produk ini.')
  }

  if (!Number.isFinite(dpi) || dpi < 72 || dpi > 600) {
    throw new Error('DPI ekspor harus berada di antara 72 dan 600.')
  }

  const designObjects = canvas.getObjects().filter((object) => !object.isPrintBoundary)

  if (designObjects.length === 0) {
    throw new Error('Tambahkan gambar atau teks sebelum mengekspor desain.')
  }

  const { left, top, width, height } = printAreaRect
  const pixelWidth = Math.round((physicalWidthCm / 2.54) * dpi)
  const pixelHeight = Math.round((physicalHeightCm / 2.54) * dpi)
  const totalPixels = pixelWidth * pixelHeight

  if (pixelWidth > 10000 || pixelHeight > 10000 || totalPixels > 40000000) {
    throw new Error(
      'Resolusi ekspor terlalu besar untuk browser ini. Turunkan DPI atau kurangi ukuran fisik area cetak.'
    )
  }

  const clippingWarnings = designObjects.filter((object) => {
    const bounds = object.getBoundingRect()

    return (
      bounds.left < left ||
      bounds.top < top ||
      bounds.left + bounds.width > left + width ||
      bounds.top + bounds.height > top + height
    )
  })

  const previousBackground = canvas.backgroundColor
  const printBoundaries = canvas.getObjects().filter((object) => object.isPrintBoundary)

  try {
    canvas.backgroundColor = ''
    printBoundaries.forEach((boundary) => {
      boundary.visible = false
    })
    canvas.requestRenderAll()

    const { multiplier, drawWidth, drawHeight, offsetX, offsetY } =
      computeUniformExportPlacement({
        sourceWidth: width,
        sourceHeight: height,
        targetWidth: pixelWidth,
        targetHeight: pixelHeight,
      })

    const croppedDataUrl = canvas.toDataURL({
      format: 'png',
      left,
      top,
      width,
      height,
      multiplier,
      enableRetinaScaling: false,
    })

    const sourceImage = new Image()
    sourceImage.src = croppedDataUrl
    await sourceImage.decode()

    const outputCanvas = document.createElement('canvas')
    outputCanvas.width = pixelWidth
    outputCanvas.height = pixelHeight

    const context = outputCanvas.getContext('2d')
    if (!context) {
      throw new Error('Browser tidak dapat menyiapkan kanvas ekspor.')
    }

    context.clearRect(0, 0, pixelWidth, pixelHeight)
    context.drawImage(sourceImage, offsetX, offsetY, drawWidth, drawHeight)

    const renderedBlob = await new Promise((resolve, reject) => {
      outputCanvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Browser gagal membuat file PNG.'))
      }, 'image/png')
    })

    const finalBlob = await addPngDpiMetadata(renderedBlob, dpi)
    const safeName =
      String(shirtName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'desain'
    const fileName = `digital-sablon-${safeName}-${side}-${dpi}dpi-${Date.now()}.png`
    const objectUrl = URL.createObjectURL(finalBlob)

    const link = document.createElement('a')
    link.href = objectUrl
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)

    const numericProjectId = Number(projectId)
    if (Number.isInteger(numericProjectId) && numericProjectId > 0) {
      api
        .post(`/projects/${numericProjectId}/exports`, {
          file_name: fileName,
          format: 'png',
          width_cm: physicalWidthCm,
          height_cm: physicalHeightCm,
          dpi,
          pixel_width: pixelWidth,
          pixel_height: pixelHeight,
        })
        .catch(() => {})
    }

    return {
      fileName,
      pixelWidth,
      pixelHeight,
      physicalWidthCm,
      physicalHeightCm,
      dpi,
      warningCount: clippingWarnings.length,
    }
  } finally {
    printBoundaries.forEach((boundary) => {
      boundary.visible = true
    })
    canvas.backgroundColor = previousBackground
    canvas.requestRenderAll()
  }
}

