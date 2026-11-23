import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

const PLACEMENT_SHEET_VIEWS = [
  {
    id: 'front',
    label: 'DEPAN (FRONT)',
    azimuth: 0,
    polar: Math.PI / 2,
    distance: 3.15,
    defaultSpec: '28 × 36 cm · 300 DPI',
  },
  {
    id: 'back',
    label: 'BELAKANG (BACK)',
    azimuth: Math.PI,
    polar: Math.PI / 2,
    distance: 3.15,
    defaultSpec: '30 × 40 cm · 300 DPI',
  },
  {
    id: 'left_sleeve',
    label: 'LENGAN KIRI (LEFT SLEEVE)',
    azimuth: Math.PI / 2.15,
    polar: Math.PI / 2.05,
    distance: 3.25,
    defaultSpec: '10 × 12 cm · 300 DPI',
  },
  {
    id: 'right_sleeve',
    label: 'LENGAN KANAN (RIGHT SLEEVE)',
    azimuth: -Math.PI / 2.15,
    polar: Math.PI / 2.05,
    distance: 3.25,
    defaultSpec: '10 × 12 cm · 300 DPI',
  },
]

export function buildPlacementSheetSideDescriptors({
  printAreas = [],
  sidePreviews = {},
  activeSide = 'front',
  designPreview = null,
} = {}) {
  const areaBySide = new Map(
    (Array.isArray(printAreas) ? printAreas : []).map((area) => [
      area.view_side,
      area,
    ])
  )

  return PLACEMENT_SHEET_VIEWS.map((view) => {
    const area = areaBySide.get(view.id)
    const areaSpec =
      area?.physical_width_cm && area?.physical_height_cm
        ? `${area.physical_width_cm} × ${area.physical_height_cm} cm · ${area.dpi || 300} DPI`
        : view.defaultSpec

    const hasDesign = Boolean(
      sidePreviews?.[view.id] || (activeSide === view.id && designPreview)
    )

    return {
      ...view,
      areaSpec,
      hasDesign,
    }
  })
}

function parseResolution(resString = '1024x1024') {
  const [wStr, hStr] = String(resString).toLowerCase().split('x')
  const width = Math.max(512, Math.min(4096, Number(wStr) || 1024))
  const height = Math.max(512, Math.min(4096, Number(hStr) || 1024))
  return { width, height }
}

function triggerBlobDownload(blob, fileName) {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}

/**
 * Ekspor gambar Mockup 3D (PNG atau JPG) dari elemen canvas Three.js pada resolusi target.
 */
export async function export3DMockupImage({
  gl,
  webglCanvas,
  scene,
  camera,
  format = 'png',
  resolution = '1024x1024',
  backgroundColor = '#E9E9E5',
  transparent = false,
  transparentBg = false,
  quality = 0.95,
  shirtName = 'tshirt',
  fileNamePrefix = '',
}) {
  const sourceCanvas = webglCanvas || gl?.domElement
  if (!sourceCanvas) {
    throw new Error('Kanvas 3D belum siap untuk diekspor.')
  }

  if (gl && scene && camera) {
    gl.render(scene, camera)
  }

  const { width, height } = parseResolution(resolution)
  const outCanvas = document.createElement('canvas')
  outCanvas.width = width
  outCanvas.height = height

  const ctx = outCanvas.getContext('2d')
  if (!ctx) {
    throw new Error('Browser gagal menyiapkan kanvas ekspor mockup.')
  }

  const isJpg = format === 'jpg' || format === 'jpeg'
  const useTransparent = Boolean(transparent || transparentBg)

  if (isJpg || !useTransparent) {
    ctx.fillStyle =
      backgroundColor && backgroundColor !== 'transparent'
        ? backgroundColor
        : '#E9E9E5'
    ctx.fillRect(0, 0, width, height)
  } else {
    ctx.clearRect(0, 0, width, height)
  }

  const srcW = sourceCanvas.width || 1024
  const srcH = sourceCanvas.height || 1024
  const scale = Math.min(width / srcW, height / srcH)
  const drawW = Math.round(srcW * scale)
  const drawH = Math.round(srcH * scale)
  const offsetX = Math.round((width - drawW) / 2)
  const offsetY = Math.round((height - drawH) / 2)

  ctx.drawImage(sourceCanvas, offsetX, offsetY, drawW, drawH)

  const mimeType = isJpg ? 'image/jpeg' : 'image/png'
  const ext = isJpg ? 'jpg' : 'png'

  const blob = await new Promise((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal membuat file gambar mockup.'))),
      mimeType,
      quality
    )
  })

  const safeName = String(fileNamePrefix || shirtName || 'garment')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const fileName = `${safeName}-${width}x${height}-${Date.now()}.${ext}`
  triggerBlobDownload(blob, fileName)

  return {
    fileName,
    width,
    height,
    format: ext,
  }
}

