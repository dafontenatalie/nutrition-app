import { callFunction } from './functions'

/** A plain food from the USDA database (eggs, chicken, rice…), values per 100 g. */
export interface GenericFood {
  id: number
  name: string
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
}

/** Server-side search of generic foods (the API key stays on the server). */
export const searchGeneric = (query: string) => callFunction<{ items: GenericFood[] }>('food-search', { query }).then(r => r.items)
