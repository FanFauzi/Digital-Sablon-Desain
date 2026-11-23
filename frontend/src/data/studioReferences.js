const DEFAULT_VARIANTS = [
  { color_name: 'White', color_hex: '#FFFFFF' },
  { color_name: 'Black', color_hex: '#121212' },
  { color_name: 'Charcoal', color_hex: '#292B29' },
  { color_name: 'Olive', color_hex: '#777B68' },
  { color_name: 'Clay', color_hex: '#B58D7B' },
  { color_name: 'Navy', color_hex: '#1A365D' },
  { color_name: 'Red', color_hex: '#E53E3E' },
  { color_name: 'Grey', color_hex: '#808080' },
]

function buildVariants(shirtId) {
  let idCounter = shirtId * 100
  const sizes = ['S', 'M', 'L', 'XL', 'XXL']
  const list = []
  for (const color of DEFAULT_VARIANTS) {
    for (const size of sizes) {
      list.push({
        id: idCounter++,
        shirt_id: shirtId,
        color_name: color.color_name,
        color_hex: color.color_hex,
        size,
      })
    }
  }
  return list
}

export const FALLBACK_SHIRTS = [
  {
    id: 1,
    name: 'Basic T-Shirt',
    type: 'tshirt',
    model_3d_path: '/models/Tshirt.glb',
    description:
      'Kaos regular fit berbahan cotton combed 24s (190 GSM) untuk referensi tata letak dan kustomisasi sablon cetak mandiri di depan, belakang, serta lengan.',
    variants: buildVariants(1),
    print_areas: [
      { id: 1, view_side: 'front', area_name: 'Front Print Area', physical_width_cm: 28, physical_height_cm: 36, dpi: 300 },
      { id: 2, view_side: 'back', area_name: 'Back Print Area', physical_width_cm: 30, physical_height_cm: 40, dpi: 300 },
      { id: 3, view_side: 'left_sleeve', area_name: 'Left Sleeve Print Area', physical_width_cm: 10, physical_height_cm: 12, dpi: 300 },
      { id: 4, view_side: 'right_sleeve', area_name: 'Right Sleeve Print Area', physical_width_cm: 10, physical_height_cm: 12, dpi: 300 },
    ],
  },
  {
    id: 3,
    name: 'Classic Hoodie',
    type: 'hoodie',
    model_3d_path: '/models/hoodie.glb',
    description:
      'Hoodie fleece 380 GSM dengan tudung 3D dan kantong kanguru. Cocok untuk referensi sablon dada, poster punggung lebar, dan lengan panjang.',
    variants: buildVariants(3),
    print_areas: [
      { id: 5, view_side: 'front', area_name: 'Front Chest Print Area', physical_width_cm: 26, physical_height_cm: 26, dpi: 300 },
      { id: 6, view_side: 'back', area_name: 'Back Print Area', physical_width_cm: 32, physical_height_cm: 42, dpi: 300 },
      { id: 7, view_side: 'left_sleeve', area_name: 'Left Sleeve Print Area', physical_width_cm: 10, physical_height_cm: 28, dpi: 300 },
      { id: 8, view_side: 'right_sleeve', area_name: 'Right Sleeve Print Area', physical_width_cm: 10, physical_height_cm: 28, dpi: 300 },
    ],
  },
]

export function getFallbackShirtById(shirtId) {
  const numericId = Number(shirtId)
  return (
    FALLBACK_SHIRTS.find((item) => item.id === numericId) ||
    FALLBACK_SHIRTS[0]
  )
}

export const PRINT_REFERENCE_GUIDES = [
  {
    id: 'left-chest-minimal',
    tag: 'REFERENSI 01 · LOGO POCKET',
    title: 'Logo Minimalis Dada Kiri',
    garmentId: 1,
    side: 'front',
    preset: 'front_left_chest',
    suggestedColor: '#121212',
    dimensions: '8–10 cm × 8–10 cm',
    printMethod: 'DTF / Plastisol / Bordir',
    tip: 'Ideal untuk emblem brand, inisial komunitas, atau ikon simpel. Gunakan warna tinta kontras terang pada kaos gelap.',
  },
  {
    id: 'front-editorial-graphic',
    tag: 'REFERENSI 02 · CENTER CHEST',
    title: 'Tipografi & Grafis Dada Tengah',
    garmentId: 1,
    side: 'front',
    preset: 'front_center',
    suggestedColor: '#FFFFFF',
    dimensions: '24–28 cm × 30–36 cm',
    printMethod: 'DTG / Sablon Manual Plastisol',
    tip: 'Standar distro dan streetwear harian. Jaga jarak 6–8 cm dari tulang kerah agar proporsi tetap rapi saat dipakai.',
  },
  {
    id: 'back-poster-hoodie',
    tag: 'REFERENSI 03 · FULL BACK',
    title: 'Poster Ilustrasi Punggung Penuh',
    garmentId: 3,
    side: 'back',
    preset: 'back_center',
    suggestedColor: '#292B29',
    dimensions: '30–32 cm × 40–42 cm',
    printMethod: 'DTF / DTG Resolusi 300 DPI',
    tip: 'Area paling luas di hoodie atau kaos. Pastikan artwork sumber minimal 3000 px dan latar belakang PNG transparan.',
  },
  {
    id: 'sleeve-accent-tag',
    tag: 'REFERENSI 04 · SLEEVE DETAIL',
    title: 'Aksen Lengan Kiri / Kanan',
    garmentId: 1,
    side: 'left_sleeve',
    preset: 'left_sleeve',
    suggestedColor: '#777B68',
    dimensions: '8–10 cm × 10–12 cm',
    printMethod: 'DTF / Polyflex',
    tip: 'Sempurna untuk badge edisi, angka seri, atau simbol sekunder yang melengkapi grafis utama di dada atau punggung.',
  },
]

