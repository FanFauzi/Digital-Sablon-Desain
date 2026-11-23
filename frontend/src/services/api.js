import axios from 'axios'

const rawApiBaseUrl = String(import.meta.env.VITE_API_BASE_URL || '').trim()
export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, '')
export const hasApiConfigured = Boolean(API_BASE_URL)

const api = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 30000,
  headers: {
    Accept: 'application/json',
  },
})

export default api

api.interceptors.request.use((config) => {
  if (!hasApiConfigured) {
    return Promise.reject(new Error('API backend belum dikonfigurasi.'))
  }

  const token = localStorage.getItem('dss_access_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})
