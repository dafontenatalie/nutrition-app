import { useEffect, useRef, useState } from 'react'
import { canUseLiveCamera } from '../../lib/barcode'

interface Props {
  onPhoto: (file: File) => void
  onBack: () => void
}

/**
 * Photo of a nutrition label: live camera with a shutter button, and "Upload a photo" for a picture
 * you already have. Without a live camera (e.g. not a secure page) the phone's own camera/picker is used.
 */
export function LabelCamera({ onPhoto, onBack }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const snap = useRef<HTMLInputElement>(null)
  const [live] = useState(canUseLiveCamera)
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!live) return
    let stream: MediaStream | null = null
    let cancelled = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
        if (cancelled || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        setStatus('ready')
      } catch (e) {
        setStatus('error')
        setMessage(
          e instanceof DOMException && e.name === 'NotAllowedError'
            ? 'Camera access was blocked. Allow it in your browser settings, or upload a photo.'
            : 'Couldn’t start the camera. Upload a photo instead.',
        )
      }
    })()
    return () => {
      cancelled = true
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [live])

  function capture() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d')?.drawImage(v, 0, 0)
    canvas.toBlob(
      b => (b ? onPhoto(new File([b], 'label.jpg', { type: 'image/jpeg' })) : setMessage('Couldn’t take the photo. Try again.')),
      'image/jpeg',
      0.9,
    )
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) onPhoto(f)
  }
  const showCamera = live && status !== 'error'

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-label text-ink">
        <svg viewBox="0 0 6.292 8.8" width="7" height="9" aria-hidden><path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" /></svg>
        Back
      </button>

      {showCamera && (
        <div className="relative aspect-[3/4] overflow-hidden rounded-[28px] bg-black">
          <video ref={video} playsInline muted className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-white/70" />
          <p className="absolute inset-x-0 top-3 text-center text-xs text-white/90">
            {status === 'starting' ? 'Starting camera…' : 'Fit the nutrition table in the frame'}
          </p>
          <button
            type="button"
            onClick={capture}
            disabled={status !== 'ready'}
            aria-label="Take photo"
            className="absolute inset-x-0 bottom-4 mx-auto flex size-16 items-center justify-center rounded-full border-4 border-white bg-white/20 disabled:opacity-40"
          >
            <span className="size-11 rounded-full bg-white" />
          </button>
        </div>
      )}

      <input ref={upload} type="file" accept="image/*" className="hidden" onChange={pick} />
      <input ref={snap} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      {!showCamera && (
        <button onClick={() => snap.current?.click()} className="h-12 w-full rounded-full bg-accent text-label font-medium text-white">
          Take a photo of the label
        </button>
      )}
      <button onClick={() => upload.current?.click()} className="h-12 w-full rounded-full border border-ink text-label text-ink">
        Upload a photo
      </button>
      {message && <p className="text-label text-status-off">{message}</p>}
      <p className="text-label text-ink-muted">You’ll check the values before anything is saved.</p>
    </div>
  )
}
