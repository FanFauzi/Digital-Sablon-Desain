import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import * as THREE from 'three'

import { PRINT_PLACEMENT_PRESETS } from '../src/features/configurator/store/configuratorStore.js'
import {
  computeUniformExportPlacement,
  getPlacementFromPreset,
} from '../src/features/editor/utils/placementUtils.js'
import { getCloudProjectId } from '../src/utils/projectIds.js'
import { createAnalysisCacheKey } from '../src/features/editor/utils/analysisCacheKey.js'
import { syncCameraToPrintSide } from '../src/features/configurator/utils/cameraView.js'
import { addPngDpiMetadata } from '../src/features/editor/utils/pngDpiMetadata.js'
import {
  buildExactGarmentSurfaceMeshes,
  mergeGeometriesToIndexed,
} from '../src/features/configurator/utils/garmentSurfaceMesh.js'
import {
  FALLBACK_SHIRTS,
  PRINT_REFERENCE_GUIDES,
  getFallbackShirtById,
} from '../src/data/studioReferences.js'
import { buildPlacementSheetSideDescriptors } from '../src/features/configurator/services/exportService.js'

test('placement utility preserves position and size from every configured preset', () => {
  for (const preset of PRINT_PLACEMENT_PRESETS) {
    const placement = getPlacementFromPreset(preset.id, PRINT_PLACEMENT_PRESETS)

    assert.equal(placement.area, preset.side || preset.label)
    assert.ok(typeof placement.area === 'string' && placement.area.length > 0)
    assert.equal(placement.position_code, preset.code || preset.id)
    assert.equal(placement.position_x_percent, preset.position_x_percent)
    assert.equal(placement.position_y_percent, preset.position_y_percent)
    assert.equal(placement.width_percent, preset.width_percent)
  }
})

test('placement utility rejects unknown preset identifiers', () => {
  assert.throws(
    () => getPlacementFromPreset('not-a-real-zone', PRINT_PLACEMENT_PRESETS),
    /Preset penempatan desain tidak dikenali/
  )
})

test('cloud project identifier is normalized to the numeric server ID string', () => {
  assert.equal(getCloudProjectId('cloud:123'), '123')
})

test('local, missing, and malformed project identifiers are not sent to cloud APIs', () => {
  assert.equal(getCloudProjectId('local:123'), null)
  assert.equal(getCloudProjectId(null), null)
  assert.equal(getCloudProjectId('cloud:0'), null)
  assert.equal(getCloudProjectId('cloud:abc'), null)
  assert.equal(getCloudProjectId('cloud:12/exports'), null)
})

test('AI analysis cache changes when the garment context changes', () => {
  const base = {
    editorId: 'artwork-1',
    currentSide: 'front',
    shirtType: 'tshirt',
    currentColor: '#ffffff',
  }

  assert.notEqual(
    createAnalysisCacheKey(base),
    createAnalysisCacheKey({ ...base, currentSide: 'back' })
  )
  assert.notEqual(
    createAnalysisCacheKey(base),
    createAnalysisCacheKey({ ...base, shirtType: 'hoodie' })
  )
  assert.notEqual(
    createAnalysisCacheKey(base),
    createAnalysisCacheKey({ ...base, currentColor: '#000000' })
  )
  assert.equal(createAnalysisCacheKey({ ...base, editorId: null }), null)
})

test('camera view updates only after the print side switch succeeds', async () => {
  let cameraView = 'front'
  let requestedSide = null

  const switched = await syncCameraToPrintSide(
    'back',
    async (side) => {
      requestedSide = side
      return true
    },
    (side) => {
      cameraView = side
    }
  )

  assert.equal(requestedSide, 'back')
  assert.equal(switched, true)
  assert.equal(cameraView, 'back')
})

test('camera view stays on the active side when the editor switch is blocked', async () => {
  let cameraView = 'front'

  const switched = await syncCameraToPrintSide(
    'back',
    async () => false,
    (side) => {
      cameraView = side
    }
  )

  assert.equal(switched, false)
  assert.equal(cameraView, 'front')
})

function pngCrc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii')
  const payload = Buffer.concat([typeBytes, data])
  const chunk = Buffer.alloc(12 + data.length)
  chunk.writeUInt32BE(data.length, 0)
  typeBytes.copy(chunk, 4)
  data.copy(chunk, 8)
  chunk.writeUInt32BE(pngCrc32(payload), 8 + data.length)
  return chunk
}

