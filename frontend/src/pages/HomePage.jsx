import { Link } from 'react-router-dom'
import { ArrowUpRight, Sparkles, Box, Sliders, Compass, Printer } from 'lucide-react'
import GarmentModelPreview from '../components/GarmentModelPreview'
import { PRINT_REFERENCE_GUIDES } from '../data/studioReferences'

export default function HomePage() {
  return (
    <main className="homepage">
      {/* 1. Announcement Ticker Strip */}
      <section className="announcement-strip" aria-label="Pengumuman Studio">
        <div className="ticker-track">
          <span>OPEN STUDIO FOR EVERYONE // BEBAS PAKAI TANPA LOGIN</span>
          <span className="ticker-sep">✦</span>
          <span>CARI REFERENSI &amp; BUAT DESAIN SABLON SENDIRI</span>
          <span className="ticker-sep">✦</span>
          <span>EKSPOR PNG TRANSPARAN 300 DPI SIAP CETAK MANDIRI</span>
          <span className="ticker-sep">✦</span>
          <span>SIMULASI KAOS &amp; HOODIE 3D REAL-TIME</span>
          <span className="ticker-sep">✦</span>
          <span>SIMPAN PROYEK LOKAL DI BROWSER ATAU CLOUD OPSIONAL</span>
          <span className="ticker-sep">✦</span>
          <span>OPEN STUDIO FOR EVERYONE // BEBAS PAKAI TANPA LOGIN</span>
          <span className="ticker-sep">✦</span>
          <span>CARI REFERENSI &amp; BUAT DESAIN SABLON SENDIRI</span>
        </div>
      </section>

      {/* 2. Editorial Hero */}
      <section className="editorial-hero">
        <div className="hero-grid">
          {/* Left Column: Typographic Narrative */}
          <div className="hero-content">
            <div className="hero-meta-badge">
              <span className="badge-dot" />
              <span>OPEN CREATIVE STUDIO · GRATIS &amp; TANPA WAJIB LOGIN</span>
            </div>

            <h1 className="hero-headline">
              DESAIN BEBAS.
              <br />
              <span className="headline-accent">CETAK SENDIRI.</span>
            </h1>

            <p className="hero-lead">
              Digital Sablon Studio terbuka untuk semua pengguna. Cari referensi tata letak sablon,
              uji warna kain dan proporsi grafis pada model 3D secara langsung, lalu unduh file PNG
              300 DPI transparan yang siap kamu cetak sendiri atau bawa ke vendor sablon pilihanmu.
            </p>

            <div className="hero-cta-group">
              <Link to="/configurator/1" className="btn-hero-primary">
                <Box size={16} />
                <span>Langsung Buka Studio 3D</span>
                <ArrowUpRight size={17} />
              </Link>
              <Link to="/catalog" className="btn-hero-secondary">
                <Compass size={16} />
                <span>Cari Referensi &amp; Siluet</span>
              </Link>
            </div>

            <div className="hero-metrics-strip">
              <div className="metric-item">
                <span className="metric-value">TERBUKA</span>
                <span className="metric-label">Bebas Tanpa Login</span>
              </div>
              <div className="metric-divider" />
              <div className="metric-item">
                <span className="metric-value">300 DPI</span>
                <span className="metric-label">Siap Cetak Mandiri</span>
              </div>
              <div className="metric-divider" />
              <div className="metric-item">
                <span className="metric-value">4 SISI 3D</span>
                <span className="metric-label">Depan · Belakang · Lengan</span>
              </div>
            </div>
          </div>

          {/* Right Column: Asymmetric Editorial Visual Showcase */}
          <div className="hero-visual-card">
            <div className="hero-visual-inner">
              <div className="hero-card-header">
                <span className="spec-tag">OPEN WORKSPACE · LIVE 3D</span>
                <span className="spec-tag highlight">
                  <Printer size={11} /> SELF-PRINT 300 DPI
                </span>
              </div>

              <div className="hero-garment-stage">
                <div style={{ position: 'absolute', inset: 0 }}>
                  <GarmentModelPreview
                    modelPath="/models/Tshirt.glb"
                    mode="interaction"
                    label="Preview Kaos 3D"
                  />
                </div>

                {/* Editorial Callout Badges */}
                <div className="garment-callout callout-shoulder">
                  <span className="callout-dot" />
                  <span className="callout-text">Uji Proporsi &amp; Warna 360°</span>
                </div>

                <div className="garment-callout callout-chest">
                  <span className="callout-dot" />
                  <span className="callout-text">28 × 36 CM · PNG 300 DPI</span>
                </div>
              </div>

              <div className="hero-card-footer">
                <div>
                  <strong>Kanvas T-Shirt Interaktif</strong>
                  <p>Unggah artwork atau tulis teks — langsung siap unduh tanpa daftar</p>
                </div>
                <Link
                  to="/editor/1"
                  className="hero-card-btn"
                  title="Buka Studio 3D Sekarang"
                  aria-label="Buka Studio 3D Sekarang"
                >
                  <ArrowUpRight size={18} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Open Studio Manifesto */}
      <section className="brand-statement-section">
        <div className="brand-statement-container">
          <span className="eyebrow-center">OPEN TOOL PHILOSOPHY</span>
          <h2 className="brand-statement-quote">
            “Kami membangun studio desain sablon yang terbuka untuk siapa saja—kreator, komunitas,
            pelajar, hingga brand independen. Cari referensi posisi cetak, eksperimen dengan warna
            dan efek kain di ruang 3D, lalu bawa pulang file siap cetakmu sendiri tanpa terikat.”
          </h2>
          <div className="brand-statement-author">
            <span>DIGITAL SABLON STUDIO</span>
            <span className="author-dot">/</span>
            <span>OPEN ACCESS CREATIVE TOOL</span>
          </div>
        </div>
      </section>

      {/* 4. Curated Silhouettes to Start Designing */}
      <section className="featured-collection-section">
        <div className="section-header-editorial">
          <div>
            <span className="eyebrow">SILUET PAKAIAN 3D</span>
            <h2 className="section-title">Pilih Media untuk Mulai Mendesain</h2>
          </div>
          <p className="section-subtitle">
            Setiap siluet dilengkapi ukuran area cetak fisik dalam sentimeter agar hasil desainmu
            akurat saat dicetak dengan DTF, DTG, maupun sablon manual.
          </p>
        </div>

        <div className="editorial-collection-grid">
          <article className="featured-garment-card">
            <div className="garment-card-top">
              <span className="garment-number">01</span>
              <span className="garment-material-badge">AREA CETAK 28×36 CM · 300 DPI</span>
            </div>
            <div className="garment-card-visual" style={{ position: 'relative', width: '100%' }}>
              <GarmentModelPreview modelPath="/models/Tshirt.glb" />
            </div>
            <div className="garment-card-body">
              <span className="garment-type-label">REGULAR T-SHIRT · 4 SISI</span>
              <h3 className="garment-name">Basic T-Shirt</h3>
              <p className="garment-desc">
                Media kaos reguler untuk mencoba referensi logo dada kiri, tipografi tengah,
                poster punggung, serta detail lengan kiri &amp; kanan.
              </p>
              <div className="garment-card-action">
                <Link to="/editor/1" className="btn-card-primary">
                  <span>Desain Basic T-Shirt</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>
          </article>

          <article className="featured-garment-card spotlight">
            <div className="garment-card-top">
              <span className="garment-number">02</span>
              <span className="garment-material-badge highlight">AREA PUNGGUNG 32×42 CM</span>
            </div>
            <div className="garment-card-visual" style={{ position: 'relative', width: '100%' }}>
              <GarmentModelPreview modelPath="/models/hoodie.glb" />
            </div>
            <div className="garment-card-body">
              <span className="garment-type-label">PULLOVER HOODIE · 4 SISI</span>
              <h3 className="garment-name">Classic Hoodie</h3>
              <p className="garment-desc">
                Media hoodie lengkap dengan tudung dan kantong kanguru untuk mengecek posisi sablon
                dada agar tidak terpotong saku serta area punggung lebar.
              </p>
              <div className="garment-card-action">
                <Link to="/editor/3" className="btn-card-primary">
                  <span>Desain Classic Hoodie</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* 5. Reference Layout Library */}
      <section className="reference-section">
        <div className="section-header-editorial">
          <div>
            <span className="eyebrow">PUSTAKA REFERENSI SABLON</span>
            <h2 className="section-title">Referensi Posisi &amp; Ukuran Cetak Mandiri</h2>
          </div>
          <p className="section-subtitle">
            Bingung menentukan ukuran atau letak sablon sebelum mencetak sendiri? Pilih salah satu
            referensi standar industri di bawah untuk langsung mencobanya di studio 3D.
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
                <span>Coba Referensi di Studio</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* 6. Open Studio Workflow Pillars */}
      <section className="studio-feature-section">
        <div className="studio-feature-header">
          <span className="eyebrow">CARA KERJA STUDIO TERBUKA</span>
          <h2 className="studio-feature-title">Dari Referensi Hingga File Siap Cetak</h2>
          <p className="studio-feature-desc">
            Seluruh perangkat kreatif terbuka langsung di browser—tanpa biaya langganan,
            tanpa watermark, dan tanpa wajib membuat akun.
          </p>
        </div>

        <div className="studio-feature-grid">
          <div className="feature-block">
            <div className="feature-icon-box">
              <Box size={22} />
            </div>
            <span className="feature-step">LANGKAH 01</span>
            <h3 className="feature-heading">Eksplorasi Referensi di 3D</h3>
            <p className="feature-text">
              Putar model 360°, uji warna kain, tekstur *combed/fleece*, efek *acid wash*, hingga
              *puff print* timbul untuk melihat gambaran nyata sebelum keluar biaya cetak.
            </p>
          </div>

          <div className="feature-block">
            <div className="feature-icon-box">
              <Sliders size={22} />
            </div>
            <span className="feature-step">LANGKAH 02</span>
            <h3 className="feature-heading">Susun Desain di Kanvas 2D</h3>
            <p className="feature-text">
              Unggah gambar PNG/JPG/WEBP, tambahkan tipografi, atur urutan layer, gunakan preset
              posisi standar, atau simpan draf proyek langsung di browsermu.
            </p>
          </div>

          <div className="feature-block">
            <div className="feature-icon-box">
              <Sparkles size={22} />
            </div>
            <span className="feature-step">LANGKAH 03</span>
            <h3 className="feature-heading">Unduh &amp; Cetak Sendiri</h3>
            <p className="feature-text">
              Ekspor file cetak PNG transparan 300 DPI dengan metadata ukuran fisik (pHYs) serta
              mockup 3D (PNG/JPG/GLB/WebM) sebagai panduan untuk vendor sablon atau printer pribadimu.
            </p>
          </div>
        </div>

        <div className="studio-cta-bar">
          <div className="studio-cta-text">
            <strong>Mulai berkarya sekarang—langsung terbuka di browser.</strong>
            <span>Tidak perlu login untuk mendesain, menyimpan lokal, dan mengunduh file 300 DPI.</span>
          </div>
          <Link to="/configurator/1" className="btn-studio-cta">
            <span>Buka Studio Desain</span>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>

      {/* 7. Self-Print Technical Guide */}
      <section className="craft-specs-section">
        <div className="craft-specs-grid">
          <div className="craft-content">
            <span className="eyebrow">PANDUAN CETAK MANDIRI (SELF-PRINT)</span>
            <h2 className="craft-title">Output Bersih Siap Bawa ke Mesin Cetak</h2>
            <p className="craft-desc">
              Semua file yang kamu unduh dari studio ini dirancang agar langsung memenuhi standar
              teknis percetakan DTF, DTG, maupun film sablon manual tanpa perlu diolah ulang.
            </p>

            <div className="craft-specs-list">
              <div className="craft-spec-item">
                <div className="spec-bullet">01</div>
                <div>
                  <strong>PNG Transparan 300 DPI + Metadata Fisik (pHYs)</strong>
                  <p>Dimensi piksel dihitung otomatis dari ukuran sentimeter area cetak sehingga ukuran saat dicetak presisi.</p>
                </div>
              </div>

              <div className="craft-spec-item">
                <div className="spec-bullet">02</div>
                <div>
                  <strong>Mockup 3D &amp; Video WebM sebagai Referensi Vendor</strong>
                  <p>Unduh gambar mockup 3D, objek GLB, atau simulasi video WebM agar tukang sablon tahu persis posisi desain yang kamu inginkan.</p>
                </div>
              </div>

              <div className="craft-spec-item">
                <div className="spec-bullet">03</div>
                <div>
                  <strong>Privasi Penuh &amp; Penyimpanan Fleksibel</strong>
                  <p>Draf proyek tersimpan lokal di browser tanpa akun; masuk ke akun bersifat opsional jika ingin sinkronisasi cloud atau Analisis AI Gemini.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="craft-sidebar-card">
            <div className="craft-card-top">
              <span className="spec-code">SELF-PRINT SPEC SHEET</span>
              <span className="spec-status">OPEN ACCESS</span>
            </div>

            <div className="craft-table">
              <div className="table-row">
                <span>Akses Studio</span>
                <strong>Gratis · Tanpa Wajib Login</strong>
              </div>
              <div className="table-row">
                <span>Output File Cetak</span>
                <strong>PNG Transparan 300 DPI (pHYs)</strong>
              </div>
              <div className="table-row">
                <span>Output Referensi 3D</span>
                <strong>PNG · JPG · GLB · Video WebM</strong>
              </div>
              <div className="table-row">
                <span>Kompatibel Teknik</span>
                <strong>DTF · DTG · Plastisol · Polyflex</strong>
              </div>
              <div className="table-row">
                <span>Simpan Proyek</span>
                <strong>Lokal Browser (Tamu) &amp; Cloud (Opsional)</strong>
              </div>
            </div>

            <div className="craft-card-footer">
              <Link to="/configurator/1" className="btn-craft-action">
                <span>Coba Studio Sekarang</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Editorial Footer */}
      <footer className="editorial-footer">
        <div className="footer-container">
          <div className="footer-top-row">
            <div className="footer-brand-column">
              <div className="footer-brand">
                <span className="footer-brand-mark">DSS</span>
                <strong>DIGITAL SABLON STUDIO</strong>
              </div>
              <p className="footer-brand-desc">
                Studio desain sablon terbuka untuk semua pengguna: cari referensi tata letak,
                simulasikan desain di model 3D, dan unduh file siap cetak sendiri.
              </p>
              <div className="footer-location-tag">
                <span>OPEN CREATIVE WORKSPACE // 2026</span>
              </div>
            </div>

            <div className="footer-links-column">
              <span className="footer-col-title">Mulai Cepat</span>
              <ul>
                <li><Link to="/configurator/1">Studio Desain 3D</Link></li>
                <li><Link to="/catalog">Siluet &amp; Referensi</Link></li>
                <li><Link to="/">Beranda</Link></li>
              </ul>
            </div>

            <div className="footer-links-column">
              <span className="footer-col-title">Media Pakaian</span>
              <ul>
                <li><Link to="/editor/1">Basic T-Shirt (28×36 cm)</Link></li>
                <li><Link to="/editor/3">Classic Hoodie (32×42 cm)</Link></li>
              </ul>
            </div>

            <div className="footer-links-column">
              <span className="footer-col-title">Akun Cloud (Opsional)</span>
              <ul>
                <li><Link to="/login">Masuk untuk Cloud Sync</Link></li>
                <li><Link to="/register">Buat Akun Cloud</Link></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom-row">
            <p className="footer-copyright">
              © {new Date().getFullYear()} DIGITAL SABLON STUDIO. Open studio for independent creators.
            </p>
            <div className="footer-sub-links">
              <span>Design Freely · Export 300 DPI · Print It Yourself</span>
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}
