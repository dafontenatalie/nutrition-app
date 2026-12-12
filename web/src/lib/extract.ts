import { supabase } from './supabase'
import type { OffProduct } from './off'
import type { Extraction } from './types'

const FUNCTIONS_URL =
  import.meta.env.VITE_FUNCTIONS_URL || `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

/** Links may be answered by Open Food Facts (no AI call) or by the AI reading the page/photo. */
export type ExtractResult =
  | { source: 'open_food_facts'; product: OffProduct; barcode: string }
  | { source: 'ai'; extraction: Extraction; sourceUrl?: string; truncated: boolean }

/** Downscale a phone photo before upload: smaller, faster, and enough detail for Claude to read. */
export async function resizeImage(file: File, maxEdge = 1568): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not process the photo'))), 'image/jpeg', 0.85),
  )
}

/** Upload to the private label-photos bucket under the user's own folder; returns the storage path. */
export async function uploadLabelPhoto(blob: Blob): Promise<string> {
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new Error('Not signed in')
  const path = `${data.user.id}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('label-photos').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

async function callExtract(body: { kind: 'image'; path: string } | { kind: 'url'; url: string }): Promise<ExtractResult> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Not signed in')
  let res: Response
  try {
    res = await fetch(`${FUNCTIONS_URL}/extract-nutrition`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Couldn’t reach the AI service. Check your connection (or that the local function is running).')
  }
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(payload.error || `Request failed (${res.status})`)
  return payload as ExtractResult
}

export const extractFromPhoto = (path: string) => callExtract({ kind: 'image', path })
export const extractFromUrl = (url: string) => callExtract({ kind: 'url', url })