function createTestPng(existingDpi = null) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const header = Buffer.alloc(13)
  header.writeUInt32BE(1, 0)
  header.writeUInt32BE(1, 4)
  header[8] = 8
  header[9] = 6

  const chunks = [
    pngChunk('IHDR', header),
  ]

  if (existingDpi) {
    const pixelsPerMeter = Math.round(existingDpi / 0.0254)
    const phys = Buffer.alloc(9)
    phys.writeUInt32BE(pixelsPerMeter, 0)
    phys.writeUInt32BE(pixelsPerMeter, 4)
    phys[8] = 1
    chunks.push(pngChunk('pHYs', phys))
  }

  chunks.push(
    pngChunk('IDAT', Buffer.from('789c636000020000050001', 'hex')),
    pngChunk('IEND', Buffer.alloc(0))
  )

  return new Blob([signature, ...chunks], { type: 'image/png' })
}

async function readPngChunks(blob) {
  const source = Buffer.from(await blob.arrayBuffer())
  const chunks = []
  let offset = 8

  while (offset + 12 <= source.length) {
    const length = source.readUInt32BE(offset)
    const type = source.toString('ascii', offset + 4, offset + 8)
    const data = source.subarray(offset + 8, offset + 8 + length)
    chunks.push({ type, data })
    offset += 12 + length
    if (type === 'IEND') break
  }

  return chunks
}

test('PNG export embeds the selected DPI as a valid pHYs chunk', async () => {
  const result = await addPngDpiMetadata(createTestPng(), 300)
  const chunks = await readPngChunks(result)
  const physChunks = chunks.filter((chunk) => chunk.type === 'pHYs')
  const idatIndex = chunks.findIndex((chunk) => chunk.type === 'IDAT')
  const physIndex = chunks.findIndex((chunk) => chunk.type === 'pHYs')
  const pixelsPerMeter = Math.round(300 / 0.0254)

  assert.equal(result.type, 'image/png')
  assert.equal(physChunks.length, 1)
  assert.equal(physChunks[0].data.length, 9)
  assert.equal(physChunks[0].data.readUInt32BE(0), pixelsPerMeter)
  assert.equal(physChunks[0].data.readUInt32BE(4), pixelsPerMeter)
  assert.equal(physChunks[0].data[8], 1)
  assert.ok(physIndex > chunks.findIndex((chunk) => chunk.type === 'IHDR'))
  assert.ok(physIndex < idatIndex)
})

test('PNG export replaces existing DPI metadata instead of duplicating it', async () => {
  const result = await addPngDpiMetadata(createTestPng(96), 300)
  const chunks = await readPngChunks(result)
  const physChunks = chunks.filter((chunk) => chunk.type === 'pHYs')

  assert.equal(physChunks.length, 1)
  assert.equal(physChunks[0].data.readUInt32BE(0), Math.round(300 / 0.0254))
})

test('PNG export rejects unsupported DPI values and truncated PNG files', async () => {
  await assert.rejects(() => addPngDpiMetadata(createTestPng(), 0), /72–600/)
  await assert.rejects(() => addPngDpiMetadata(createTestPng(), 601), /72–600/)
  await assert.rejects(
    () => addPngDpiMetadata(new Blob([Buffer.from([137, 80, 78, 71])]), 300),
    /PNG yang valid/
  )
  await assert.rejects(
    () => addPngDpiMetadata(new Blob([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])]), 300),
    /struktur IHDR, IDAT, atau IEND/
  )
})

