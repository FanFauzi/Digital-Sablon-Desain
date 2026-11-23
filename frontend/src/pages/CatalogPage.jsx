import { useCallback, useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { getShirts } from '../services/shirtService'
import ProductCard from '../components/ProductCard'
import { Search, RefreshCw, AlertCircle, ArrowUpRight } from 'lucide-react'
import { FALLBACK_SHIRTS, PRINT_REFERENCE_GUIDES } from '../data/studioReferences'

// Hide the legacy oversized T-Shirt even if an older database record is still active.
const isOversizedTShirt = (product) => {
  const identity = [product?.name, product?.type]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

  return (
    identity.includes('oversize') &&
    (identity.includes('tshirt') || identity.includes('shirt'))
  )
}

const filterCatalogProducts = (items) =>
  (Array.isArray(items) ? items : []).filter(
    (product) => !isOversizedTShirt(product)
  )

export default function CatalogPage() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const fetchCatalogProducts = useCallback((isMountedCheck = () => true) => {
    getShirts()
      .then((data) => {
        if (!isMountedCheck()) return
        const filtered = Array.isArray(data) && data.length > 0
          ? filterCatalogProducts(data)
          : FALLBACK_SHIRTS
        setProducts(filtered)
      })
      .catch((err) => {
        if (!isMountedCheck()) return
        console.warn('API error, loading built-in studio silhouettes:', err)
        setProducts(FALLBACK_SHIRTS)
        setError('Menampilkan siluet bawaan studio secara lokal (seluruh fitur desain & ekspor tetap aktif).')
      })
      .finally(() => {
        if (isMountedCheck()) setLoading(false)
      })
  }, [])

  useEffect(() => {
    let isMounted = true
    fetchCatalogProducts(() => isMounted)
    return () => {
      isMounted = false
    }
  }, [fetchCatalogProducts])

  const reloadProducts = () => {
    setLoading(true)
    setError('')
    fetchCatalogProducts()
  }

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const lowerName = String(product.name || '').toLowerCase()
      const lowerType = String(product.type || '').toLowerCase()
      const matchesSearch =
        lowerName.includes(searchQuery.toLowerCase()) ||
        lowerType.includes(searchQuery.toLowerCase())

      if (!matchesSearch) return false

      if (selectedCategory === 'all') return true
      if (selectedCategory === 'hoodie') {
        return lowerName.includes('hoodie') || lowerType.includes('hoodie')
      }
      if (selectedCategory === 'regular') {
        return (
          (lowerType.includes('tshirt') || lowerType.includes('shirt')) &&
          !lowerName.includes('oversize')
        )
      }
      return true
    })
  }, [products, selectedCategory, searchQuery])

  return (
    <main className="catalog-page">
      {/* Editorial Header */}
      <section className="catalog-header-editorial">
        <div className="catalog-title-col">
          <span className="eyebrow">OPEN WORKSPACE // SILUET &amp; REFERENSI SABLON</span>
          <h1 className="catalog-title">Siluet Pakaian &amp; Referensi Cetak</h1>
          <p className="catalog-description">
            Terbuka untuk semua pengguna tanpa perlu login. Pilih siluet pakaian 3D atau gunakan
            referensi tata letak sablon di bawah ini untuk membuat file 300 DPI siap cetak sendiri.
          </p>
        </div>

        <div className="catalog-meta-stats">
          <div className="stat-card">
            <span className="stat-num">{products.length}</span>
            <span className="stat-label">Siluet 3D Bebas Pakai</span>
          </div>
          <div className="stat-card">
            <span className="stat-num">300</span>
            <span className="stat-label">DPI Siap Cetak Mandiri</span>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="catalog-toolbar" aria-label="Filter katalog">
        <div className="filter-pill-group">
          <button
            type="button"
            className={`filter-pill ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            Semua Siluet ({products.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${selectedCategory === 'hoodie' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('hoodie')}
          >
            Classic Hoodie (380 GSM)
          </button>
          <button
            type="button"
            className={`filter-pill ${selectedCategory === 'regular' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('regular')}
          >
            T-Shirt
          </button>
        </div>

        <div className="catalog-search-wrap">
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="catalog-search-input"
            placeholder="Cari siluet pakaian..."
            aria-label="Cari siluet pakaian"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </section>

      {/* Notice Message if server is offline */}
      {error && (
        <div className="catalog-notice-banner" role="status">
          <AlertCircle size={15} />
          <span>{error}</span>
          <button type="button" onClick={reloadProducts} className="notice-reload-btn">
            <RefreshCw size={12} /> Coba Muat Ulang
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="catalog-skeleton-grid" aria-label="Memuat katalog...">
          {[1, 2].map((n) => (
            <div key={n} className="skeleton-card">
              <div className="skeleton-image" />
              <div className="skeleton-line title" />
              <div className="skeleton-line text" />
              <div className="skeleton-line button" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredProducts.length === 0 && (
        <div className="catalog-empty-state">
          <span className="empty-symbol">∅</span>
          <h3>Tidak ada produk yang cocok</h3>
          <p>Coba gunakan kata kunci pencarian lain atau kembalikan filter ke semua siluet.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all')
              setSearchQuery('')
            }}
            className="btn-empty-reset"
          >
            Reset Filter
          </button>
        </div>
      )}

      {/* Product Grid */}
      {!loading && filteredProducts.length > 0 && (
        <div className="product-grid">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Self-Print Layout Reference Library */}
      <section className="catalog-reference-section" aria-label="Referensi tata letak sablon">
        <div className="catalog-reference-header">
          <div>
            <span className="eyebrow">REFERENSI TATA LETAK &amp; UKURAN CETAK</span>
            <h2>Panduan Cepat Sebelum Cetak Sendiri</h2>
          </div>
          <p>
            Klik referensi mana saja untuk langsung membuka studio 3D pada sisi cetak dan warna rekomendasi.
          </p>
        </div>

        <div className="reference-grid">
          {PRINT_REFERENCE_GUIDES.map((ref) => (
            <article key={ref.id} className="reference-card">
              <div className="reference-card-top">
                <span className="reference-tag">{ref.tag}</span>
                <span
                  className="reference-color-chip"
                  style={{ backgroundColor: ref.suggestedColor }}
                  title={`Rekomendasi warna dasar ${ref.suggestedColor}`}
                />
              </div>
              <h3 className="reference-title">{ref.title}</h3>
              <p className="reference-tip">{ref.tip}</p>
              <div className="reference-specs">
                <span>Ukuran: <strong>{ref.dimensions}</strong></span>
                <span>Teknik: <strong>{ref.printMethod}</strong></span>
              </div>
              <Link
                to={`/configurator/${ref.garmentId}?side=${ref.side}&color=${encodeURIComponent(ref.suggestedColor)}`}
                className="reference-try-btn"
              >
                <span>Buka Referensi di Studio</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}
