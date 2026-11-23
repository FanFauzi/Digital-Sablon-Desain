import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/authContext'
import { ArrowUpRight, Lock, Mail, Sparkles, ShieldCheck } from 'lucide-react'

function getErrorMessage(error) {
  return (
    error.response?.data?.errors?.email?.[0] ||
    error.response?.data?.message ||
    'Login gagal. Periksa koneksi server dan data akun.'
  )
}

export default function LoginPage() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!loading && user) return <Navigate to="/catalog" replace />

  const handleSubmit = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setErrorMessage('')

    try {
      await login({ email, password })
      navigate(location.state?.from?.pathname || '/catalog', { replace: true })
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page-editorial">
      <div className="auth-split-container">
        {/* Left Side: Editorial Brand Panel */}
        <section className="auth-brand-panel">
          <div className="auth-brand-top">
            <span className="auth-edition-badge">OPEN STUDIO · OPSIONAL</span>
            <span className="auth-brand-code">CLOUD SYNC // AUTH-01</span>
          </div>

          <div className="auth-brand-center">
            <h2 className="auth-brand-quote">
              “Studio 3D dan ekspor cetak 300 DPI bebas dipakai tanpa login. Masuk hanya diperlukan jika ingin menyimpan proyek di cloud atau memakai Analisis AI Gemini.”
            </h2>
            <div className="auth-feature-list">
              <div className="auth-feature-row">
                <Sparkles size={14} />
                <span>Sinkronisasi draf proyek antar perangkat via cloud</span>
              </div>
              <div className="auth-feature-row">
                <ShieldCheck size={14} />
                <span>Akses Analisis Komposisi &amp; Penempatan AI Gemini</span>
              </div>
            </div>
          </div>

          <div className="auth-brand-bottom">
            <span>DIGITAL SABLON STUDIO</span>
            <span>OPEN ACCESS FOR CREATORS</span>
          </div>
        </section>

        {/* Right Side: Form Panel */}
        <section className="auth-form-panel">
          <div className="auth-form-wrapper">
            <span className="eyebrow">OPSIONAL · SIMPAN PROYEK CLOUD</span>
            <h1 className="auth-title">Masuk ke Akun</h1>
            <p className="auth-subtitle">
              Ingin langsung mendesain atau cari referensi? Kamu bisa langsung membuka studio tanpa akun.
            </p>

            <form className="auth-form-clean" onSubmit={handleSubmit}>
              <div className="auth-input-group">
                <label htmlFor="login-email">
                  <span>Alamat Email</span>
                  <div className="input-with-icon">
                    <Mail size={15} className="field-icon" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      placeholder="nama@email.com"
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="auth-input-group">
                <label htmlFor="login-password">
                  <span>Password</span>
                  <div className="input-with-icon">
                    <Lock size={15} className="field-icon" />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      placeholder="Masukkan password"
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                  </div>
                </label>
              </div>

              {errorMessage && (
                <div className="auth-error-box" role="alert">
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                className="btn-auth-submit"
                disabled={isSubmitting || loading}
              >
                <span>{isSubmitting ? 'Memproses Akses...' : 'Masuk untuk Cloud Sync'}</span>
                <ArrowUpRight size={15} />
              </button>
            </form>

            <div className="auth-guest-divider">
              <span>atau langsung berkarya</span>
            </div>

            <Link to="/configurator/1" className="btn-auth-guest">
              <span>Lanjut ke Studio 3D Tanpa Akun</span>
              <ArrowUpRight size={15} />
            </Link>

            <div className="auth-footer-nav">
              <p>
                Belum memiliki akun?{' '}
                <Link to="/register" className="auth-accent-link">
                  Daftar akun baru
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
