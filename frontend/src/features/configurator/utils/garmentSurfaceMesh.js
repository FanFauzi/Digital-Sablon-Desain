import * as THREE from 'three'

function isFiniteBounds(minVal, maxVal) {
  return Number.isFinite(minVal) && Number.isFinite(maxVal) && maxVal > minVal
}

/**
 * Gabungkan seluruh sub-mesh pakaian menjadi satu BufferGeometry terindeks yang bersih
 * agar sablon dapat menempel mulus melintasi dada, bahu, kerah, hingga lengan.
 */
export function mergeGeometriesToIndexed(geometries) {
  let totalVerts = 0
  let totalIndices = 0

  geometries.forEach((g) => {
    const pos = g.attributes.position
    if (!pos) return
    if (!g.attributes.normal) {
      g.computeVertexNormals()
    }
    totalVerts += pos.count
    totalIndices += g.index ? g.index.count : pos.count
  })

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const indices = new Uint32Array(totalIndices)

  let vOffset = 0
  let iOffset = 0

  geometries.forEach((g) => {
    const pos = g.attributes.position
    if (!pos) return
    const norm = g.attributes.normal
    const uv = g.attributes.uv
    const count = pos.count

    for (let i = 0; i < count; i++) {
      const dst3 = (vOffset + i) * 3
      positions[dst3] = pos.getX(i)
      positions[dst3 + 1] = pos.getY(i)
      positions[dst3 + 2] = pos.getZ(i)

      if (norm) {
        normals[dst3] = norm.getX(i)
        normals[dst3 + 1] = norm.getY(i)
        normals[dst3 + 2] = norm.getZ(i)
      }
      if (uv) {
        const dst2 = (vOffset + i) * 2
        uvs[dst2] = uv.getX(i)
        uvs[dst2 + 1] = uv.getY(i)
      }
    }

    if (g.index) {
      const idxArr = g.index.array
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOffset + i] = idxArr[i] + vOffset
      }
      iOffset += idxArr.length
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i
      }
      iOffset += count
    }

    vOffset += count
  })

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  return merged
}

/**
 * Ekstrak mesh permukaan cetak (Front, Back, Left Sleeve, Right Sleeve)
 * langsung dari segitiga asli model 3D sekaligus menghasilkan kontur siluet 2D.
 */
