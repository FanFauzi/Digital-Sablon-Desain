import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import {
  FABRIC_TEXTURES,
  GARMENT_MODELS,
  useConfiguratorStore,
} from '../store/configuratorStore'
import {
  createPuffPrintBumpMap,
  getAcidWashTexture,
  getFabricBumpTexture,
} from '../services/textureService'
import {
  buildExactGarmentSurfaceMeshes,
  mergeGeometriesToIndexed,
} from '../utils/garmentSurfaceMesh'

const WHITE_1X1_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='

const modelCache = new Map()

/**
 * Buat LoadingManager yang mencegah error 404 tekstur eksternal bawaan file FBX
 * agar warna kaos & tekstur kain dikendalikan penuh oleh 3D Configurator.
 */
function createSafeLoadingManager() {
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((url) => {
    if (
      /\.(png|jpe?g|tga|bmp|dds|tif|webp)$/i.test(url) &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      return WHITE_1X1_DATA_URL
    }
    return url
  })
  return manager
}

/**
 * Normalisasi skala, posisi tengah, orientasi, dan area cetak untuk model .FBX maupun .GLB.
 */
function normalizeAndPrepareModel(rawRoot, orientationHint = '') {
  rawRoot.updateMatrixWorld(true)

  const bodyGeometries = []

  rawRoot.traverse((child) => {
    if (!child.isMesh || !child.geometry) return

    // Abaikan sub-mesh bernama Print_* dari GLB lama agar kita selalu membangun
    // permukaan cetak full-surface yang 100% menyatu dengan segitiga Garment_Body.
    if (String(child.name || '').startsWith('Print_')) {
      return
    }

    const geom = child.geometry.clone()
    geom.applyMatrix4(child.matrixWorld)
    bodyGeometries.push(geom)
  })

  // Model hoodie sumber mempunyai lebar pada sumbu Z dan kedalaman pada sumbu X.
  // Putar -90° Y sebelum bounds, UV, dan klasifikasi permukaan dihitung.
  // Ini menempatkan sisi dada pada +Z dan membetulkan label kedua lengan.
  if (orientationHint === 'hoodie-source-axes-positive-y') {
    const canonicalRotation = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
    bodyGeometries.forEach((geometry) => geometry.applyMatrix4(canonicalRotation))
  }

  if (bodyGeometries.length === 0) {
    return {
      bodyGeometries: [],
      totalVertices: 0,
      printMeshes: {},
      surfaceMapping: null,
    }
  }

  // GLTFLoader telah menerapkan transformasi node pada matrixWorld.
  // Setelah matrixWorld diterapkan ke geometri, hoodie sudah memakai konvensi:
  // X = lebar, Y = tinggi, Z = kedalaman depan/belakang.
  // Jangan putar lagi: rotasi Y 90° akan membuat kamera depan melihat sisi lengan.

  const computeCombinedBox = (geoms) => {
    const box = new THREE.Box3()
    geoms.forEach((g) => {
      g.computeBoundingBox()
      if (g.boundingBox) box.union(g.boundingBox)
    })
    return box
  }

  let bbox = computeCombinedBox(bodyGeometries)
  const size = new THREE.Vector3()
  bbox.getSize(size)

  // Jika model FBX berorientasi Z-up, putar ke Y-up
  if (size.z > size.y * 1.35) {
    const rotX = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
    bodyGeometries.forEach((g) => g.applyMatrix4(rotX))
    bbox = computeCombinedBox(bodyGeometries)
    bbox.getSize(size)
  }

  const center = new THREE.Vector3()
  bbox.getCenter(center)

  const maxSpan = Math.max(size.x, size.y, size.z, 0.001)
  const targetScale = 1.92 / maxSpan

  const scaleMatrix = new THREE.Matrix4().makeScale(
    targetScale,
    targetScale,
    targetScale
  )
  const translateMatrix = new THREE.Matrix4().makeTranslation(
    -center.x,
    -center.y,
    -center.z
  )

  bodyGeometries.forEach((g) => {
    g.applyMatrix4(translateMatrix)
    g.applyMatrix4(scaleMatrix)
  })

  const mergedBodyGeom = mergeGeometriesToIndexed(bodyGeometries)
  mergedBodyGeom.computeBoundingBox()
  mergedBodyGeom.computeBoundingSphere()
  const normalizedBox = mergedBodyGeom.boundingBox
  const totalVertices = mergedBodyGeom.attributes.position?.count || 0

  const { printMeshes, surfaceMapping } = buildExactGarmentSurfaceMeshes(
    mergedBodyGeom,
    normalizedBox
  )

  return {
    bodyGeometries: [mergedBodyGeom],
    totalVertices,
    printMeshes,
    surfaceMapping,
  }
}

