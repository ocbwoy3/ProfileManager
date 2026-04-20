import { T, mono } from '../tokens'

export function Dot({ color }: { color: string }) {
  return (
    <span style={{
      display: 'inline-block', width: 6, height: 6,
      borderRadius: '50%', background: color, flexShrink: 0,
    }} />
  )
}

export function Pill({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '1px 7px', borderRadius: 3, fontSize: 11,
      fontFamily: mono, background: bg, color: fg,
      letterSpacing: '0.03em', whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  )
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div
      onClick={() => onChange(!value)}
      style={{
        width: 36, height: 20, borderRadius: 10,
        background: value ? T.accent : T.borderStrong,
        position: 'relative', cursor: 'pointer',
        transition: 'background 0.15s', flexShrink: 0,
      }}
    >
      <div style={{
        position: 'absolute',
        right: value ? 3 : undefined,
        left: value ? undefined : 3,
        top: 3, width: 14, height: 14,
        borderRadius: '50%', background: '#fff',
        transition: 'left 0.15s, right 0.15s',
      }} />
    </div>
  )
}