export function buildExactGarmentSurfaceMeshes(mergedBodyGeom, bbox) {
  const posAttr = mergedBodyGeom.attributes.position
  const normAttr = mergedBodyGeom.attributes.normal
  const indexAttr = mergedBodyGeom.index
  const vertexCount = posAttr.count
  const indexArray = indexAttr.array

  const minX = bbox.min.x
  const maxX = bbox.max.x
  const minY = bbox.min.y
  const maxY = bbox.max.y
  const minZ = bbox.min.z
  const maxZ = bbox.max.z

  const width = Math.max(0.001, maxX - minX)
  const height = Math.max(0.001, maxY - minY)

  const gridRes = 36
  const cellMinZ = new Float32Array(gridRes * gridRes).fill(Infinity)
  const cellMaxZ = new Float32Array(gridRes * gridRes).fill(-Infinity)

  const silRows = 44
  const rowMinX = new Float32Array(silRows).fill(Infinity)
  const rowMaxX = new Float32Array(silRows).fill(-Infinity)

  const leftSleeveXThreshold = minX + width * 0.64
  const rightSleeveXThreshold = minX + width * 0.36

  let lMinY = Infinity
  let lMaxY = -Infinity
  let lMinZ = Infinity
  let lMaxZ = -Infinity

  let rMinY = Infinity
  let rMaxY = -Infinity
  let rMinZ = Infinity
  let rMaxZ = -Infinity

  const baseUvAttr = mergedBodyGeom.attributes.uv
  let hasNonZeroUv = false
  if (baseUvAttr) {
    for (let i = 0; i < Math.min(vertexCount, 200); i++) {
      if (baseUvAttr.getX(i) !== 0 || baseUvAttr.getY(i) !== 0) {
        hasNonZeroUv = true
        break
      }
    }
  }

  for (let i = 0; i < vertexCount; i++) {
    const vx = posAttr.getX(i)
    const vy = posAttr.getY(i)
    const vz = posAttr.getZ(i)

    const nx = Math.max(
      0,
      Math.min(gridRes - 1, Math.floor(((vx - minX) / width) * gridRes))
    )
    const ny = Math.max(
      0,
      Math.min(gridRes - 1, Math.floor(((vy - minY) / height) * gridRes))
    )
    const cellIdx = ny * gridRes + nx
    if (vz < cellMinZ[cellIdx]) cellMinZ[cellIdx] = vz
    if (vz > cellMaxZ[cellIdx]) cellMaxZ[cellIdx] = vz

    const sRow = Math.max(
      0,
      Math.min(silRows - 1, Math.floor(((maxY - vy) / height) * silRows))
    )
    if (vx < rowMinX[sRow]) rowMinX[sRow] = vx
    if (vx > rowMaxX[sRow]) rowMaxX[sRow] = vx

    if (vx >= leftSleeveXThreshold) {
      if (vy < lMinY) lMinY = vy
      if (vy > lMaxY) lMaxY = vy
      if (vz < lMinZ) lMinZ = vz
      if (vz > lMaxZ) lMaxZ = vz
    } else if (vx <= rightSleeveXThreshold) {
      if (vy < rMinY) rMinY = vy
      if (vy > rMaxY) rMaxY = vy
      if (vz < rMinZ) rMinZ = vz
      if (vz > rMaxZ) rMaxZ = vz
    }

    if (!hasNonZeroUv && baseUvAttr) {
      baseUvAttr.setXY(i, (vx - minX) / width, (vy - minY) / height)
    }
  }

  if (!isFiniteBounds(lMinY, lMaxY)) {
    lMinY = minY + height * 0.45
    lMaxY = maxY - height * 0.08
    lMinZ = minZ
    lMaxZ = maxZ
  }
  if (!isFiniteBounds(rMinY, rMaxY)) {
    rMinY = minY + height * 0.45
    rMaxY = maxY - height * 0.08
    rMinZ = minZ
    rMaxZ = maxZ
  }

  const lHeight = Math.max(0.05, lMaxY - lMinY)
  const lDepth = Math.max(0.05, lMaxZ - lMinZ)
  const rHeight = Math.max(0.05, rMaxY - rMinY)
  const rDepth = Math.max(0.05, rMaxZ - rMinZ)

  const uvFront = new Float32Array(vertexCount * 2)
  const uvBack = new Float32Array(vertexCount * 2)
  const uvLeftSleeve = new Float32Array(vertexCount * 2)
  const uvRightSleeve = new Float32Array(vertexCount * 2)

  for (let i = 0; i < vertexCount; i++) {
    const vx = posAttr.getX(i)
    const vy = posAttr.getY(i)
    const vz = posAttr.getZ(i)
    const idx2 = i * 2

    const uF = 0.015 + ((vx - minX) / width) * 0.97
    const vF = 0.015 + ((vy - minY) / height) * 0.97
    uvFront[idx2] = uF
    uvFront[idx2 + 1] = vF

    const uB = 0.015 + ((maxX - vx) / width) * 0.97
    uvBack[idx2] = uB
    uvBack[idx2 + 1] = vF

    const uLS = 0.04 + ((lMaxZ - vz) / lDepth) * 0.92
    const vLS = 0.04 + ((vy - lMinY) / lHeight) * 0.92
    uvLeftSleeve[idx2] = uLS
    uvLeftSleeve[idx2 + 1] = vLS

    const uRS = 0.04 + ((vz - rMinZ) / rDepth) * 0.92
    const vRS = 0.04 + ((vy - rMinY) / rHeight) * 0.92
    uvRightSleeve[idx2] = uRS
    uvRightSleeve[idx2 + 1] = vRS
  }

  const sleeveGridRes = 24
  const leftSleeveMinXGrid = new Float32Array(sleeveGridRes * sleeveGridRes).fill(Infinity)
  const leftSleeveMaxXGrid = new Float32Array(sleeveGridRes * sleeveGridRes).fill(-Infinity)
  const rightSleeveMinXGrid = new Float32Array(sleeveGridRes * sleeveGridRes).fill(Infinity)
  const rightSleeveMaxXGrid = new Float32Array(sleeveGridRes * sleeveGridRes).fill(-Infinity)

  for (let i = 0; i < vertexCount; i++) {
    const vx = posAttr.getX(i)
    const vy = posAttr.getY(i)
    const vz = posAttr.getZ(i)

    if (vx >= leftSleeveXThreshold * 0.9) {
      const sy = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((vy - lMinY) / lHeight) * sleeveGridRes))
      )
      const sz = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((vz - lMinZ) / lDepth) * sleeveGridRes))
      )
      const sIdx = sy * sleeveGridRes + sz
      if (vx < leftSleeveMinXGrid[sIdx]) leftSleeveMinXGrid[sIdx] = vx
      if (vx > leftSleeveMaxXGrid[sIdx]) leftSleeveMaxXGrid[sIdx] = vx
    } else if (vx <= rightSleeveXThreshold * 0.9) {
      const sy = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((vy - rMinY) / rHeight) * sleeveGridRes))
      )
      const sz = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((vz - rMinZ) / rDepth) * sleeveGridRes))
      )
      const sIdx = sy * sleeveGridRes + sz
      if (vx < rightSleeveMinXGrid[sIdx]) rightSleeveMinXGrid[sIdx] = vx
      if (vx > rightSleeveMaxXGrid[sIdx]) rightSleeveMaxXGrid[sIdx] = vx
    }
  }

  const frontIndices = []
  const backIndices = []
  const leftSleeveIndices = []
  const rightSleeveIndices = []

  for (let i = 0; i < indexArray.length; i += 3) {
    const a = indexArray[i]
    const b = indexArray[i + 1]
    const c = indexArray[i + 2]

    const ax = posAttr.getX(a),
      ay = posAttr.getY(a),
      az = posAttr.getZ(a)
    const bx = posAttr.getX(b),
      by = posAttr.getY(b),
      bz = posAttr.getZ(b)
    const cx = posAttr.getX(c),
      cy = posAttr.getY(c),
      cz = posAttr.getZ(c)

    const midX = (ax + bx + cx) / 3
    const midY = (ay + by + cy) / 3
    const midZ = (az + bz + cz) / 3

    const cellX = Math.max(
      0,
      Math.min(gridRes - 1, Math.floor(((midX - minX) / width) * gridRes))
    )
    const cellY = Math.max(
      0,
      Math.min(gridRes - 1, Math.floor(((midY - minY) / height) * gridRes))
    )
    const cIdx = cellY * gridRes + cellX
    const cMinZ = Number.isFinite(cellMinZ[cIdx]) ? cellMinZ[cIdx] : minZ
    const cMaxZ = Number.isFinite(cellMaxZ[cIdx]) ? cellMaxZ[cIdx] : maxZ
    const cMidZ = (cMinZ + cMaxZ) * 0.5
    const cSpanZ = cMaxZ - cMinZ

    if (
      midZ >= cMidZ - 0.015 &&
      (cSpanZ < 0.045 || midZ >= cMaxZ - Math.max(0.04, cSpanZ * 0.45))
    ) {
      frontIndices.push(a, b, c)
    }

    if (
      midZ <= cMidZ + 0.015 &&
      (cSpanZ < 0.045 || midZ <= cMinZ + Math.max(0.04, cSpanZ * 0.45))
    ) {
      backIndices.push(a, b, c)
    }

    if (
      midX >= leftSleeveXThreshold * 0.9 &&
      midY >= lMinY - 0.02 &&
      midY <= lMaxY + 0.02
    ) {
      const sy = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((midY - lMinY) / lHeight) * sleeveGridRes))
      )
      const sz = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((midZ - lMinZ) / lDepth) * sleeveGridRes))
      )
      const sIdx = sy * sleeveGridRes + sz
      const sMinX = Number.isFinite(leftSleeveMinXGrid[sIdx])
        ? leftSleeveMinXGrid[sIdx]
        : leftSleeveXThreshold
      const sMaxX = Number.isFinite(leftSleeveMaxXGrid[sIdx])
        ? leftSleeveMaxXGrid[sIdx]
        : maxX
      const sMidX = (sMinX + sMaxX) * 0.5
      if (midX >= sMidX - 0.02) {
        leftSleeveIndices.push(a, b, c)
      }
    }

    if (
      midX <= rightSleeveXThreshold * 0.9 &&
      midY >= rMinY - 0.02 &&
      midY <= rMaxY + 0.02
    ) {
      const sy = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((midY - rMinY) / rHeight) * sleeveGridRes))
      )
      const sz = Math.max(
        0,
        Math.min(sleeveGridRes - 1, Math.floor(((midZ - rMinZ) / rDepth) * sleeveGridRes))
      )
      const sIdx = sy * sleeveGridRes + sz
      const sMinX = Number.isFinite(rightSleeveMinXGrid[sIdx])
        ? rightSleeveMinXGrid[sIdx]
        : minX
      const sMaxX = Number.isFinite(rightSleeveMaxXGrid[sIdx])
        ? rightSleeveMaxXGrid[sIdx]
        : rightSleeveXThreshold
      const sMidX = (sMinX + sMaxX) * 0.5
      if (midX <= sMidX + 0.02) {
        rightSleeveIndices.push(a, b, c)
      }
    }
  }

  const createCompactPrintGeometry = (uvArray, triIndices, offsetX, offsetY, offsetZ) => {
    const vertexMap = new Int32Array(vertexCount).fill(-1)
    const remappedIndices = new Uint32Array(triIndices.length)
    let compactCount = 0

    for (let i = 0; i < triIndices.length; i++) {
      const origIdx = triIndices[i]
      let mapped = vertexMap[origIdx]
      if (mapped === -1) {
        mapped = compactCount++
        vertexMap[origIdx] = mapped
      }
      remappedIndices[i] = mapped
    }

    const compactPos = new Float32Array(compactCount * 3)
    const compactNorm = new Float32Array(compactCount * 3)
    const compactUv = new Float32Array(compactCount * 2)

    for (let origIdx = 0; origIdx < vertexCount; origIdx++) {
      const mapped = vertexMap[origIdx]
      if (mapped === -1) continue

      const dst3 = mapped * 3
      compactPos[dst3] = posAttr.getX(origIdx) + offsetX
      compactPos[dst3 + 1] = posAttr.getY(origIdx) + offsetY
      compactPos[dst3 + 2] = posAttr.getZ(origIdx) + offsetZ

      if (normAttr) {
        compactNorm[dst3] = normAttr.getX(origIdx)
        compactNorm[dst3 + 1] = normAttr.getY(origIdx)
        compactNorm[dst3 + 2] = normAttr.getZ(origIdx)
      }

      const src2 = origIdx * 2
      const dst2 = mapped * 2
      compactUv[dst2] = uvArray[src2]
      compactUv[dst2 + 1] = uvArray[src2 + 1]
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(compactPos, 3))
    geom.setAttribute('normal', new THREE.BufferAttribute(compactNorm, 3))
    geom.setAttribute('uv', new THREE.BufferAttribute(compactUv, 2))
    geom.setIndex(new THREE.BufferAttribute(remappedIndices, 1))
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    return geom
  }

  const frontSilhouettePoints = []
  for (let r = 0; r < silRows; r++) {
    if (!Number.isFinite(rowMaxX[r])) continue
    const u = (rowMaxX[r] - minX) / width
    const v = (r + 0.5) / silRows
    frontSilhouettePoints.push({ u, v })
  }
  for (let r = silRows - 1; r >= 0; r--) {
    if (!Number.isFinite(rowMinX[r])) continue
    const u = (rowMinX[r] - minX) / width
    const v = (r + 0.5) / silRows
    frontSilhouettePoints.push({ u, v })
  }

  const backSilhouettePoints = frontSilhouettePoints.map((pt) => ({
    u: 1 - pt.u,
    v: pt.v,
  }))

  return {
    printMeshes: {
      Print_Front: createCompactPrintGeometry(uvFront, frontIndices, 0, 0, 0.0035),
      Print_Back: createCompactPrintGeometry(uvBack, backIndices, 0, 0, -0.0035),
      Print_LeftSleeve: createCompactPrintGeometry(
        uvLeftSleeve,
        leftSleeveIndices,
        0.0035,
        0,
        0
      ),
      Print_RightSleeve: createCompactPrintGeometry(
        uvRightSleeve,
        rightSleeveIndices,
        -0.0035,
        0,
        0
      ),
    },
    surfaceMapping: {
      aspectRatios: {
        front: Number((width / height).toFixed(3)),
        back: Number((width / height).toFixed(3)),
        left_sleeve: Number((lDepth / lHeight).toFixed(3)),
        right_sleeve: Number((rDepth / rHeight).toFixed(3)),
      },
      silhouettes: {
        front: frontSilhouettePoints,
        back: backSilhouettePoints,
        left_sleeve: null,
        right_sleeve: null,
      },
    },
  }
}

