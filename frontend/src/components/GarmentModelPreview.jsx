import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const GarmentModelCanvas = lazy(() => import('./GarmentModelCanvas'))

function PreviewPlaceholder({ isHoodie, label, loading, interactive, onActivate }) {
  return (
    <div className="garment-preview-placeholder" role="status" aria-live="polite">
      <svg
        className="garment-placeholder-silhouette"
        viewBox="0 0 220 220"
        fill="none"
        aria-hidden="true"
      >
        {isHoodie ? (
          <>
            <path
              d="M78 34C78 22 92 14 110 14C128 14 142 22 142 34L152 52L192 76L176 118L154 106V196H66V106L44 118L28 76L68 52L78 34Z"
              fill="#dcdcd6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M84 142H136L144 176H76L84 142Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          </>
        ) : (
          <>
            <path
              d="M80 34C87 44 98 48 110 48C122 48 133 44 140 34L192 66L174 108L152 96V196H68V96L46 108L28 66L80 34Z"
              fill="#dcdcd6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <rect
              x="86"
              y="74"
              width="48"
              height="62"
              rx="2"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          </>
        )}
      </svg>

      {interactive && !loading ? (
        <button
          type="button"
          className="garment-activate-3d-btn"
          onClick={onActivate}
        >
          Putar Preview 3D 360°
        </button>
      ) : (
        <span className="garment-placeholder-label">
          {loading ? `Memuat ${label}...` : label}
        </span>
      )}
    </div>
  )
}

export default function GarmentModelPreview({
  modelPath,
  fallbackPath,
  mode = 'viewport',
  label,
}) {
  const containerRef = useRef(null)
  const [shouldLoad, setShouldLoad] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  const isHoodie = String(modelPath || '').toLowerCase().includes('hoodie')
  const displayLabel = label || (isHoodie ? 'Model Hoodie 3D' : 'Model T-Shirt 3D')
  const isInteractionMode = mode === 'interaction'

  const activatePreview = () => {
    setShouldLoad(true)
    setIsVisible(true)
  }

  useEffect(() => {
    const node = containerRef.current
    if (!node) return undefined

    if (typeof IntersectionObserver === 'undefined') {
      if (!isInteractionMode) {
        const timer = window.setTimeout(() => {
          setIsVisible(true)
          setShouldLoad(true)
        }, 0)
        return () => window.clearTimeout(timer)
      }
      return undefined
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const intersecting = Boolean(entry?.isIntersecting)
        setIsVisible(intersecting)
        if (intersecting && !isInteractionMode) {
          setShouldLoad(true)
        }
      },
      { rootMargin: '0px', threshold: 0.05 }
    )

    observer.observe(node)

    return () => {
      observer.disconnect()
    }
  }, [isInteractionMode])

  const placeholder = (
    <PreviewPlaceholder
      isHoodie={isHoodie}
      label={displayLabel}
      loading={shouldLoad}
      interactive={isInteractionMode}
      onActivate={activatePreview}
    />
  )

  return (
    <div
      ref={containerRef}
      className="garment-model-preview"
      onPointerEnter={(event) => {
        if (isInteractionMode && !shouldLoad && event.pointerType === 'mouse') {
          activatePreview()
        }
      }}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#e9e9e5',
      }}
    >
      {shouldLoad ? (
        <Suspense fallback={placeholder}>
          <GarmentModelCanvas
            modelPath={modelPath}
            fallbackPath={fallbackPath}
            isVisible={isVisible}
          />
        </Suspense>
      ) : (
        placeholder
      )}
    </div>
  )
}
