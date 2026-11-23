import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Navbar from './components/Navbar'
import AuthProvider from './contexts/AuthProvider'
import HomePage from './pages/HomePage'

const CatalogPage = lazy(() => import('./pages/CatalogPage'))
const EditorPage = lazy(() => import('./pages/EditorPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))

function PageFallback() {
  return (
    <main className="page-loading-fallback" role="status" aria-live="polite">
      <span>Memuat ruang studio...</span>
    </main>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />

        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/editor/:shirtId" element={<EditorPage />} />
            <Route path="/configurator/:shirtId" element={<EditorPage />} />
            <Route
              path="/configurator"
              element={<Navigate to="/configurator/1" replace />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}