/**
 * Ekspor model 3D pakaian beserta warna & tekstur desain ke dalam file binary .glb.
 */
export async function export3DModelGLB({
  targetObject,
  sceneObject,
  shirtName = 'tshirt',
  fileNamePrefix = '',
}) {
  const objectToExport = targetObject || sceneObject
  if (!objectToExport) {
    throw new Error('Objek 3D belum siap untuk diekspor ke GLB.')
  }

  const exporter = new GLTFExporter()
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      objectToExport,
      (result) => resolve(result),
      (error) => reject(error || new Error('Gagal mengekspor model GLB.')),
      { binary: true }
    )
  })

  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' })
  const safeName = String(fileNamePrefix || shirtName || 'garment')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const fileName = `${safeName}-${Date.now()}.glb`
  triggerBlobDownload(blob, fileName)

  return { fileName, format: 'glb' }
}

/**
 * Rekam video animasi 3D selama beberapa detik dari kanvas WebGL.
 */
export async function export3DVideoWebM({
  gl,
  webglCanvas,
  durationMs = 4000,
  fps = 30,
  shirtName = 'tshirt',
  fileNamePrefix = '',
}) {
  const sourceCanvas = webglCanvas || gl?.domElement
  if (!sourceCanvas || typeof sourceCanvas.captureStream !== 'function') {
    throw new Error('Browser ini tidak mendukung perekaman video dari kanvas 3D.')
  }

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser ini tidak menyediakan MediaRecorder untuk ekspor video.')
  }

  const mimeCandidates = [
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]
  const supportedMime = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type))

  if (!supportedMime) {
    throw new Error('Browser ini tidak mendukung codec video yang diperlukan untuk ekspor.')
  }

  const stream = sourceCanvas.captureStream(fps)

  try {
    const recorder = new MediaRecorder(stream, { mimeType: supportedMime })
    const chunks = []

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data)
      }
    }

    const recordingPromise = new Promise((resolve, reject) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: supportedMime })
        if (blob.size === 0) {
          reject(new Error('Browser menghasilkan rekaman video kosong.'))
          return
        }
        resolve(blob)
      }
      recorder.onerror = (event) => {
        reject(event.error || new Error('Perekaman video 3D gagal.'))
      }
    })

    recorder.start()
    const durationTimer = new Promise((resolve) => {
      window.setTimeout(resolve, durationMs)
    })

    await Promise.race([
      durationTimer,
      recordingPromise.then(() => undefined),
    ])

    if (recorder.state !== 'inactive') {
      recorder.stop()
    }

    const videoBlob = await recordingPromise
    const ext = supportedMime.includes('mp4') ? 'mp4' : 'webm'
    const safeName = String(fileNamePrefix || shirtName || 'garment')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')

    const fileName = `${safeName}-animation-${Date.now()}.${ext}`
    triggerBlobDownload(videoBlob, fileName)

    return { fileName, format: ext }
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
}

/**
 * Ekspor Lembar Panduan Letak Desain Kaos (4 sisi: Depan, Belakang, Lengan Kiri, Lengan Kanan)
 * berupa gambar kaos 3D yang sudah dikustomisasi beserta informasi warna, ukuran, kain, dan area cetak.
 */
