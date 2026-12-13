/** Lavender light at the top of the page (it scrolls away with the content) that floats and dances. */
export function AmbientGlow() {
  const blob = 'radial-gradient(closest-side, var(--glow), rgb(255 255 255 / 0))'
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[760px] overflow-hidden">
      <div className="glow-drift-a absolute -top-[260px] -right-[240px] size-[820px] rounded-full" style={{ background: blob }} />
      <div className="glow-drift-b absolute -top-[200px] -left-[380px] size-[700px] rounded-full opacity-70" style={{ background: blob }} />
      <div className="glow-drift-c absolute top-[40px] left-1/2 size-[520px] rounded-full opacity-60" style={{ background: blob }} />
    </div>
  )
}