/**
 * Periksa apakah path file model 3D benar-benar tersedia di server (bukan HTML fallback).
 */
async function probeModelPath(url) {
  if (!url) return false
  if (url.startsWith('blob:') || url.startsWith('data:')) return true

  try {
    const res = await fetch(encodeURI(url), { method: 'HEAD' })
    if (!res.ok) return false
    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    if (contentType.includes('text/html')) return false
    return true
  } catch {
    return false
  }
}

/**
 * Muat file .FBX atau .GLB dan kembalikan struktur geometri terstandarisasi.
 */
async function loadPrepared3DModel(url, formatHint = '', orientationHint = '') {
  const cacheKey = `${url}::${formatHint}::${orientationHint}`
  if (modelCache.has(cacheKey)) {
    return modelCache.get(cacheKey)
  }

  const isFbx =
    formatHint === 'fbx' || String(url).toLowerCase().endsWith('.fbx')
  const encodedUrl =
    url.startsWith('blob:') || url.startsWith('data:') ? url : encodeURI(url)

  const rawRoot = await new Promise((resolve, reject) => {
    if (isFbx) {
      const loader = new FBXLoader(createSafeLoadingManager())
      loader.load(
        encodedUrl,
        (fbxGroup) => resolve(fbxGroup),
        undefined,
        (err) => reject(err)
      )
    } else {
      const loader = new GLTFLoader(createSafeLoadingManager())
      loader.load(
        encodedUrl,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      )
    }
  })

  const prepared = normalizeAndPrepareModel(rawRoot, orientationHint)

  if (prepared.totalVertices <= 15000) {
    const allDeformable = [
      ...prepared.bodyGeometries,
      ...Object.values(prepared.printMeshes || {}),
    ]
    allDeformable.forEach((g) => {
      if (g?.attributes?.position && !g.userData.basePositions) {
        g.userData.basePositions = new Float32Array(
          g.attributes.position.array
        )
      }
    })
  }

  modelCache.set(cacheKey, prepared)
  return prepared
}

/**
 * Bungkus tekstur desain dengan border transparan 2px dan ClampToEdgeWrapping
 * agar sablon tidak pernah bocor/tertarik di luar area UV [0..1].
 */