test('3D garment surface extractor builds front, back, and sleeve print meshes with UVs in [0, 1]', () => {
  const torso = new THREE.BoxGeometry(1.0, 1.5, 0.36, 6, 8, 2)
  const leftSleeve = new THREE.BoxGeometry(0.45, 0.55, 0.3, 4, 4, 2)
  leftSleeve.translate(0.7, 0.35, 0)
  const rightSleeve = new THREE.BoxGeometry(0.45, 0.55, 0.3, 4, 4, 2)
  rightSleeve.translate(-0.7, 0.35, 0)

  const merged = mergeGeometriesToIndexed([torso, leftSleeve, rightSleeve])
  merged.computeBoundingBox()

  const { printMeshes, surfaceMapping } = buildExactGarmentSurfaceMeshes(
    merged,
    merged.boundingBox
  )

  for (const meshKey of ['Print_Front', 'Print_Back', 'Print_LeftSleeve', 'Print_RightSleeve']) {
    const geom = printMeshes[meshKey]
    assert.ok(geom, `${meshKey} should be generated`)
    assert.ok(geom.index.count >= 6, `${meshKey} should contain triangles`)

    const uv = geom.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i)
      const v = uv.getY(i)
      assert.ok(u >= 0 && u <= 1, `${meshKey} u out of bounds: ${u}`)
      assert.ok(v >= 0 && v <= 1, `${meshKey} v out of bounds: ${v}`)
    }
  }

  assert.ok(surfaceMapping.silhouettes.front.length >= 6)
  assert.ok(surfaceMapping.silhouettes.back.length >= 6)
  assert.ok(surfaceMapping.aspectRatios.front > 0)
})

test('open studio self-print references map to valid silhouettes, print sides, presets, and HEX colors', () => {
  const validSides = new Set(['front', 'back', 'left_sleeve', 'right_sleeve'])

  for (const shirt of FALLBACK_SHIRTS) {
    assert.equal(shirt.print_areas.length, 4)
    for (const area of shirt.print_areas) {
      assert.ok(validSides.has(area.view_side))
      assert.ok(area.physical_width_cm > 0 && area.physical_height_cm > 0)
      assert.equal(area.dpi, 300)
    }
  }

  for (const ref of PRINT_REFERENCE_GUIDES) {
    const garment = getFallbackShirtById(ref.garmentId)
    assert.equal(garment.id, ref.garmentId)
    assert.ok(validSides.has(ref.side))
    assert.match(ref.suggestedColor, /^#[0-9A-Fa-f]{6}$/)
    const placement = getPlacementFromPreset(ref.preset, PRINT_PLACEMENT_PRESETS)
    assert.ok(placement.width_percent > 0)
  }
})

test('garment placement sheet describes all 4 sides with accurate design status and physical specs', () => {
  const hoodie = getFallbackShirtById(3)
  const descriptors = buildPlacementSheetSideDescriptors({
    printAreas: hoodie.print_areas,
    sidePreviews: {
      front: 'data:image/png;base64,front',
      back: null,
      left_sleeve: 'data:image/png;base64,sleeve',
      right_sleeve: null,
    },
    activeSide: 'back',
    designPreview: 'data:image/png;base64,active-back',
  })

  assert.equal(descriptors.length, 4)
  assert.deepEqual(
    descriptors.map((d) => [d.id, d.hasDesign, d.areaSpec]),
    [
      ['front', true, '26 × 26 cm · 300 DPI'],
      ['back', true, '32 × 42 cm · 300 DPI'],
      ['left_sleeve', true, '10 × 28 cm · 300 DPI'],
      ['right_sleeve', false, '10 × 28 cm · 300 DPI'],
    ]
  )
})

test('PNG print export keeps exact 1:1 aspect ratio without stretching when canvas ratio differs from physical print box', () => {
  // Simulasi T-Shirt: area kanvas 2D mengikuti siluet 3D (920 × 821, rasio ~1.12),
  // sedangkan ukuran cetak fisik depan 28 × 36 cm @ 300 DPI = 3307 × 4252 px (rasio ~0.78).
  const placement = computeUniformExportPlacement({
    sourceWidth: 920,
    sourceHeight: 821,
    targetWidth: 3307,
    targetHeight: 4252,
  })

  const sourceRatio = 920 / 821
  const exportedRatio = placement.drawWidth / placement.drawHeight

  assert.ok(
    Math.abs(sourceRatio - exportedRatio) < 0.002,
    `Aspek rasio harus tetap ${sourceRatio.toFixed(4)}, bukan ${exportedRatio.toFixed(4)}`
  )
  assert.ok(placement.drawWidth <= 3307 && placement.drawHeight <= 4252)
  assert.equal(placement.offsetX, Math.round((3307 - placement.drawWidth) / 2))
  assert.equal(placement.offsetY, Math.round((4252 - placement.drawHeight) / 2))
})
