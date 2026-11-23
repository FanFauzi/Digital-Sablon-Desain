import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Canvas,
  FabricImage,
  IText,
} from 'fabric'

import { EDITOR_CONFIG } from '../utils/editorConfig'
import { getPlacementFromPreset } from '../utils/placementUtils'
import { createAnalysisCacheKey } from '../utils/analysisCacheKey'
import {
  fitPrintAreaToPhysicalRatio,
  renderHydratedSnapshotPreview,
  sendAllPrintBoundariesToBack,
  syncPrintBoundaryGuides,
} from '../utils/canvasGuides'
import { exportCanvasDesignToPng } from '../utils/printExportService'
import {
  PRINT_PLACEMENT_PRESETS,
  useConfiguratorStore,
} from '../../configurator/store/configuratorStore'
import api from '../../../services/api'
import {
  buildAssetContentPath,
  cacheAssetObjectUrl,
  dataUrlToBlob,
  extractAssetId,
  fetchDesignAssetObjectUrl,
  isCachedAssetObjectUrl,
  uploadDesignAsset,
} from '../../../services/assetService'

const SERIALIZED_OBJECT_PROPS = [
  'editorId',
  'editorName',
  'uploadedAssetId',
  'assetUrl',
]

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Gagal membaca data gambar lokal.'))
    reader.readAsDataURL(blob)
  })
}

async function imageElementToBlob(element) {
  const width = element.naturalWidth || element.width
  const height = element.naturalHeight || element.height

  if (!width || !height) {
    throw new Error('Gambar pada proyek tidak dapat dibaca.')
  }

  const temporaryCanvas = document.createElement('canvas')
  temporaryCanvas.width = width
  temporaryCanvas.height = height

  const context = temporaryCanvas.getContext('2d')
  if (!context) {
    throw new Error('Browser tidak dapat menyiapkan gambar proyek.')
  }

  context.drawImage(element, 0, 0, width, height)

  const blob = await new Promise((resolve) => {
    temporaryCanvas.toBlob(resolve, 'image/png')
  })

  if (!blob) {
    throw new Error('Gagal menyiapkan file gambar proyek.')
  }

  return blob
}

const MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024

