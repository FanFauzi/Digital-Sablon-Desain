import { Link } from 'react-router-dom'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import GarmentModelPreview from './GarmentModelPreview'

export default function ProductCard({ product }) {
  const combinedLabel = `${product?.type || ''} ${product?.name || ''}`.toLowerCase()
  const isHoodie = combinedLabel.includes('hoodie')
  const modelPath = isHoodie ? '/models/hoodie.glb' : '/models/Tshirt.glb'

  const materialTag = isHoodie ? 'AREA CETAK 32×42 CM · 300 DPI' : 'AREA CETAK 28×36 CM · 300 DPI'
  const cutTag = isHoodie ? 'HOODIE · 4 SISI CETAK' : 'T-SHIRT · 4 SISI CETAK'

  const availableColors = product?.variants
    ? [...new Map(product.variants.map((v) => [v.color_hex, v.color_hex])).values()].slice(0, 5)
    : ['#FFFFFF', '#141413', '#777B68', '#B58D7B']

  return (
    <article className="product-card">
      <Link
        to={`/editor/${product.id}`}
        className="product-card-media-link"
        aria-label={`Kustomisasi ${product.name}`}
      >
        <div className="product-image">
          <GarmentModelPreview modelPath={modelPath} />

          <div className="product-badges-top">
            <span className="product-spec-pill">{materialTag}</span>
            <span className="product-badge-3d">
              <Sparkles size={11} /> 3D READY
            </span>
          </div>

          <div className="product-badges-bottom">
            <span className="product-cut-label">{cutTag}</span>
          </div>
        </div>
      </Link>

      <div className="product-info">
        <div className="product-header-block">
          <div className="product-meta-row">
            <span className="product-type">{product?.type || 'Apparel'}</span>
            <span className="product-id-tag">REF. 00{product.id}</span>
          </div>
          <h3 className="product-title">
            <Link to={`/editor/${product.id}`}>{product.name}</Link>
          </h3>
          <p className="product-desc-snippet">
            {product?.description ||
              'Kain katun premium dengan daya serap tinta sablon maksimal dan konstruksi jahitan ganda.'}
          </p>
        </div>

        <div className="product-color-dots" aria-label="Warna tersedia">
          {availableColors.map((colorHex, idx) => (
            <span
              key={idx}
              className="color-dot"
              style={{ backgroundColor: colorHex }}
              title={colorHex}
            />
          ))}
          {product?.variants && product.variants.length > 5 && (
            <span className="color-dots-more">+{product.variants.length - 5}</span>
          )}
        </div>

        <div className="product-footer-action">
          <Link
            to={`/editor/${product.id}`}
            className="product-customize-btn"
            aria-label={`Buka studio 3D untuk ${product.name}`}
          >
            <span>Desain &amp; Cetak Sendiri (Gratis)</span>
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </article>
  )
}