export async function exportGarmentPlacementSheet({
  gl,
  scene,
  camera,
  shirtName = 'Basic T-Shirt',
  projectName = 'Desain Saya',
  selectedColor = '#FFFFFF',
  selectedSize = 'M',
  fabricLabel = 'Cotton Combed 30s',
  materialEffects = {},
  printAreas = [],
  sidePreviews = {},
  activeSide = 'front',
  designPreview = null,
}) {
  if (!gl?.domElement || !scene || !camera) {
    throw new Error('Viewer 3D belum siap. Aktifkan mode Split atau 3D terlebih dahulu.')
  }

  const sheetWidth = 2000
  const sheetHeight = 1660
  const outCanvas = document.createElement('canvas')
  outCanvas.width = sheetWidth
  outCanvas.height = sheetHeight

  const ctx = outCanvas.getContext('2d')
  if (!ctx) {
    throw new Error('Browser gagal menyiapkan kanvas lembar letak desain.')
  }

  const views = buildPlacementSheetSideDescriptors({
    printAreas,
    sidePreviews,
    activeSide,
    designPreview,
  })
  const designedCount = views.filter((v) => v.hasDesign).length

  // Latar belakang editorial warm-neutral
  ctx.fillStyle = '#F4F1EC'
  ctx.fillRect(0, 0, sheetWidth, sheetHeight)

  // Header sheet
  const pad = 48
  const headerH = 152
  ctx.fillStyle = '#FAF8F5'
  ctx.fillRect(pad, pad, sheetWidth - pad * 2, headerH)
  ctx.strokeStyle = '#D5D0C8'
  ctx.lineWidth = 2
  ctx.strokeRect(pad, pad, sheetWidth - pad * 2, headerH)

  ctx.fillStyle = '#777B68'
  ctx.font = '600 18px "IBM Plex Mono", monospace'
  ctx.fillText('DIGITAL SABLON STUDIO · PANDUAN LETAK DESAIN KAOS', pad + 28, pad + 40)

  ctx.fillStyle = '#242522'
  ctx.font = '700 34px "Space Grotesk", Inter, sans-serif'
  const headerTitle = `${projectName || 'Desain Saya'} — ${shirtName}`
  ctx.fillText(headerTitle.slice(0, 56), pad + 28, pad + 86)

  const effectTags = []
  if (materialEffects?.acidWash?.enabled) effectTags.push('Acid Wash')
  if (materialEffects?.puffPrint?.enabled) effectTags.push('Puff Print 3D')
  const effectsText = effectTags.length > 0 ? ` · Efek: ${effectTags.join(', ')}` : ''

  ctx.fillStyle = '#65655F'
  ctx.font = '500 20px Inter, sans-serif'
  ctx.fillText(
    `Ukuran: ${selectedSize} · Kain: ${fabricLabel}${effectsText} · Sisi berdesain: ${designedCount}/4`,
    pad + 28,
    pad + 124
  )

  // Color swatch & date on right side of header
  const rightMetaX = sheetWidth - pad - 310
  ctx.fillStyle = selectedColor || '#FFFFFF'
  ctx.fillRect(rightMetaX, pad + 42, 48, 48)
  ctx.strokeStyle = '#242522'
  ctx.lineWidth = 2
  ctx.strokeRect(rightMetaX, pad + 42, 48, 48)

  ctx.fillStyle = '#242522'
  ctx.font = '700 22px "IBM Plex Mono", monospace'
  ctx.fillText(String(selectedColor || '#FFFFFF').toUpperCase(), rightMetaX + 64, pad + 64)

  ctx.fillStyle = '#65655F'
  ctx.font = '500 16px "IBM Plex Mono", monospace'
  ctx.fillText(
    `WARNA KAIN · ${new Date().toLocaleDateString('id-ID')}`,
    rightMetaX + 64,
    pad + 90
  )

  // Simpan kamera aktif lalu render keempat sudut pandang model 3D
  const savedPosition = camera.position.clone()
  const savedQuaternion = camera.quaternion.clone()
  const sourceCanvas = gl.domElement

  const gap = 28
  const gridTop = pad + headerH + 28
  const footerH = 68
  const gridHeight = sheetHeight - gridTop - pad - footerH
  const cardW = Math.floor((sheetWidth - pad * 2 - gap) / 2)
  const cardH = Math.floor((gridHeight - gap) / 2)
  const cardHeaderH = 62

  try {
    views.forEach((view, index) => {
      const col = index % 2
      const row = Math.floor(index / 2)
      const x = pad + col * (cardW + gap)
      const y = gridTop + row * (cardH + gap)

      // Pindahkan kamera ke sudut sisi target
      const camX = view.distance * Math.sin(view.polar) * Math.sin(view.azimuth)
      const camY = view.distance * Math.cos(view.polar) + 0.06
      const camZ = view.distance * Math.sin(view.polar) * Math.cos(view.azimuth)
      camera.position.set(camX, camY, camZ)
      camera.lookAt(0, 0.05, 0)
      camera.updateMatrixWorld(true)
      gl.render(scene, camera)

      // Kartu panel sisi
      ctx.fillStyle = '#FAF8F5'
      ctx.fillRect(x, y, cardW, cardH)
      ctx.strokeStyle = '#D5D0C8'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, cardW, cardH)

      // Stage 3D background
      const stageX = x + 16
      const stageY = y + cardHeaderH
      const stageW = cardW - 32
      const stageH = cardH - cardHeaderH - 16

      ctx.fillStyle = '#E9E9E5'
      ctx.fillRect(stageX, stageY, stageW, stageH)

      // Gambar render WebGL kaos 3D dengan proporsi terjaga (contain)
      const srcW = sourceCanvas.width || 1024
      const srcH = sourceCanvas.height || 1024
      const scale = Math.min(stageW / srcW, stageH / srcH)
      const drawW = Math.round(srcW * scale)
      const drawH = Math.round(srcH * scale)
      const offsetX = stageX + Math.round((stageW - drawW) / 2)
      const offsetY = stageY + Math.round((stageH - drawH) / 2)
      ctx.drawImage(sourceCanvas, offsetX, offsetY, drawW, drawH)

      // Header kartu (label sisi, status, & ukuran area cetak)
      ctx.fillStyle = '#242522'
      ctx.font = '700 20px "Space Grotesk", Inter, sans-serif'
      ctx.fillText(view.label, x + 20, y + 38)

      // Status pill
      const statusText = view.hasDesign ? 'ADA DESAIN' : 'POLOS'
      ctx.font = '700 13px "IBM Plex Mono", monospace'
      const pillW = ctx.measureText(statusText).width + 20
      const pillX = x + cardW - pillW - 20
      ctx.fillStyle = view.hasDesign ? '#242522' : '#EAE6DF'
      ctx.fillRect(pillX, y + 18, pillW, 26)
      ctx.fillStyle = view.hasDesign ? '#FFFFFF' : '#65655F'
      ctx.fillText(statusText, pillX + 10, y + 36)

      // Spec area cetak di pojok kiri bawah stage
      ctx.fillStyle = 'rgba(250, 248, 245, 0.92)'
      const specText = `AREA CETAK: ${view.areaSpec}`
      ctx.font = '600 14px "IBM Plex Mono", monospace'
      const specW = ctx.measureText(specText).width + 20
      ctx.fillRect(stageX + 12, stageY + stageH - 38, specW, 26)
      ctx.strokeStyle = '#D5D0C8'
      ctx.lineWidth = 1
      ctx.strokeRect(stageX + 12, stageY + stageH - 38, specW, 26)
      ctx.fillStyle = '#242522'
      ctx.fillText(specText, stageX + 22, stageY + stageH - 20)
    })
  } finally {
    camera.position.copy(savedPosition)
    camera.quaternion.copy(savedQuaternion)
    camera.updateMatrixWorld(true)
    gl.render(scene, camera)
  }

  // Footer catatan produksi mandiri
  const footerY = sheetHeight - pad - 22
  ctx.fillStyle = '#65655F'
  ctx.font = '500 16px "IBM Plex Mono", monospace'
  ctx.fillText(
    'PANDUAN LETAK SABLON MANDIRI (DTF / DTG / PLASTISOL) · GUNAKAN BERSAMA FILE CETAK PNG 300 DPI TRANSPARAN',
    pad,
    footerY
  )

  const blob = await new Promise((resolve, reject) => {
    outCanvas.toBlob(
      (resultBlob) =>
        resultBlob
          ? resolve(resultBlob)
          : reject(new Error('Browser gagal membuat gambar lembar letak desain.')),
      'image/png',
      1
    )
  })

  const safeName =
    String(projectName || shirtName || 'kaos')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kaos'
  const fileName = `digital-sablon-letak-desain-${safeName}-${Date.now()}.png`
  triggerBlobDownload(blob, fileName)

  return {
    fileName,
    width: sheetWidth,
    height: sheetHeight,
    designedCount,
    format: 'png',
  }
}
