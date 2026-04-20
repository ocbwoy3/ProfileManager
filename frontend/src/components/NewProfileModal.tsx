import { useState } from 'react'
import { T, mono } from '../tokens'
import type { Profile, Section, VpnPolicy } from '../types'

interface Props {
  initial: Profile | null
  section: Section
  /** If true, new non-zen profile creates metadata only (no snapshot) */
  isNewMeta?: boolean
  onSnapshot: (name: string, vpn_policy: VpnPolicy) => Promise<void>
  onSaveMeta: (p: Profile) => Promise<void>
  onCancel: () => void
}

const APP_LABEL: Record<Section, string> = {
  sober: 'Sober',
  vinegar: 'Vinegar',
  zen: 'Zen Browser',
}

const VPN_OPTIONS: { value: VpnPolicy; label: string; desc: string; color: string; dim: string }[] = [
  { value: 'optional', label: 'Optional',    desc: 'Launch regardless of VPN',    color: T.textMut,  dim: T.borderDef },
  { value: 'required', label: 'VPN required', desc: 'Block if Mullvad is off',    color: T.success,  dim: T.successDim },
  { value: 'blocked',  label: 'No VPN',       desc: 'Block if Mullvad is on',     color: T.danger,   dim: T.dangerDim },
]

export function NewProfileModal({ initial, section, isNewMeta, onSnapshot, onSaveMeta, onCancel }: Props) {
  const isEdit = !!initial
  const [name, setName] = useState(initial?.name ?? '')
  const [vpnPolicy, setVpnPolicy] = useState<VpnPolicy>(initial?.vpn_policy ?? 'optional')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const valid = name.trim().length > 0

  const handleSubmit = async () => {
    if (!valid || busy) return
    setBusy(true)
    setErr(null)
    try {
      if (isEdit) {
        await onSaveMeta({ ...initial!, name: name.trim(), vpn_policy: vpnPolicy })
      } else if (isNewMeta) {
        await onSaveMeta({
          id: crypto.randomUUID(),
          name: name.trim(),
          app: APP_LABEL[section] as Profile['app'],
          workspace: '',
          require_mullvad: false,
          vpn_policy: vpnPolicy,
        })
      } else {
        await onSnapshot(name.trim(), vpnPolicy)
      }
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }

  return (
    <div style={{
      width: 380,
      background: T.overlay,
      borderRadius: 6,
      border: `1px solid ${T.borderDef}`,
      overflow: 'hidden',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 13, color: T.textPri,
      boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
    }}>

      {/* Header */}
      <div style={{ padding: '14px 16px 12px', borderBottom: `1px solid ${T.borderSubtle}` }}>
        <div style={{ fontSize: 15, fontWeight: 500 }}>
          {isEdit ? `Edit — ${initial!.name}` : isNewMeta ? `New ${APP_LABEL[section]} Profile` : `Snapshot ${APP_LABEL[section]} Account`}
        </div>
        <div style={{ fontSize: 12, color: T.textMut, marginTop: 2 }}>
          {isEdit
            ? 'Update profile settings'
            : isNewMeta
              ? 'Create a named profile entry (no snapshot)'
              : `Moves ~/.var/app/org.vinegarhq.${APP_LABEL[section]}/ into the store`}
        </div>
      </div>

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Name */}
        <div>
          <label style={{ fontSize: 11, color: T.textSec, letterSpacing: '0.04em', textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>
            Profile Name
          </label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            autoFocus
            placeholder="My Account"
            style={{
              width: '100%', height: 32, background: T.raised,
              border: `1px solid ${name ? T.accent : T.borderDef}`,
              borderRadius: 4, padding: '0 10px',
              color: T.textPri, fontSize: 13, outline: 'none',
            }}
          />
        </div>

        {/* VPN policy — 3-way selector */}
        <div>
          <label style={{ fontSize: 11, color: T.textSec, letterSpacing: '0.04em', textTransform: 'uppercase', display: 'block', marginBottom: 7 }}>
            VPN Policy
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {VPN_OPTIONS.map(opt => {
              const active = vpnPolicy === opt.value
              return (
                <div
                  key={opt.value}
                  onClick={() => setVpnPolicy(opt.value)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '8px 12px', borderRadius: 4, cursor: 'pointer',
                    background: active ? opt.dim : T.raised,
                    border: `1px solid ${active ? opt.color + '60' : T.borderDef}`,
                    transition: 'background 0.1s, border-color 0.1s',
                  }}
                >
                  {/* Radio dot */}
                  <div style={{
                    width: 14, height: 14, borderRadius: '50%', flexShrink: 0,
                    border: `2px solid ${active ? opt.color : T.borderStrong}`,
                    background: active ? opt.color : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {active && <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#fff' }} />}
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: active ? opt.color : T.textPri, fontWeight: active ? 500 : 400 }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: 11, color: T.textMut, marginTop: 1, fontFamily: mono }}>
                      {opt.desc}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Snapshot warning */}
        {!isEdit && !isNewMeta && section !== 'zen' && (
          <div style={{
            padding: '8px 10px', borderRadius: 4,
            background: T.warningDim, border: `1px solid rgba(196,136,58,0.3)`,
            fontSize: 11, color: T.warning, lineHeight: 1.5,
          }}>
            Make sure you're logged into the right account in {APP_LABEL[section]} first.
          </div>
        )}

        {err && (
          <div style={{
            padding: '8px 10px', borderRadius: 4,
            background: T.dangerDim, border: `1px solid rgba(212,92,92,0.3)`,
            fontSize: 11, color: T.danger,
          }}>
            {err}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{
        padding: '12px 16px', borderTop: `1px solid ${T.borderSubtle}`,
        display: 'flex', justifyContent: 'flex-end', gap: 8,
      }}>
        <button onClick={onCancel} style={{
          height: 30, padding: '0 14px', borderRadius: 4,
          background: T.raised, border: `1px solid ${T.borderDef}`,
          color: T.textPri, fontSize: 12,
        }}>
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={!valid || busy}
          style={{
            height: 30, padding: '0 14px', borderRadius: 4,
            background: valid && !busy ? T.accent : T.borderDef,
            border: 'none', color: valid && !busy ? '#fff' : T.textDis,
            fontSize: 12, cursor: valid && !busy ? 'pointer' : 'not-allowed',
          }}
        >
          {busy ? 'Working…' : isEdit ? 'Save' : isNewMeta ? 'Create' : 'Snapshot'}
        </button>
      </div>
    </div>
  )
}
