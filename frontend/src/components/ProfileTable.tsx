import { useState, useRef, useEffect } from 'react'
import { T, mono } from '../tokens'
import { Pill } from './Atoms'
import type { Profile, Section, VpnPolicy } from '../types'

interface Props {
  profiles: Profile[]
  section: Section
  mullvad: boolean
  launching: string | null
  activeIds: { sober: string | null; vinegar: string | null }
  onLaunch: (p: Profile) => void
  onEdit: (p: Profile) => void
  onDelete: (id: string) => void
  onSwitch: (id: string) => void
  onSetVpnPolicy: (id: string, policy: VpnPolicy) => void
}

const cols = '1fr 100px 130px'

function getVpnState(profile: Profile, mullvad: boolean) {
  switch (profile.vpn_policy) {
    case 'required':
      return {
        blocked: !mullvad,
        pill: <Pill label="required" bg={T.successDim} fg={T.success} />,
        blockedTitle: 'Mullvad disconnected',
        blockedLabel: 'VPN off ↗',
      }
    case 'blocked':
      return {
        blocked: mullvad,
        pill: <Pill label="blocked" bg={T.dangerDim} fg={T.danger} />,
        blockedTitle: 'Disconnect Mullvad',
        blockedLabel: 'VPN on ↗',
      }
    default:
      return {
        blocked: false,
        pill: <Pill label="optional" bg={T.borderDef} fg={T.textDis} />,
        blockedTitle: '',
        blockedLabel: '',
      }
  }
}

function ThreeDotMenu({ profileId, onSwitch, onDelete }: {
  profileId: string
  onSwitch: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="More actions"
        style={{
          height: 24, width: 24, padding: 0, borderRadius: 4,
          background: open ? T.raised : 'transparent',
          border: `1px solid ${open ? T.borderDef : 'transparent'}`,
          color: T.textMut, fontSize: 16, lineHeight: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        ⋮
      </button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: 28, zIndex: 50,
          background: T.overlay, border: `1px solid ${T.borderDef}`,
          borderRadius: 4, boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          minWidth: 140, overflow: 'hidden',
        }}>
          <MenuItem
            label="Switch Profile"
            onClick={() => { setOpen(false); onSwitch(profileId) }}
          />
          <div style={{ height: 1, background: T.borderSubtle, margin: '2px 0' }} />
          <MenuItem
            label="Delete"
            danger
            onClick={() => {
              setOpen(false)
              onDelete(profileId)
            }}
          />
        </div>
      )}
    </div>
  )
}

function ZenThreeDotMenu({ profile, onSetVpnPolicy, onDelete }: {
  profile: Profile
  onSetVpnPolicy: (id: string, policy: VpnPolicy) => void
  onDelete: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const vpnOptions: { policy: VpnPolicy; label: string }[] = [
    { policy: 'optional', label: 'VPN: Optional' },
    { policy: 'required', label: 'VPN: Required' },
    { policy: 'blocked', label: 'VPN: Blocked' },
  ]

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="More actions"
        style={{
          height: 24, width: 24, padding: 0, borderRadius: 4,
          background: open ? T.raised : 'transparent',
          border: `1px solid ${open ? T.borderDef : 'transparent'}`,
          color: T.textMut, fontSize: 16, lineHeight: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        ⋮
      </button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: 28, zIndex: 50,
          background: T.overlay, border: `1px solid ${T.borderDef}`,
          borderRadius: 4, boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          minWidth: 150, overflow: 'hidden',
        }}>
          {vpnOptions.map(({ policy, label }) => (
            <MenuItem
              key={policy}
              label={label}
              active={profile.vpn_policy === policy}
              onClick={() => { setOpen(false); onSetVpnPolicy(profile.id, policy) }}
            />
          ))}
          <div style={{ height: 1, background: T.borderSubtle, margin: '2px 0' }} />
          <MenuItem
            label="Delete"
            danger
            onClick={() => { setOpen(false); onDelete(profile.id) }}
          />
        </div>
      )}
    </div>
  )
}