function createClampedPrintTexture(imageElement) {
  const w = imageElement?.naturalWidth || imageElement?.width || 1024
  const h = imageElement?.naturalHeight || imageElement?.height || 1024

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  if (ctx && imageElement) {
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(imageElement, 2, 2, w - 4, h - 4)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.flipY = true
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

function PrintSurfaceTexture({
  geometry,
  src,
  puffPrint = {},
  fabricBumpMap = null,
  fabricBumpScale = 0.012,
}) {
  const [textures, setTextures] = useState({
    source: null,
    puffPrintEnabled: false,
    colorTexture: null,
    bumpTexture: null,
  })

  useEffect(() => {
    if (!src) return undefined

    let isCancelled = false
    let createdColorTex = null
    let createdBumpTex = null

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (isCancelled) return
      createdColorTex = createClampedPrintTexture(img)
      createdBumpTex = puffPrint?.enabled ? createPuffPrintBumpMap(img) : null
      if (createdBumpTex) {
        createdBumpTex.flipY = true
        createdBumpTex.wrapS = THREE.ClampToEdgeWrapping
        createdBumpTex.wrapT = THREE.ClampToEdgeWrapping
        createdBumpTex.needsUpdate = true
      }
      setTextures({
        source: src,
        puffPrintEnabled: Boolean(puffPrint?.enabled),
        colorTexture: createdColorTex,
        bumpTexture: createdBumpTex,
      })
    }
    img.onerror = () => {
      if (!isCancelled) {
        console.warn('Gagal memuat tekstur desain pada preview 3D:', src)
      }
    }
    img.src = src

    return () => {
      isCancelled = true
      if (createdColorTex) createdColorTex.dispose()
      if (createdBumpTex) createdBumpTex.dispose()
    }
  }, [src, puffPrint?.enabled])

  // Jangan render tekstur dari source sebelumnya ketika artwork sedang berganti.
  const isCurrentTexture =
    Boolean(src) &&
    textures.source === src &&
    textures.puffPrintEnabled === Boolean(puffPrint?.enabled)
  const activeColorTexture = isCurrentTexture ? textures.colorTexture : null
  const activeBumpTexture = isCurrentTexture ? textures.bumpTexture : null

  if (!activeColorTexture || !geometry) {
    return null
  }

  const activeBumpMap = puffPrint?.enabled
    ? activeBumpTexture
    : fabricBumpMap
  const activeBumpScale = puffPrint?.enabled
    ? (Number(puffPrint.height) || 0.55) *
      (Number(puffPrint.intensity) || 0.7) *
      0.045
    : fabricBumpScale

  const roughness = puffPrint?.enabled
    ? Number(puffPrint.roughness) || 0.45
    : 0.72

  return (
    <mesh geometry={geometry} renderOrder={2}>
      <meshStandardMaterial
        map={activeColorTexture}
        bumpMap={activeBumpMap || null}
        bumpScale={activeBumpScale}
        roughness={roughness}
        metalness={0.02}
        transparent
        alphaTest={0.02}
        depthWrite
        depthFunc={THREE.LessEqualDepth}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

export default function ShirtModel({
  garmentStyle = 'regular',
  productType = 'tshirt',
  color = '#ffffff',
  sidePreviews = {},
  designPreview = null,
  activeSide = 'front',
  materialEffects = {},
  onSceneReady,
}) {
  const groupRef = useRef(null)
  const customModels = useConfiguratorStore((s) => s.customModels)
  const setActiveModelLabel = useConfiguratorStore((s) => s.setActiveModelLabel)
  const setSurfaceMapping = useConfiguratorStore((s) => s.setSurfaceMapping)

  const effectiveStyle =
    productType === 'hoodie' || garmentStyle === 'hoodie'
      ? 'hoodie'
      : garmentStyle

  const [preparedModel, setPreparedModel] = useState({
    bodyGeometries: [],
    totalVertices: 0,
    printMeshes: {},
  })

  useEffect(() => {
    let isMounted = true

    const applyLoadedModel = (loaded, label) => {
      if (!isMounted) return
      setPreparedModel(loaded)
      setActiveModelLabel(label)
      if (loaded.surfaceMapping) {
        setSurfaceMapping(loaded.surfaceMapping)
      }
    }

    const resolveAndLoad = async () => {
      const customEntry = customModels?.[effectiveStyle]
      if (customEntry?.url) {
        try {
          const loaded = await loadPrepared3DModel(
            customEntry.url,
            customEntry.format
          )
          applyLoadedModel(loaded, customEntry.fileName || customEntry.url)
          return
        } catch (err) {
          console.error('Gagal memuat custom model 3D:', err)
        }
      }

      const modelSpec =
        GARMENT_MODELS.find((item) => item.id === effectiveStyle) ||
        GARMENT_MODELS[0]
      const candidates = modelSpec.candidatePaths || [modelSpec.modelPath]

      for (const candidateUrl of candidates) {
        const exists = await probeModelPath(candidateUrl)
        if (!exists) continue

        try {
          const loaded = await loadPrepared3DModel(
            candidateUrl,
            '',
            modelSpec.pathOrientations?.[candidateUrl] || ''
          )
          applyLoadedModel(loaded, candidateUrl.split('/').pop())
          return
        } catch (err) {
          console.warn(
            `Gagal memuat kandidat model ${candidateUrl}, mencoba fallback:`,
            err
          )
        }
      }

      if (modelSpec.fallbackPath) {
        try {
          const loaded = await loadPrepared3DModel(
            modelSpec.fallbackPath,
            '',
            modelSpec.pathOrientations?.[modelSpec.fallbackPath] || ''
          )
          applyLoadedModel(loaded, modelSpec.fallbackPath.split('/').pop())
        } catch (err) {
          console.error('Gagal memuat fallback model 3D:', err)
        }
      }
    }

    resolveAndLoad()

    return () => {
      isMounted = false
    }
  }, [effectiveStyle, customModels, setActiveModelLabel, setSurfaceMapping])

  useEffect(() => {
    if (onSceneReady && groupRef.current) {
      onSceneReady(groupRef.current)
    }
  }, [onSceneReady, preparedModel])

  const fabricConfig = useMemo(() => {
    return (
      FABRIC_TEXTURES.find((f) => f.id === materialEffects?.fabricType) ||
      FABRIC_TEXTURES[1]
    )
  }, [materialEffects?.fabricType])

  const fabricBumpMap = useMemo(() => {
    return getFabricBumpTexture(fabricConfig.id, fabricConfig.weaveScale)
  }, [fabricConfig])

  // Keep black garments visually black, but lift the render-only albedo to charcoal
  // so the weave, folds, and silhouette remain visible in a standard-lit 3D preview.
  // The selected product/variant color is never modified or persisted.
  const previewFabricColor = useMemo(() => {
    const materialColor = new THREE.Color(color || '#ffffff')
    const blackFloor = new THREE.Color('#383838').r
    const isNearBlack =
      Math.max(materialColor.r, materialColor.g, materialColor.b) < new THREE.Color('#303030').r

    if (!isNearBlack) return color
    const lift = Math.max(0, blackFloor - Math.min(materialColor.r, materialColor.g, materialColor.b))
    materialColor.r += lift
    materialColor.g += lift
    materialColor.b += lift
    return materialColor
  }, [color])

  const isDarkGarment = useMemo(() => {
    const materialColor = new THREE.Color(color || '#ffffff')
    return Math.max(materialColor.r, materialColor.g, materialColor.b) < new THREE.Color('#404040').r
  }, [color])

  const previewRoughness = isDarkGarment
    ? Math.min(fabricConfig.roughness, 0.68)
    : fabricConfig.roughness

  const acidWashMap = useMemo(() => {
    if (!materialEffects?.acidWash?.enabled) return null
    return getAcidWashTexture(
      color,
      materialEffects.acidWash.intensity,
      materialEffects.acidWash.scale
    )
  }, [color, materialEffects])

  const frontSrc =
    sidePreviews?.front || (activeSide === 'front' ? designPreview : null)
  const backSrc =
    sidePreviews?.back || (activeSide === 'back' ? designPreview : null)
  const leftSleeveSrc =
    sidePreviews?.left_sleeve ||
    (activeSide === 'left_sleeve' ? designPreview : null)
  const rightSleeveSrc =
    sidePreviews?.right_sleeve ||
    (activeSide === 'right_sleeve' ? designPreview : null)

  const { printMeshes } = preparedModel

  return (
    <group ref={groupRef}>
      {preparedModel.bodyGeometries.map((geom, index) => (
        <mesh
          key={`body-${index}`}
          name={index === 0 ? 'Garment_Body' : `Garment_Part_${index}`}
          geometry={geom}
          castShadow
          receiveShadow
        >
          {isDarkGarment ? (
            <meshPhysicalMaterial
              color={acidWashMap ? '#ffffff' : previewFabricColor}
              map={acidWashMap || null}
              bumpMap={fabricBumpMap}
              bumpScale={fabricConfig.bumpScale}
              roughness={previewRoughness}
              emissive={acidWashMap ? '#000000' : '#202020'}
              emissiveIntensity={acidWashMap ? 0 : 0.65}
              metalness={0.02}
              sheen={acidWashMap ? 0 : 0.32}
              sheenColor="#777777"
              sheenRoughness={0.9}
              side={THREE.DoubleSide}
            />
          ) : (
            <meshStandardMaterial
              color={acidWashMap ? '#ffffff' : previewFabricColor}
              map={acidWashMap || null}
              bumpMap={fabricBumpMap}
              bumpScale={fabricConfig.bumpScale}
              roughness={previewRoughness}
              emissive="#000000"
              emissiveIntensity={0}
              metalness={0.02}
              side={THREE.DoubleSide}
            />
          )}
        </mesh>
      ))}

      {frontSrc && printMeshes?.Print_Front && (
        <PrintSurfaceTexture
          geometry={printMeshes.Print_Front}
          src={frontSrc}
          puffPrint={materialEffects?.puffPrint}
          fabricBumpMap={fabricBumpMap}
          fabricBumpScale={fabricConfig.bumpScale}
        />
      )}

      {backSrc && printMeshes?.Print_Back && (
        <PrintSurfaceTexture
          geometry={printMeshes.Print_Back}
          src={backSrc}
          puffPrint={materialEffects?.puffPrint}
          fabricBumpMap={fabricBumpMap}
          fabricBumpScale={fabricConfig.bumpScale}
        />
      )}

      {leftSleeveSrc && printMeshes?.Print_LeftSleeve && (
        <PrintSurfaceTexture
          geometry={printMeshes.Print_LeftSleeve}
          src={leftSleeveSrc}
          puffPrint={materialEffects?.puffPrint}
          fabricBumpMap={fabricBumpMap}
          fabricBumpScale={fabricConfig.bumpScale}
        />
      )}

      {rightSleeveSrc && printMeshes?.Print_RightSleeve && (
        <PrintSurfaceTexture
          geometry={printMeshes.Print_RightSleeve}
          src={rightSleeveSrc}
          puffPrint={materialEffects?.puffPrint}
          fabricBumpMap={fabricBumpMap}
          fabricBumpScale={fabricConfig.bumpScale}
        />
      )}
    </group>
  )
}
