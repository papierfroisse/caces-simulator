export interface Product {
  sku: string
  name: string
  sector: string
  barcode: string
}

/** Generic industrial & distribution catalogue (no real brand names). */
export const CATALOG: readonly Product[] = [
  { sku: 'AERO-410', name: 'Visserie titane M8', sector: 'Aéronautique', barcode: '3760120410018' },
  { sku: 'AUTO-204', name: 'Roulements essieu avant', sector: 'Automobile', barcode: '3760120204021' },
  { sku: 'AUTO-518', name: 'Capteurs ABS boîtier x24', sector: 'Automobile', barcode: '3760120518034' },
  { sku: 'AGRO-112', name: 'Conserves légumes bio', sector: 'Agroalimentaire', barcode: '3760120112047' },
  { sku: 'AGRO-309', name: 'Huile végétale bidons 5L', sector: 'Agroalimentaire', barcode: '3760120309052' },
  { sku: 'MED-801', name: 'Compresses stériles lot 50', sector: 'Médical', barcode: '3760120801069' },
  { sku: 'MED-845', name: 'Flacons analyse scellés', sector: 'Médical', barcode: '3760120845076' },
  { sku: 'COSM-610', name: 'Flacons verre 100 ml', sector: 'Cosmétique', barcode: '3760120610083' },
  { sku: 'META-902', name: 'Brides acier galvanisé', sector: 'Métallurgie', barcode: '3760120902090' },
  { sku: 'ENER-715', name: 'Connecteurs haute tension', sector: 'Énergie', barcode: '3760120715101' },
  { sku: 'PACK-050', name: 'Cartons double cannelure', sector: 'Co-packing', barcode: '3760120050115' },
  { sku: 'IND-330', name: 'Filtres hydrauliques 10 µm', sector: 'Industrie', barcode: '3760120330122' },
]

/** Deterministic product lookup for any pallet id. */
export function productForPallet(palletId: string): Product {
  let hash = 0
  for (let i = 0; i < palletId.length; i++) hash = (hash * 31 + palletId.charCodeAt(i)) >>> 0
  return CATALOG[hash % CATALOG.length]
}
