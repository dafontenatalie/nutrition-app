import { callFunction } from './functions'
import { supabase } from './supabase'
import type { OffProduct } from './off'
import type { Extraction } from './types'

/** Links may be answered by Open Food Facts (no AI call) or by the AI reading the page/photo. */
export type ExtractResult =
  | { source: 'open_food_facts'; product: OffProduct; barcode: string }
  | { source: 'ai'; extraction: Extraction; sourceUrl?: string; truncated: boolean }

/** Downscale a phone photo before upload: smaller, faster, and enough detail for the AI to read. */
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

const callExtract = (body: { kind: 'image'; path: string } | { kind: 'url'; url: string }) =>
  callFunction<ExtractResult>('extract-nutrition', body)

export const extractFromPhoto = (path: string) => callExtract({ kind: 'image', path })
export const extractFromUrl = (url: string) => callExtract({ kind: 'url', url })
