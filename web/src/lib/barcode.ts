// Barcode detection: the browser's own BarcodeDetector where it exists (Chrome on Android),
// otherwise the zxing-wasm ponyfill (iPhone Safari), loaded only when needed and served
// from this app rather than a CDN.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const

export interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>
}

let detectorPromise: Promise<Detector> | null = null

export function getDetector(): Promise<Detector> {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const Native = (globalThis as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } })
        .BarcodeDetector
      if (Native) {
        const supported = await Native.getSupportedFormats().catch(() => [] as string[])
        if (FORMATS.every(f => supported.includes(f))) return new Native({ formats: [...FORMATS] })
      }
      const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
        import('barcode-detector/ponyfill'),
        import('zxing-wasm/reader/zxing_reader.wasm?url'),
      ])
      prepareZXingModule({
        overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
      })
      return new BarcodeDetector({ formats: [...FORMATS] }) as Detector
    })()
    detectorPromise.catch(() => (detectorPromise = null))
  }
  return detectorPromise
}

/** Live camera needs a secure context (https or localhost). Plain-http LAN testing falls back to a photo. */
export const canUseLiveCamera = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia

export async function detectInImage(file: File): Promise<string | null> {
  const detector = await getDetector()
  const bitmap = await createImageBitmap(file)
  try {
    const codes = await detector.detect(bitmap)
    return codes[0]?.rawValue ?? null
  } finally {
    bitmap.close()
  }
}
