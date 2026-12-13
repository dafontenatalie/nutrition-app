import { useEffect, useRef, useState, type FormEvent } from 'react'
import { canUseLiveCamera, detectInImage, getDetector } from '../../lib/barcode'
import { isBarcode } from '../../lib/off'

interface Props {
  onDetected: (code: string) => void
  onBack: () => void
}

export function BarcodeScanner({ onDetected, onBack }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const [live] = useState(canUseLiveCamera)
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting')
  const [message, setMessage] = useState<string | null>(null)
  const [manual, setManual] = useState('')

  function finish(code: string) {
    if (done.current) return
    done.current = true
    navigator.vibrate?.(50)
    onDetected(code)
  }

  useEffect(() => {
    if (!live) return
    let stream: MediaStream | null = null
    let timer: number | undefined
    let cancelled = false
    ;(async () => {
      try {
        const [detector, s] = await Promise.all([
          getDetector(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
        ])
        stream = s
        if (cancelled || !video.current) return
        video.current.srcObject = s
        await video.current.play()
        setStatus('scanning')
        const tick = async () => {
          if (cancelled || done.current || !video.current) return
          try {
            if (video.current.readyState >= 2) {
              const codes = await detector.detect(video.current)
              const code = codes.find(c => isBarcode(c.rawValue))?.rawValue
              if (code) return finish(code)
            }
          } catch {
            /* keep scanning */
          }
          timer = window.setTimeout(tick, 200)
        }
        tick()
      } catch (e) {
        setStatus('error')
        setMessage(
          e instanceof DOMException && e.name === 'NotAllowedError'
            ? 'Camera access was blocked. Allow it in your browser settings, or take a photo instead.'
            : 'Couldn’t start the camera. Take a photo of the barcode instead.',
        )
      }
    })()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [live])

  async function onPhoto(file: File | undefined) {
    if (!file) return
    setMessage(null)
    try {
      const code = await detectInImage(file)
      if (code && isBarcode(code)) finish(code)
      else setMessage('No barcode found in that photo. Try again closer, with the barcode flat and in focus.')
    } catch {
      setMessage('Couldn’t read that photo.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  function submitManual(e: FormEvent) {
    e.preventDefault()
    if (isBarcode(manual)) finish(manual.trim())
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-label text-ink">
        <svg viewBox="0 0 6.292 8.8" width="7" height="9" aria-hidden><path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" /></svg>
        Back
      </button>

      {live && status !== 'error' && (
        <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-black">
          <video ref={video} playsInline muted className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80" />
          <p className="absolute inset-x-0 bottom-2 text-center text-xs text-white/90">
            {status === 'starting' ? 'Starting camera…' : 'Point at the barcode'}
          </p>
        </div>
      )}

      <input type="file" accept="image/*" capture="environment" ref={fileInput} className="hidden" onChange={e => onPhoto(e.target.files?.[0])} />
      {(!live || status === 'error') && (
        <button onClick={() => fileInput.current?.click()} className="h-12 w-full rounded-full bg-accent text-label font-medium text-white">
          Take a photo of the barcode
        </button>
      )}
      {message && <p className="text-label text-status-off">{message}</p>}

      <form onSubmit={submitManual} className="flex gap-2">
        <input
          inputMode="numeric"
          placeholder="…or type the number"
          value={manual}
          onChange={e => setManual(e.target.value.replace(/\D/g, ''))}
          className="tabular min-w-0 flex-1 rounded-tile border border-ink/15 bg-white/60 px-4 py-3 text-body text-ink outline-none transition-colors focus:border-ink focus:ring-[3px] focus:ring-lavender"
        />
        <button disabled={!isBarcode(manual)} className="rounded-full border border-ink px-5 text-label text-ink disabled:opacity-40">
          Look up
        </button>
      </form>
    </div>
  )
}