export default function useDesignEditor(canvasElement) {
  const canvasRef = useRef(null)
  const printAreaRef = useRef({ ...EDITOR_CONFIG.printArea })
  const printAreaSpecRef = useRef(null)
  const activeSideRef = useRef('front')
  const surfaceMapping = useConfiguratorStore((s) => s.surfaceMapping)
  const sideSnapshotsRef = useRef({
    front: null,
    back: null,
    left_sleeve: null,
    right_sleeve: null,
  })
  const isSwitchingSideRef = useRef(false)
  const imageAssetsRef = useRef(new Map())
  const historyRef = useRef({ past: [], future: [], isRestoring: false })
  const previewDebounceTimerRef = useRef(null)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  const releaseUnsharedObjectUrls = useCallback(() => {
    for (const meta of imageAssetsRef.current.values()) {
      if (
        meta?.objectUrl?.startsWith('blob:') &&
        !isCachedAssetObjectUrl(meta.objectUrl)
      ) {
        URL.revokeObjectURL(meta.objectUrl)
      }
    }
    imageAssetsRef.current.clear()
  }, [])

  const [selectedObject, setSelectedObject] = useState(null)
  const [layers, setLayers] = useState([])

  const [analysis, setAnalysis] = useState(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const analysisCacheRef = useRef(new Map())
  const lastAnalyzedObjectIdRef = useRef(null)

  const refreshLayers = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const objects = canvas.getObjects()
      .filter((object) => !object.isPrintBoundary)

    setLayers(
      objects.map((object, index) => ({
        id: object.editorId,
        name: object.editorName || `Objek ${index + 1}`,
        type: object.type,
      })).reverse()
    )
  }, [])

  const syncSelectedObject = useCallback((object) => {
    if (!object || object.isPrintBoundary) {
      setSelectedObject(null)
      return
    }

    const type = String(object.type || '').toLowerCase()
    const isText = type === 'i-text' || type === 'text' || type === 'textbox'

    setSelectedObject({
      id: object.editorId,
      name: object.editorName,
      left: Math.round(object.left || 0),
      top: Math.round(object.top || 0),
      width: Math.round(object.getScaledWidth()),
      height: Math.round(object.getScaledHeight()),
      angle: Math.round(object.angle || 0),
      opacity: Math.round((object.opacity ?? 1) * 100),
      type: object.type,
      ...(isText
        ? {
            text: typeof object.text === 'string' ? object.text : '',
            fill: typeof object.fill === 'string' ? object.fill : '#171717',
            fontFamily: object.fontFamily || 'Arial',
            fontSize: Math.round(object.fontSize || 65),
            fontWeight: object.fontWeight || 'bold',
          }
        : {}),
    })
  }, [])

  const [designPreview, setDesignPreview] = useState(null)
  const [designPreviewVersion, setDesignPreviewVersion] = useState(0)
  const [sidePreviews, setSidePreviews] = useState({
    front: null,
    back: null,
    left_sleeve: null,
    right_sleeve: null,
  })

  const refreshDesignPreview = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const { left, top, width, height } = printAreaRef.current
    const previousBackground = canvas.backgroundColor
    const printBoundaries = canvas.getObjects().filter((object) => object.isPrintBoundary)
    const hasDesignObjects = canvas.getObjects().some((object) => !object.isPrintBoundary)
    const currentSide = activeSideRef.current || 'front'

    try {
      if (!hasDesignObjects) {
        setDesignPreview(null)
        setSidePreviews((prev) => ({
          ...prev,
          [currentSide]: null,
        }))
        setDesignPreviewVersion((version) => version + 1)
        return
      }

      // Preview transparan hanya berisi desain di area cetak tanpa garis panduan siluet.
      canvas.backgroundColor = ''
      printBoundaries.forEach((boundary) => {
        boundary.visible = false
      })

      const preview = canvas.toDataURL({
        format: 'png',
        left,
        top,
        width,
        height,
        multiplier: 1,
        enableRetinaScaling: false,
      })
      setDesignPreview(preview)
      setSidePreviews((prev) => ({
        ...prev,
        [currentSide]: preview,
      }))
      setDesignPreviewVersion((version) => version + 1)
    } finally {
      printBoundaries.forEach((boundary) => {
        boundary.visible = true
      })
      canvas.backgroundColor = previousBackground
      canvas.requestRenderAll()
    }
  }, [])

  const recordHistorySnapshot = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || historyRef.current.isRestoring || isSwitchingSideRef.current) return

    const designObjects = canvas
      .getObjects()
      .filter((object) => !object.isPrintBoundary)
      .map((object) => object.toObject(SERIALIZED_OBJECT_PROPS))

    const serialized = JSON.stringify(designObjects)
    const past = historyRef.current.past
    if (past.length > 0 && past[past.length - 1] === serialized) return

    past.push(serialized)
    if (past.length > 25) past.shift()
    historyRef.current.future = []
    setCanUndo(past.length > 1)
    setCanRedo(false)
  }, [])

  const schedulePreviewAndHistory = useCallback(() => {
    if (previewDebounceTimerRef.current) {
      window.clearTimeout(previewDebounceTimerRef.current)
    }
    previewDebounceTimerRef.current = window.setTimeout(() => {
      previewDebounceTimerRef.current = null
      refreshDesignPreview()
      recordHistorySnapshot()
    }, 90)
  }, [recordHistorySnapshot, refreshDesignPreview])

  useEffect(() => {
    if (!canvasElement.current) return

    const canvas = new Canvas(canvasElement.current, {
      width: EDITOR_CONFIG.width,
      height: EDITOR_CONFIG.height,
      backgroundColor: '#ffffff',
      preserveObjectStacking: true,
      selection: true,
    })

    canvasRef.current = canvas

    syncPrintBoundaryGuides(
      canvas,
      printAreaRef.current,
      activeSideRef.current
    )
    recordHistorySnapshot()

    const handleSelection = (event) => {
      const object = event.selected?.[0] || event.target
      syncSelectedObject(object)
      refreshLayers()
    }

    const handleSelectionCleared = () => {
      setSelectedObject(null)
    }

    const handleObjectChanged = (event) => {
      const object = event.target

      if (object && canvas.getActiveObject() === object) {
        syncSelectedObject(object)
      }

      refreshLayers()
    }

    const handleObjectModified = (event) => {
      handleObjectChanged(event)
      refreshDesignPreview()
      recordHistorySnapshot()
    }

    const handleObjectAddedOrRemoved = (event) => {
      if (event?.target?.isPrintBoundary) return
      refreshLayers()
      refreshDesignPreview()
      recordHistorySnapshot()
    }

    const handleTextChanged = (event) => {
      const object = event?.target || canvas.getActiveObject()
      if (object && typeof object.text === 'string') {
        object.editorName = object.text.trim().slice(0, 28) || 'Teks'
      }
      if (object && canvas.getActiveObject() === object) {
        syncSelectedObject(object)
      }
      refreshLayers()
      schedulePreviewAndHistory()
    }

    canvas.on('selection:created', handleSelection)
    canvas.on('selection:updated', handleSelection)
    canvas.on('selection:cleared', handleSelectionCleared)

    canvas.on('object:moving', handleObjectChanged)
    canvas.on('object:scaling', handleObjectChanged)
    canvas.on('object:rotating', handleObjectChanged)
    canvas.on('object:modified', handleObjectModified)
    canvas.on('object:added', handleObjectAddedOrRemoved)
    canvas.on('object:removed', handleObjectAddedOrRemoved)
    canvas.on('text:changed', handleTextChanged)
    canvas.on('text:editing:exited', handleObjectModified)

    return () => {
      if (previewDebounceTimerRef.current) {
        window.clearTimeout(previewDebounceTimerRef.current)
      }
      canvas.dispose()
      canvasRef.current = null
    }
  }, [canvasElement, recordHistorySnapshot, refreshLayers, refreshDesignPreview, schedulePreviewAndHistory, syncSelectedObject])

  const uploadImage = useCallback(async (file) => {
    const canvas = canvasRef.current

    if (!canvas || !file) return

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Format gambar harus PNG, JPG, atau WEBP.')
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      throw new Error('Ukuran gambar maksimal 15 MB.')
    }

    const url = URL.createObjectURL(file)

    try {
      const image = await FabricImage.fromURL(url)

      const maxWidth = 600
      const maxHeight = 700

      const scale = Math.min(
        maxWidth / image.width,
        maxHeight / image.height,
        1
      )

      image.set({
        left: EDITOR_CONFIG.width / 2,
        top: EDITOR_CONFIG.height / 2,
        originX: 'center',
        originY: 'center',
        scaleX: scale,
        scaleY: scale,
        cornerColor: '#171717',
        borderColor: '#171717',
        transparentCorners: false,
        cornerStyle: 'circle',
        padding: 5,
      })

      const editorId = crypto.randomUUID()
      image.editorId = editorId
      image.editorName = file.name
      image.uploadedAssetId = null
      image.assetUrl = null

      imageAssetsRef.current.set(editorId, {
        file,
        objectUrl: url,
        uploadedAssetId: null,
        assetUrl: null,
        originalName: file.name,
      })

      canvas.add(image)
      canvas.setActiveObject(image)
      canvas.requestRenderAll()

      syncSelectedObject(image)
      refreshLayers()
    } catch (error) {
      URL.revokeObjectURL(url)
      throw error
    }
  }, [refreshLayers, syncSelectedObject])

  const addText = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const text = new IText('Tulis desainmu', {
      left: 500,
      top: 600,
      originX: 'center',
      originY: 'center',
      fontSize: 65,
      fontFamily: 'Arial',
      fill: '#171717',
      fontWeight: 'bold',
    })

    text.editorId = crypto.randomUUID()
    text.editorName = 'Teks baru'

    canvas.add(text)
    canvas.setActiveObject(text)
    canvas.requestRenderAll()

    syncSelectedObject(text)
    refreshLayers()
  }, [refreshLayers, syncSelectedObject])

  const duplicateSelected = useCallback(async () => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()
    if (!canvas || !active || active.isPrintBoundary) return

    const cloned = await active.clone(SERIALIZED_OBJECT_PROPS)
    const newId = crypto.randomUUID()
    cloned.set({
      left: (active.left || 500) + 32,
      top: (active.top || 600) + 32,
    })
    cloned.editorId = newId
    cloned.editorName = `${active.editorName || 'Objek'} (Copy)`

    if (active.editorId && imageAssetsRef.current.has(active.editorId)) {
      const sourceMeta = imageAssetsRef.current.get(active.editorId)
      imageAssetsRef.current.set(newId, { ...sourceMeta })
    }

    canvas.add(cloned)
    canvas.setActiveObject(cloned)
    canvas.requestRenderAll()

    syncSelectedObject(cloned)
    refreshLayers()
    refreshDesignPreview()
  }, [refreshDesignPreview, refreshLayers, syncSelectedObject])

  const deleteSelected = useCallback(() => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()

    if (!canvas || !active || active.isPrintBoundary) return

    canvas.remove(active)
    canvas.discardActiveObject()
    canvas.requestRenderAll()

    setSelectedObject(null)
    refreshLayers()
  }, [refreshLayers])

  const rotateSelected = useCallback((angle) => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()

    if (!canvas || !active || active.isPrintBoundary) return

    active.rotate((active.angle || 0) + angle)
    active.setCoords()

    canvas.requestRenderAll()
    syncSelectedObject(active)
    refreshDesignPreview()
    recordHistorySnapshot()
  }, [recordHistorySnapshot, refreshDesignPreview, syncSelectedObject])

  const moveLayer = useCallback((id, direction) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const object = canvas.getObjects()
      .find((item) => item.editorId === id)

    if (!object) return

    if (direction === 'up') {
      canvas.bringObjectForward(object)
    } else {
      canvas.sendObjectBackwards(object)
    }

    // Seluruh panduan area cetak harus selalu berada di belakang objek desain.
    sendAllPrintBoundariesToBack(canvas)

    canvas.setActiveObject(object)
    canvas.requestRenderAll()

    syncSelectedObject(object)
    refreshLayers()
    refreshDesignPreview()
    recordHistorySnapshot()
  }, [recordHistorySnapshot, refreshDesignPreview, refreshLayers, syncSelectedObject])

  const selectLayer = useCallback((id) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const object = canvas.getObjects()
      .find((item) => item.editorId === id)

    if (!object) return

    canvas.setActiveObject(object)
    canvas.requestRenderAll()
    syncSelectedObject(object)
  }, [syncSelectedObject])

  const updateProperty = useCallback((property, value) => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()

    if (!canvas || !active || active.isPrintBoundary) return

    if (['text', 'fill', 'fontFamily', 'fontWeight'].includes(property)) {
      const stringValue = String(value ?? '')
      active.set(property, stringValue)

      if (property === 'text') {
        active.editorName = stringValue.trim().slice(0, 28) || 'Teks'
        refreshLayers()
      }

      active.setCoords()
      canvas.requestRenderAll()
      syncSelectedObject(active)
      schedulePreviewAndHistory()
      return
    }

    const number = Number(value)
    if (!Number.isFinite(number)) return

    if (property === 'width' || property === 'height') {
      const currentSize = property === 'width'
        ? active.getScaledWidth()
        : active.getScaledHeight()

      if (currentSize <= 0 || number <= 0) return

      const ratio = number / currentSize

      active.set({
        scaleX: active.scaleX * ratio,
        scaleY: active.scaleY * ratio,
      })
    } else if (property === 'fontSize') {
      const clampedSize = Math.min(300, Math.max(10, number))
      active.set('fontSize', clampedSize)
    } else if (property === 'opacity') {
      const clampedOpacity = Math.min(1, Math.max(0.05, number / 100))
      active.set('opacity', clampedOpacity)
    } else {
      active.set(property, number)
    }

    active.setCoords()
    canvas.requestRenderAll()
    syncSelectedObject(active)
    schedulePreviewAndHistory()
  }, [refreshLayers, schedulePreviewAndHistory, syncSelectedObject])

  const setPrintArea = useCallback((printAreaData) => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (printAreaData) {
      printAreaSpecRef.current = printAreaData
    }
    const spec = printAreaData || printAreaSpecRef.current || {}
    const currentSide = activeSideRef.current || 'front'

    const fittedArea = fitPrintAreaToPhysicalRatio(
      spec.physical_width_cm,
      spec.physical_height_cm,
      currentSide
    )

    printAreaRef.current = fittedArea
    syncPrintBoundaryGuides(canvas, fittedArea, currentSide)

    canvas.requestRenderAll()
    refreshDesignPreview()
  }, [refreshDesignPreview])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const spec = printAreaSpecRef.current || {}
    const currentSide = activeSideRef.current || 'front'
    const fittedArea = fitPrintAreaToPhysicalRatio(
      spec.physical_width_cm,
      spec.physical_height_cm,
      currentSide
    )
    printAreaRef.current = fittedArea
    syncPrintBoundaryGuides(canvas, fittedArea, currentSide)
    canvas.requestRenderAll()
    refreshDesignPreview()
  }, [surfaceMapping, refreshDesignPreview])

  const serializeCurrentCanvas = useCallback(async () => {
    const canvas = canvasRef.current

    if (!canvas) {
      throw new Error('Kanvas desain belum siap untuk disimpan.')
    }

    const snapshot = canvas.toObject(SERIALIZED_OBJECT_PROPS)
    const designObjects = canvas.getObjects()
      .filter((object) => !object.isPrintBoundary)

    snapshot.objects = await Promise.all(
      designObjects.map(async (object) => {
        const serialized = object.toObject(SERIALIZED_OBJECT_PROPS)

        if (String(object.type || '').toLowerCase() === 'image') {
          const editorId = object.editorId || serialized.editorId || crypto.randomUUID()
          object.editorId = editorId
          serialized.editorId = editorId

          const existingMeta = imageAssetsRef.current.get(editorId) || null
          const assetId =
            extractAssetId(object) ||
            extractAssetId(serialized) ||
            existingMeta?.uploadedAssetId ||
            null

          if (assetId) {
            const contentPath = buildAssetContentPath(assetId)
            object.uploadedAssetId = assetId
            object.assetUrl = contentPath
            serialized.uploadedAssetId = assetId
            serialized.assetUrl = contentPath
          }

          if (existingMeta?.objectUrl) {
            serialized.src = existingMeta.objectUrl
          } else if (
            typeof serialized.src === 'string' &&
            (serialized.src.startsWith('blob:') ||
              serialized.src.startsWith('data:image/') ||
              extractAssetId(serialized.src))
          ) {
            // Gunakan src yang sudah ada tanpa merender ulang ke Base64 PNG.
          } else if (typeof object.getElement === 'function') {
            const blob = await imageElementToBlob(object.getElement())
            const objectUrl = URL.createObjectURL(blob)

            imageAssetsRef.current.set(editorId, {
              file: blob,
              objectUrl,
              uploadedAssetId: assetId,
              assetUrl: assetId ? buildAssetContentPath(assetId) : null,
              originalName: object.editorName || 'design-image.png',
            })

            serialized.src = objectUrl
          }

          serialized.crossOrigin = undefined
        }

        return serialized
      })
    )
    snapshot.background = '#ffffff'

    return snapshot
  }, [])

  const hydrateSnapshotForCanvas = useCallback(async (snapshot) => {
    if (!snapshot || !Array.isArray(snapshot.objects)) {
      return snapshot
    }

    const hydratedObjects = await Promise.all(
      snapshot.objects.map(async (object) => {
        if (!object || String(object.type || '').toLowerCase() !== 'image') {
          return object
        }

        const editorId = object.editorId || crypto.randomUUID()
        const existingMeta = imageAssetsRef.current.get(editorId) || null
        const assetId = extractAssetId(object) || existingMeta?.uploadedAssetId || null

        const existingAssetMatches =
          !assetId || Number(existingMeta?.uploadedAssetId) === Number(assetId)

        if (existingMeta?.objectUrl && existingAssetMatches) {
          return {
            ...object,
            editorId,
            uploadedAssetId: assetId || existingMeta.uploadedAssetId || null,
            assetUrl: assetId ? buildAssetContentPath(assetId) : existingMeta.assetUrl || null,
            src: existingMeta.objectUrl,
            crossOrigin: undefined,
          }
        }

        if (assetId) {
          const objectUrl = await fetchDesignAssetObjectUrl(assetId)
          const contentPath = buildAssetContentPath(assetId)

          imageAssetsRef.current.set(editorId, {
            file: null,
            objectUrl,
            uploadedAssetId: assetId,
            assetUrl: contentPath,
            originalName: object.editorName || 'design-image.png',
          })

          return {
            ...object,
            editorId,
            uploadedAssetId: assetId,
            assetUrl: contentPath,
            src: objectUrl,
            crossOrigin: undefined,
          }
        }

        return {
          ...object,
          editorId,
          crossOrigin: undefined,
        }
      })
    )

    return {
      ...snapshot,
      objects: hydratedObjects,
    }
  }, [])

  const applyCanvasSnapshot = useCallback(async (snapshot) => {
    const canvas = canvasRef.current

    if (!canvas) {
      throw new Error('Kanvas desain belum siap.')
    }

    canvas.discardActiveObject()
    canvas.clear()

    if (snapshot) {
      if (!Array.isArray(snapshot.objects)) {
        throw new Error('Data desain pada sisi ini tidak valid.')
      }

      const hydratedSnapshot = await hydrateSnapshotForCanvas(snapshot)
      await canvas.loadFromJSON(hydratedSnapshot)
    }

    canvas.backgroundColor = '#ffffff'

    syncPrintBoundaryGuides(canvas, printAreaRef.current, activeSideRef.current)
    canvas.requestRenderAll()

    setSelectedObject(null)
    refreshLayers()
    refreshDesignPreview()
  }, [hydrateSnapshotForCanvas, refreshDesignPreview, refreshLayers])

  const prepareSnapshotForCloud = useCallback(async (snapshot, isCurrentActiveSide = false) => {
    if (!snapshot || !Array.isArray(snapshot.objects)) {
      return {
        memorySnapshot: snapshot,
        cloudSnapshot: snapshot,
      }
    }

    const canvas = canvasRef.current
    const memoryObjects = []
    const cloudObjects = []

    for (const object of snapshot.objects) {
      if (!object || String(object.type || '').toLowerCase() !== 'image') {
        memoryObjects.push(object)
        cloudObjects.push(object)
        continue
      }

      const editorId = object.editorId || crypto.randomUUID()
      const existingMeta = imageAssetsRef.current.get(editorId) || null
      let assetId = extractAssetId(object) || existingMeta?.uploadedAssetId || null

      if (!assetId) {
        let blobToUpload = existingMeta?.file instanceof Blob ? existingMeta.file : null

        if (!blobToUpload && typeof object.src === 'string') {
          if (object.src.startsWith('data:image/')) {
            blobToUpload = dataUrlToBlob(object.src)
          } else if (object.src.startsWith('blob:')) {
            const blobResponse = await fetch(object.src)
            blobToUpload = await blobResponse.blob()
          }
        }

        if (!blobToUpload && isCurrentActiveSide && canvas) {
          const liveObject = canvas.getObjects().find((item) => item.editorId === editorId)
          if (liveObject && typeof liveObject.getElement === 'function') {
            blobToUpload = await imageElementToBlob(liveObject.getElement())
          }
        }

        if (!blobToUpload) {
          throw new Error('File gambar desain tidak ditemukan untuk diunggah ke server.')
        }

        const fileName =
          object.editorName ||
          existingMeta?.originalName ||
          'design-image.png'

        const uploadedAsset = await uploadDesignAsset(blobToUpload, fileName)
        assetId = Number(uploadedAsset.id)

        const contentPath = uploadedAsset.url || buildAssetContentPath(assetId)
        const objectUrl = existingMeta?.objectUrl || URL.createObjectURL(blobToUpload)

        cacheAssetObjectUrl(assetId, objectUrl, blobToUpload)
        imageAssetsRef.current.set(editorId, {
          file: blobToUpload,
          objectUrl,
          uploadedAssetId: assetId,
          assetUrl: contentPath,
          originalName: fileName,
        })

        if (isCurrentActiveSide && canvas) {
          const liveObject = canvas.getObjects().find((item) => item.editorId === editorId)
          if (liveObject) {
            liveObject.uploadedAssetId = assetId
            liveObject.assetUrl = contentPath
          }
        }
      }

      const contentPath = buildAssetContentPath(assetId)
      const latestMeta = imageAssetsRef.current.get(editorId) || existingMeta

      memoryObjects.push({
        ...object,
        editorId,
        uploadedAssetId: assetId,
        assetUrl: contentPath,
        src: latestMeta?.objectUrl || object.src || contentPath,
        crossOrigin: undefined,
      })

      cloudObjects.push({
        ...object,
        editorId,
        uploadedAssetId: assetId,
        assetUrl: contentPath,
        src: contentPath,
        crossOrigin: undefined,
      })
    }

    return {
      memorySnapshot: {
        ...snapshot,
        objects: memoryObjects,
      },
      cloudSnapshot: {
        ...snapshot,
        objects: cloudObjects,
      },
    }
  }, [])

  const prepareSnapshotForLocal = useCallback(async (snapshot, isCurrentActiveSide = false) => {
    if (!snapshot || !Array.isArray(snapshot.objects)) {
      return {
        memorySnapshot: snapshot,
        localSnapshot: snapshot,
      }
    }

    const canvas = canvasRef.current
    const memoryObjects = []
    const localObjects = []

    for (const object of snapshot.objects) {
      if (!object || String(object.type || '').toLowerCase() !== 'image') {
        memoryObjects.push(object)
        localObjects.push(object)
        continue
      }

      const editorId = object.editorId || crypto.randomUUID()
      const existingMeta = imageAssetsRef.current.get(editorId) || null
      let persistentSrc =
        typeof object.src === 'string' && object.src.startsWith('data:image/')
          ? object.src
          : null

      if (!persistentSrc) {
        let blobSource = existingMeta?.file instanceof Blob ? existingMeta.file : null

        if (!blobSource && typeof object.src === 'string' && object.src.startsWith('blob:')) {
          const response = await fetch(object.src)
          blobSource = await response.blob()
        }

        if (!blobSource && isCurrentActiveSide && canvas) {
          const liveObject = canvas.getObjects().find((item) => item.editorId === editorId)
          if (liveObject && typeof liveObject.getElement === 'function') {
            blobSource = await imageElementToBlob(liveObject.getElement())
          }
        }

        if (blobSource) {
          persistentSrc = await blobToDataUrl(blobSource)
        }
      }

      memoryObjects.push({
        ...object,
        editorId,
        src: existingMeta?.objectUrl || object.src || persistentSrc,
        crossOrigin: undefined,
      })

      localObjects.push({
        ...object,
        editorId,
        src: persistentSrc || object.src,
        crossOrigin: undefined,
      })
    }

    return {
      memorySnapshot: {
        ...snapshot,
        objects: memoryObjects,
      },
      localSnapshot: {
        ...snapshot,
        objects: localObjects,
      },
    }
  }, [])

  // Format proyek versi 2 menyimpan canvas depan, belakang, lengan kiri, dan lengan kanan secara terpisah.
  // Saat login (cloud), gambar diunggah sebagai file aset; untuk mode tamu (local), gambar disimpan ke IndexedDB browser.
  const serializeCanvas = useCallback(async ({ storageMode = 'cloud' } = {}) => {
    const activeSide = activeSideRef.current
    const activeSnapshot = await serializeCurrentCanvas()
    const rawSides = {
      ...sideSnapshotsRef.current,
      [activeSide]: activeSnapshot,
    }

    if (storageMode === 'local') {
      const frontPrepared = await prepareSnapshotForLocal(rawSides.front, activeSide === 'front')
      const backPrepared = await prepareSnapshotForLocal(rawSides.back, activeSide === 'back')
      const leftSleevePrepared = await prepareSnapshotForLocal(
        rawSides.left_sleeve,
        activeSide === 'left_sleeve'
      )
      const rightSleevePrepared = await prepareSnapshotForLocal(
        rawSides.right_sleeve,
        activeSide === 'right_sleeve'
      )

      sideSnapshotsRef.current = {
        front: frontPrepared.memorySnapshot,
        back: backPrepared.memorySnapshot,
        left_sleeve: leftSleevePrepared.memorySnapshot,
        right_sleeve: rightSleevePrepared.memorySnapshot,
      }

      return {
        schemaVersion: 2,
        activeSide,
        sides: {
          front: frontPrepared.localSnapshot,
          back: backPrepared.localSnapshot,
          left_sleeve: leftSleevePrepared.localSnapshot,
          right_sleeve: rightSleevePrepared.localSnapshot,
        },
      }
    }

    const frontPrepared = await prepareSnapshotForCloud(
      rawSides.front,
      activeSide === 'front'
    )
    const backPrepared = await prepareSnapshotForCloud(
      rawSides.back,
      activeSide === 'back'
    )
    const leftSleevePrepared = await prepareSnapshotForCloud(
      rawSides.left_sleeve,
      activeSide === 'left_sleeve'
    )
    const rightSleevePrepared = await prepareSnapshotForCloud(
      rawSides.right_sleeve,
      activeSide === 'right_sleeve'
    )

    sideSnapshotsRef.current = {
      front: frontPrepared.memorySnapshot,
      back: backPrepared.memorySnapshot,
      left_sleeve: leftSleevePrepared.memorySnapshot,
      right_sleeve: rightSleevePrepared.memorySnapshot,
    }

    return {
      schemaVersion: 2,
      activeSide,
      sides: {
        front: frontPrepared.cloudSnapshot,
        back: backPrepared.cloudSnapshot,
        left_sleeve: leftSleevePrepared.cloudSnapshot,
        right_sleeve: rightSleevePrepared.cloudSnapshot,
      },
    }
  }, [prepareSnapshotForCloud, prepareSnapshotForLocal, serializeCurrentCanvas])

  // Tetap mendukung proyek lama yang hanya menyimpan satu snapshot canvas.
  const restoreCanvas = useCallback(async (snapshot, preferredSide = 'front') => {
    const isMultiSideSnapshot = snapshot?.schemaVersion === 2

    if (
      !snapshot ||
      (isMultiSideSnapshot
        ? !snapshot.sides || typeof snapshot.sides !== 'object'
        : !Array.isArray(snapshot.objects))
    ) {
      throw new Error('Data proyek tidak valid atau kanvas belum siap.')
    }

    const validSides = ['front', 'back', 'left_sleeve', 'right_sleeve']
    const requestedSide = validSides.includes(preferredSide) ? preferredSide : 'front'

    // Cache lokal per editorId tidak boleh membawa gambar dari proyek yang
    // sebelumnya dibuka, terutama ketika dua proyek memiliki editorId yang sama.
    releaseUnsharedObjectUrls()
    analysisCacheRef.current.clear()
    lastAnalyzedObjectIdRef.current = null
    setAnalysis(null)
    setAnalysisError('')
    setDesignPreview(null)
    setSidePreviews({
      front: null,
      back: null,
      left_sleeve: null,
      right_sleeve: null,
    })

    if (isMultiSideSnapshot) {
      sideSnapshotsRef.current = {
        front: snapshot.sides.front || null,
        back: snapshot.sides.back || null,
        left_sleeve: snapshot.sides.left_sleeve || null,
        right_sleeve: snapshot.sides.right_sleeve || null,
      }
      activeSideRef.current = requestedSide

      // Render preview 3D untuk seluruh sisi non-aktif yang memiliki objek desain
      // agar model 3D langsung menampilkan sablon lengkap di keempat sisi.
      const nonActiveSides = validSides.filter((s) => s !== requestedSide)
      const hydratedEntries = await Promise.all(
        nonActiveSides.map(async (side) => {
          const rawSideSnapshot = sideSnapshotsRef.current[side]
          if (!rawSideSnapshot?.objects?.length) return [side, null]
          const hydrated = await hydrateSnapshotForCanvas(rawSideSnapshot)
          const previewUrl = await renderHydratedSnapshotPreview(hydrated, side)
          return [side, previewUrl]
        })
      )
      setSidePreviews((prev) => ({
        ...prev,
        ...Object.fromEntries(hydratedEntries),
      }))
    } else {
      sideSnapshotsRef.current = {
        front: null,
        back: null,
        left_sleeve: null,
        right_sleeve: null,
      }
      sideSnapshotsRef.current[requestedSide] = snapshot
      activeSideRef.current = requestedSide
    }

    await applyCanvasSnapshot(sideSnapshotsRef.current[activeSideRef.current])
  }, [applyCanvasSnapshot, hydrateSnapshotForCanvas, releaseUnsharedObjectUrls])

  const switchDesignSide = useCallback(async (nextSide, printAreaData) => {
    const validSides = ['front', 'back', 'left_sleeve', 'right_sleeve']
    if (!validSides.includes(nextSide)) {
      throw new Error('Sisi desain tidak dikenal.')
    }

    if (isSwitchingSideRef.current) return false

    if (nextSide === activeSideRef.current) {
      if (printAreaData) setPrintArea(printAreaData)
      return true
    }

    const previousSide = activeSideRef.current
    let previousSnapshot = null
    isSwitchingSideRef.current = true

    try {
      previousSnapshot = await serializeCurrentCanvas()
      sideSnapshotsRef.current = {
        ...sideSnapshotsRef.current,
        [previousSide]: previousSnapshot,
      }

      activeSideRef.current = nextSide
      await applyCanvasSnapshot(sideSnapshotsRef.current[nextSide])

      if (printAreaData) setPrintArea(printAreaData)
      historyRef.current = { past: [], future: [], isRestoring: false }
      recordHistorySnapshot()
      return true
    } catch (error) {
      // Jika pemuatan sisi tujuan gagal, kembalikan canvas ke sisi sebelumnya.
      if (previousSnapshot) {
        activeSideRef.current = previousSide
        sideSnapshotsRef.current = {
          ...sideSnapshotsRef.current,
          [previousSide]: previousSnapshot,
        }
        await applyCanvasSnapshot(previousSnapshot)
      }

      throw error
    } finally {
      isSwitchingSideRef.current = false
    }
  }, [applyCanvasSnapshot, recordHistorySnapshot, serializeCurrentCanvas, setPrintArea])

  const resetSideDesigns = useCallback(async (frontPrintArea) => {
    releaseUnsharedObjectUrls()
    sideSnapshotsRef.current = {
      front: null,
      back: null,
      left_sleeve: null,
      right_sleeve: null,
    }
    activeSideRef.current = 'front'
    setSidePreviews({
      front: null,
      back: null,
      left_sleeve: null,
      right_sleeve: null,
    })
    setDesignPreview(null)
    setAnalysis(null)
    setAnalysisError('')
    historyRef.current = { past: [], future: [], isRestoring: false }
    setCanUndo(false)
    setCanRedo(false)
    await applyCanvasSnapshot(null)

    if (frontPrintArea) setPrintArea(frontPrintArea)
    recordHistorySnapshot()
  }, [applyCanvasSnapshot, recordHistorySnapshot, releaseUnsharedObjectUrls, setPrintArea])

  const undo = useCallback(async () => {
    const past = historyRef.current.past
    if (past.length <= 1 || historyRef.current.isRestoring) return

    historyRef.current.isRestoring = true
    try {
      const current = past.pop()
      historyRef.current.future.push(current)
      const previousObjects = JSON.parse(past[past.length - 1] || '[]')
      await applyCanvasSnapshot({ objects: previousObjects })
      setCanUndo(past.length > 1)
      setCanRedo(historyRef.current.future.length > 0)
    } finally {
      historyRef.current.isRestoring = false
    }
  }, [applyCanvasSnapshot])

  const redo = useCallback(async () => {
    const future = historyRef.current.future
    if (future.length === 0 || historyRef.current.isRestoring) return

    historyRef.current.isRestoring = true
    try {
      const nextSerialized = future.pop()
      historyRef.current.past.push(nextSerialized)
      const nextObjects = JSON.parse(nextSerialized || '[]')
      await applyCanvasSnapshot({ objects: nextObjects })
      setCanUndo(historyRef.current.past.length > 1)
      setCanRedo(future.length > 0)
    } finally {
      historyRef.current.isRestoring = false
    }
  }, [applyCanvasSnapshot])

  const applyRecommendedPlacement = useCallback((customPlacement = null, preferredEditorId = null) => {
    const canvas = canvasRef.current
    if (!canvas) {
      throw new Error('Kanvas desain belum siap.')
    }

    let placement = customPlacement || analysis?.recommendations?.placement
    if (customPlacement?.placementZone && !customPlacement.width_percent) {
      placement = getPlacementFromPreset(
        customPlacement.placementZone,
        PRINT_PLACEMENT_PRESETS
      )
    }

    if (!placement) {
      throw new Error('Belum ada rekomendasi penempatan yang tersedia.')
    }

    const active = canvas.getActiveObject()
    const allDesignObjects = canvas
      .getObjects()
      .filter((item) => !item.isPrintBoundary)
    const allImages = allDesignObjects.filter(
      (item) => String(item.type || '').toLowerCase() === 'image'
    )

    const lookupId = preferredEditorId || lastAnalyzedObjectIdRef.current
    const targetObject =
      (lookupId && allDesignObjects.find((item) => item.editorId === lookupId)) ||
      (active && !active.isPrintBoundary ? active : null) ||
      allImages[0] ||
      allDesignObjects[0] ||
      null

    if (!targetObject || !targetObject.width || !targetObject.height) {
      throw new Error('Tambahkan atau pilih objek desain pada kanvas terlebih dahulu.')
    }

    const printArea = printAreaRef.current
    const widthPercent = Math.min(98, Math.max(8, Number(placement.width_percent) || 50))
    const posXPercent = Math.min(97, Math.max(3, Number(placement.position_x_percent) || 50))
    const posYPercent = Math.min(97, Math.max(3, Number(placement.position_y_percent) || 40))

    const desiredWidth = (widthPercent / 100) * printArea.width
    const maxAllowedHeight = printArea.height * 0.98
    const scaleByWidth = desiredWidth / targetObject.width
    const scaleByHeight = maxAllowedHeight / targetObject.height
    const nextScale = Math.min(scaleByWidth, scaleByHeight)

    const scaledWidth = targetObject.width * nextScale
    const scaledHeight = targetObject.height * nextScale

    const rawCenterX = printArea.left + (posXPercent / 100) * printArea.width
    const rawCenterY = printArea.top + (posYPercent / 100) * printArea.height

    const minCenterX = printArea.left + scaledWidth / 2
    const maxCenterX = printArea.left + printArea.width - scaledWidth / 2
    const minCenterY = printArea.top + scaledHeight / 2
    const maxCenterY = printArea.top + printArea.height - scaledHeight / 2

    const clampedCenterX =
      minCenterX <= maxCenterX
        ? Math.min(maxCenterX, Math.max(minCenterX, rawCenterX))
        : printArea.left + printArea.width / 2

    const clampedCenterY =
      minCenterY <= maxCenterY
        ? Math.min(maxCenterY, Math.max(minCenterY, rawCenterY))
        : printArea.top + printArea.height / 2

    targetObject.set({
      originX: 'center',
      originY: 'center',
      left: clampedCenterX,
      top: clampedCenterY,
      scaleX: nextScale,
      scaleY: nextScale,
      angle: 0,
    })

    targetObject.setCoords()
    canvas.setActiveObject(targetObject)
    canvas.requestRenderAll()

    syncSelectedObject(targetObject)
    refreshLayers()
    refreshDesignPreview()
    recordHistorySnapshot()

    return {
      area: placement.area,
      position_code: placement.position_code,
      position_x_percent: posXPercent,
      position_y_percent: posYPercent,
      width_percent: widthPercent,
      left: Math.round(clampedCenterX),
      top: Math.round(clampedCenterY),
      width: Math.round(scaledWidth),
      height: Math.round(scaledHeight),
    }
  }, [analysis, recordHistorySnapshot, refreshDesignPreview, refreshLayers, syncSelectedObject])

  const analyzeSelectedImage = useCallback(async (options = {}) => {
    const canvas = canvasRef.current
    if (!canvas) {
      throw new Error('Kanvas desain belum siap.')
    }

    const active = canvas.getActiveObject()
    const targetImage =
      active && String(active.type || '').toLowerCase() === 'image'
        ? active
        : canvas
            .getObjects()
            .find((item) => !item.isPrintBoundary && String(item.type || '').toLowerCase() === 'image')

    if (!targetImage || typeof targetImage.getElement !== 'function') {
      throw new Error('Unggah atau pilih objek gambar terlebih dahulu untuk dianalisis.')
    }

    if (active !== targetImage) {
      canvas.setActiveObject(targetImage)
      canvas.requestRenderAll()
      syncSelectedObject(targetImage)
    }

    const {
      forceRefresh = false,
      autoApply = true,
      shirtType = 'tshirt',
      currentSide = activeSideRef.current,
      currentColor = '#ffffff',
      projectId = null,
    } = options

    const objectEditorId = targetImage.editorId || null
    lastAnalyzedObjectIdRef.current = objectEditorId
    const cacheKey = createAnalysisCacheKey({
      editorId: objectEditorId,
      currentSide,
      shirtType,
      currentColor,
    })

    if (!forceRefresh && cacheKey && analysisCacheRef.current.has(cacheKey)) {
      const cachedResult = analysisCacheRef.current.get(cacheKey)
      setAnalysisError('')
      setAnalysis(cachedResult)
      if (autoApply && cachedResult?.recommendations?.placement) {
        applyRecommendedPlacement(cachedResult.recommendations.placement, objectEditorId)
      }
      return cachedResult
    }

    setIsAnalyzing(true)
    setAnalysisError('')
    setAnalysis(null)

    try {
      const source = targetImage.getElement()
      const rawWidth = source.naturalWidth || source.width
      const rawHeight = source.naturalHeight || source.height

      if (!rawWidth || !rawHeight) {
        throw new Error('Gambar tidak dapat dibaca oleh browser.')
      }

      // Batasi dimensi gambar analisis maksimal 1024px agar tidak memicu HTTP 413 atau timeout.
      const maxAnalysisDimension = 1024
      const scale = Math.min(
        maxAnalysisDimension / rawWidth,
        maxAnalysisDimension / rawHeight,
        1
      )
      const targetWidth = Math.max(1, Math.round(rawWidth * scale))
      const targetHeight = Math.max(1, Math.round(rawHeight * scale))

      const imageCanvas = document.createElement('canvas')
      imageCanvas.width = targetWidth
      imageCanvas.height = targetHeight

      const context = imageCanvas.getContext('2d')
      if (!context) {
        throw new Error('Browser tidak dapat menyiapkan gambar untuk analisis.')
      }

      context.drawImage(source, 0, 0, targetWidth, targetHeight)

      const blob = await new Promise((resolve) => imageCanvas.toBlob(resolve, 'image/png'))

      if (!blob) {
        throw new Error('Gagal menyiapkan gambar untuk analisis.')
      }

      const formData = new FormData()
      formData.append('image', blob, 'design-analysis.png')
      formData.append('shirt_type', String(shirtType || 'tshirt'))
      formData.append('current_side', String(currentSide || activeSideRef.current || 'front'))
      formData.append('current_color', String(currentColor || '#ffffff'))

      const numericProjectId = Number(projectId)
      if (Number.isInteger(numericProjectId) && numericProjectId > 0) {
        formData.append('project_id', String(numericProjectId))
      }

      const assetId = extractAssetId(targetImage) || imageAssetsRef.current.get(objectEditorId)?.uploadedAssetId
      if (Number.isInteger(Number(assetId)) && Number(assetId) > 0) {
        formData.append('uploaded_asset_id', String(Number(assetId)))
      }

      const response = await api.post('/designs/analyze', formData)
      const result = response.data.data

      if (cacheKey && result) {
        analysisCacheRef.current.set(cacheKey, result)
      }

      setAnalysis(result)

      if (autoApply && result?.recommendations?.placement) {
        applyRecommendedPlacement(result.recommendations.placement, objectEditorId)
      }

      return result
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Analisis AI gagal.'
      setAnalysisError(message)
      throw new Error(message, { cause: error })
    } finally {
      setIsAnalyzing(false)
    }
  }, [applyRecommendedPlacement, syncSelectedObject, setAnalysis, setAnalysisError, setIsAnalyzing])

  const exportDesign = useCallback(async (options = {}) => {
    return exportCanvasDesignToPng(canvasRef.current, printAreaRef.current, options)
  }, [])

  const resizeCanvas = useCallback((displayWidth) => {
    const canvas = canvasRef.current

    if (!canvas || !displayWidth) return

    const scale = displayWidth / EDITOR_CONFIG.width

    const displayHeight = EDITOR_CONFIG.height * scale

    // Pertahankan ukuran internal Fabric pada koordinat desain 1000 × 1200.
    // CSS scaling pada elemen kanvas akan menyesuaikan tampilan ke viewport.
    canvas.setDimensions({
      width: displayWidth,
      height: displayHeight,
    }, { cssOnly: true })

    // Hindari double scaling: jangan terapkan zoom Fabric di atas CSS scaling.
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0])

    canvas.calcOffset()
    canvas.requestRenderAll()
  }, [])

return {
  canvasRef,
  selectedObject,
  layers,
  analysis,
  designPreview,
  designPreviewVersion,
  sidePreviews,
  setPrintArea,
  serializeCanvas,
  restoreCanvas,
  switchDesignSide,
  resetSideDesigns,
  isAnalyzing,
  analysisError,
  analyzeSelectedImage,
  applyRecommendedPlacement,
  uploadImage,
  addText,
  deleteSelected,
  duplicateSelected,
  rotateSelected,
  moveLayer,
  selectLayer,
  updateProperty,
  exportDesign,
  resizeCanvas,
  undo,
  redo,
  canUndo,
  canRedo,
}
}