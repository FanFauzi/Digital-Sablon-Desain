import api from './api'

export const getShirts = async () => {
  const response = await api.get('/shirts')

  // Pastikan respons benar-benar JSON produk, bukan fallback HTML SPA.
  const result = response.data
  const items = Array.isArray(result) ? result : result?.data
  if (!Array.isArray(items)) {
    throw new Error('Respons katalog produk bukan format JSON yang valid.')
  }
  return items
}

export const getShirtById = async (shirtId) => {
  const response = await api.get(`/shirts/${shirtId}`)
  const item = response.data?.data ?? response.data
  if (!item || typeof item !== 'object' || !('id' in item)) {
    throw new Error('Respons detail produk bukan format JSON yang valid.')
  }
  return item
}
