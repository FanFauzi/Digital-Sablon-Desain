import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const GarmentModelCanvas = lazy(() => import('./GarmentModelCanvas'))

function PreviewPlaceholder({ isHoodie, label, loading }) {
  return (
    <div className="garment-preview-placeholder" role="status" aria-live="polite">
      <svg
        className="garment-placeholder-silhouette"
        viewBox="0 0 180 180"
        fill="none"
        aria-hidden="true"
      >
        {isHoodie ? (
          <path
            d="M66 28C66 20 77 14 90 14C103 14 114 20 114 28L122 42L152 60L140 94L124 85V154H56V85L40 94L28 60L58 42L66 28Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M68 30C73 37 81 40 90 40C99 40 107 37 112 30L152 54L138 86L122 78V154H58V78L42 86L28 54L68 30Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
      </svg>
      <span className="garment-placeholder-label">
        {loading ? `Memuat ${label}...` : label}
      </span>
    </div>
  )
}

export default function GarmentModelPreview({
  modelPath,
  fallbackPath,
  eager = false,
  label,
}) {
  const containerRef = useRef(null)
  const [shouldLoad, setShouldLoad] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  const isHoodie = String(modelPath || '').toLowerCase().includes('hoodie')
  const displayLabel = label || (isHoodie ? 'Model Hoodie 3D' : 'Model T-Shirt 3D')

  useEffect(() => {
    const node = containerRef.current
    if (!node) return undefined

    let idleHandle = null
    let timeoutHandle = null
    let cancelled = false

    const activate = () => {
      if (!cancelled) setShouldLoad(true)
    }

    if (eager) {
      // Defer 3D chunk & GLB download until after initial paint so FCP/LCP stay fast.
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        idleHandle = window.requestIdleCallback(activate, { timeout: 1200 })
      } else {
        timeoutHandle = window.setTimeout(activate, 300)
      }
    }

    if (typeof IntersectionObserver === 'undefined') {
      timeoutHandle = window.setTimeout(() => {
        if (!cancelled) {
          setIsVisible(true)
          setShouldLoad(true)
        }
      }, eager ? 300 : 0)
      return () => {
        cancelled = true
        if (idleHandle !== null && 'cancelIdleCallback' in window) {
          window.cancelIdleCallback(idleHandle)
        }
        if (timeoutHandle !== null) window.clearTimeout(timeoutHandle)
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const intersecting = Boolean(entry?.isIntersecting)
        setIsVisible(intersecting)
        if (intersecting && !eager) {
          setShouldLoad(true)
        }
      },
      { rootMargin: eager ? '0px' : '120px 0px' }
    )

    observer.observe(node)

    return () => {
      cancelled = true
      observer.disconnect()
      if (idleHandle !== null && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleHandle)
      }
      if (timeoutHandle !== null) window.clearTimeout(timeoutHandle)
    }
  }, [eager])

  const placeholder = (
    <PreviewPlaceholder isHoodie={isHoodie} label={displayLabel} loading={shouldLoad} />
  )

  return (
    <div
      ref={containerRef}
      className="garment-model-preview"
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