function MenuItem({ label, danger, active, onClick }: { label: string; danger?: boolean; active?: boolean; onClick: () => void }) {
  const [hover, setHover] = useState(false)
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: '7px 12px', fontSize: 12, cursor: 'pointer',
        color: danger ? T.danger : active ? T.accent : T.textPri,
        background: hover ? (danger ? T.dangerDim : T.raised) : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      }}
    >
      {label}
      {active && <span style={{ fontSize: 10, color: T.accent }}>✓</span>}
    </div>
  )
}

export function ProfileTable({ profiles, section, mullvad, launching, activeIds, onLaunch, onEdit, onDelete, onSwitch, onSetVpnPolicy }: Props) {
  const isZen = section === 'zen'

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Delete profile "${name}"? This cannot be undone.`)) {
      onDelete(id)
    }
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Column headers */}
      <div style={{
        height: 28, background: T.surface,
        borderBottom: `1px solid ${T.borderSubtle}`,
        display: 'grid', gridTemplateColumns: cols,
        alignItems: 'center', padding: '0 16px',
        fontSize: 11, color: T.textMut,
        letterSpacing: '0.04em', textTransform: 'uppercase', flexShrink: 0,
      }}>
        <span>Profile Name</span>
        <span>VPN</span>
        <span />
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {profiles.length === 0 && (
          <div style={{ padding: '40px 16px', color: T.textDis, fontSize: 12, textAlign: 'center' }}>
            {isZen
              ? 'No Zen profiles found in ~/.config/zen/profiles.ini'
              : 'No profiles yet. Click + Snapshot Account to add one.'}
          </div>
        )}

        {profiles.map((p, i) => {
          const vpnState = getVpnState(p, mullvad)
          const isLaunching = launching === p.id
          const isActive =
            (p.app === 'Sober' && activeIds.sober === p.id) ||
            (p.app === 'Vinegar' && activeIds.vinegar === p.id)

          return (
            <div
              key={p.id}
              style={{
                height: 34, padding: '0 16px',
                display: 'grid', gridTemplateColumns: cols,
                alignItems: 'center',
                background: isActive ? T.accentDim : i % 2 === 0 ? 'transparent' : `${T.raised}80`,
                borderBottom: `1px solid ${T.borderSubtle}`,
                borderLeft: isActive ? `2px solid ${T.accent}` : '2px solid transparent',
                fontSize: 13,
                cursor: 'default',
              }}
              onDoubleClick={() => onEdit(p)}
            >
              {/* Name */}
              <span style={{
                color: T.textPri, fontWeight: 500,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                display: 'flex', alignItems: 'center', gap: 7,
              }}>
                {p.name}
                {isActive && (
                  <span style={{
                    fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase',
                    color: T.accent, fontFamily: mono, fontWeight: 700,
                  }}>
                    active
                  </span>
                )}
              </span>

              {/* VPN */}
              <span>
                {vpnState.pill}
              </span>

              {/* Actions */}
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {vpnState.blocked ? (
                  <button
                    title={vpnState.blockedTitle}
                    style={{
                      height: 24, padding: '0 10px', borderRadius: 4,
                      background: 'transparent', border: `1px solid ${T.danger}`,
                      color: T.danger, fontSize: 11,
                    }}
                  >
                    {vpnState.blockedLabel}
                  </button>
                ) : (
                  <button
                    onClick={() => !isLaunching && onLaunch(p)}
                    style={{
                      height: 24, padding: '0 10px', borderRadius: 4,
                      background: isActive ? T.accentDim : 'transparent',
                      border: `1px solid ${isActive ? T.accentBorder : T.accent}`,
                      color: isLaunching ? T.textDis : T.accent,
                      fontSize: 11, opacity: isLaunching ? 0.6 : 1,
                      cursor: 'pointer',
                    }}
                  >
                    {isLaunching ? '…' : isActive ? 'Relaunch ↗' : 'Launch ↗'}
                  </button>
                )}
                {isZen ? (
                  <ZenThreeDotMenu
                    profile={p}
                    onSetVpnPolicy={onSetVpnPolicy}
                    onDelete={(id) => handleDelete(id, p.name)}
                  />
                ) : (
                  <ThreeDotMenu
                    profileId={p.id}
                    onSwitch={onSwitch}
                    onDelete={(id) => handleDelete(id, p.name)}
                  />
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
