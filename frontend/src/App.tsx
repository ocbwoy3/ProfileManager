import { useEffect, useState, useCallback } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { T, mono } from './tokens'
import { ipc } from './ipc'
import type { Profile, Section, ActiveIds, VpnPolicy } from './types'
import { ProfileTable } from './components/ProfileTable'
import { NewProfileModal } from './components/NewProfileModal'
import { Dot } from './components/Atoms'
import './App.css'

const win = getCurrentWindow()

const SECTION_APP: Record<Section, string> = {
  sober: 'Sober',
  vinegar: 'Vinegar',
  zen: 'Zen Browser',
}

export default function App() {
  const [section, setSection] = useState<Section>('sober')
  const [mullvad, setMullvad] = useState(false)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeIds, setActiveIds] = useState<ActiveIds>({ sober: null, vinegar: null })
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editProfile, setEditProfile] = useState<Profile | null>(null)
  const [modalIsNewMeta, setModalIsNewMeta] = useState(false)
  const [launching, setLaunching] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState('ready')
  const [showSettings, setShowSettings] = useState(false)
  const [useHyprctl, setUseHyprctl] = useState(false)

  const refresh = useCallback(async () => {
    const [ps, ids] = await Promise.all([ipc.getProfiles(), ipc.getActiveIds()])
    setProfiles(ps)
    setActiveIds(ids)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
    ipc.getUseHyprctl().then(setUseHyprctl).catch(() => {})
    const poll = () => ipc.getMullvadStatus().then(setMullvad).catch(() => {})
    poll()
    const t = setInterval(poll, 6000)
    return () => clearInterval(t)
  }, [refresh])

  const appLabel = SECTION_APP[section]

  const visible = profiles.filter(p =>
    p.app === appLabel &&
    (p.name.toLowerCase().includes(search.toLowerCase()))
  )

  const isProfileBlocked = useCallback((vpnPolicy: VpnPolicy) => {
    if (vpnPolicy === 'required') return !mullvad
    if (vpnPolicy === 'blocked') return mullvad
    return false
  }, [mullvad])

  const blockedCount = visible.filter(p => isProfileBlocked(p.vpn_policy)).length

  const handleLaunch = useCallback(async (p: Profile) => {
    if (isProfileBlocked(p.vpn_policy)) return
    setLaunching(p.id)
    setStatusMsg(`Launching ${p.name}…`)
    try {
      await ipc.launchProfile(p.id)
      setStatusMsg(`Launched ${p.name} ✓`)
      await ipc.getActiveIds().then(setActiveIds)
    } catch (e) {
      setStatusMsg(`Error: ${e}`)
    } finally {
      setLaunching(null)
    }
  }, [isProfileBlocked])

  const handleSnapshot = useCallback(async (name: string, vpn_policy: VpnPolicy) => {
    if (section === 'sober') await ipc.snapshotSober(name, vpn_policy)
    else if (section === 'vinegar') await ipc.snapshotVinegar(name, vpn_policy)
    else await ipc.saveProfile({
      id: crypto.randomUUID(),
      name,
      app: 'Zen Browser',
      workspace: '',
      require_mullvad: false,
      vpn_policy,
    })
    await refresh()
    setShowModal(false)
  }, [section, refresh])

  const handleSaveMeta = useCallback(async (p: Profile) => {
    await ipc.saveProfile(p)
    await refresh()
    setShowModal(false)
    setEditProfile(null)
  }, [refresh])

  const handleDelete = useCallback(async (id: string) => {
    await ipc.deleteProfile(id)
    await refresh()
  }, [refresh])

  const handleSwitch = useCallback(async (id: string) => {
    setStatusMsg('Switching profile…')
    try {
      await ipc.switchProfile(id)
      setStatusMsg('Profile switched ✓')
      await ipc.getActiveIds().then(setActiveIds)
    } catch (e) {
      setStatusMsg(`Error: ${e}`)
    }
  }, [])

  const handleSetVpnPolicy = useCallback(async (id: string, policy: VpnPolicy) => {
    const p = profiles.find(x => x.id === id)
    if (!p) return
    await ipc.saveProfile({ ...p, vpn_policy: policy })
    await refresh()
  }, [profiles, refresh])

  const handleToggleHyprctl = useCallback(async (val: boolean) => {
    await ipc.setUseHyprctl(val)
    setUseHyprctl(val)
  }, [])

  const openEdit    = (p: Profile) => { setEditProfile(p); setModalIsNewMeta(false); setShowModal(true) }
  const openNew     = () => { setEditProfile(null); setModalIsNewMeta(false); setShowModal(true) }
  const openNewMeta = () => { setEditProfile(null); setModalIsNewMeta(true); setShowModal(true) }

  const isZen = section === 'zen'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: T.dark }}>

      {/* ── Titlebar ── */}
      <div data-tauri-drag-region style={{
        height: 36, background: T.surface,
        borderBottom: `1px solid ${T.borderSubtle}`,
        display: 'flex', alignItems: 'center',
        padding: '0 12px', gap: 8, flexShrink: 0,
      }}>
        <div style={{ display: 'flex', gap: 6, marginRight: 6 }}>
          <WmBtn color="#d45c5c" onClick={() => win.close()} />
          <WmBtn color="#c4883a" onClick={() => win.minimize()} />
          <WmBtn color="#4c9f6f" onClick={async () =>
            await win.isMaximized() ? win.unmaximize() : win.maximize()
          } />
        </div>
        <span data-tauri-drag-region style={{
          flex: 1, textAlign: 'center', fontSize: 13, color: T.textSec,
          letterSpacing: '-0.01em', pointerEvents: 'none',
        }}>
          Universal Profile Manager
        </span>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: T.raised, border: `1px solid ${T.borderDef}`,
          borderRadius: 4, padding: '3px 10px', fontSize: 11, fontFamily: mono, flexShrink: 0,
        }}>
          <Dot color={mullvad ? T.success : T.danger} />
          {/* <span style={{ color: mullvad ? T.success : T.danger }}>Mullvad</span> */}
          <span style={{ color: T.textMut }}>{mullvad ? 'VPN Connected' : 'VPN Disconnected'}</span>
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div style={{
        height: 38, background: T.surface,
        borderBottom: `1px solid ${T.borderSubtle}`,
        display: 'flex', alignItems: 'center',
        padding: '0 12px', gap: 8, flexShrink: 0,
      }}>
        <div style={{
          flex: 1, maxWidth: 220, height: 28, background: T.raised,
          border: `1px solid ${T.borderDef}`, borderRadius: 4,
          padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6,
          color: T.textMut, fontSize: 12,
        }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
            <circle cx="7" cy="7" r="5" stroke={T.textMut} strokeWidth="1.5" />
            <line x1="11" y1="11" x2="15" y2="15" stroke={T.textMut} strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder={`Search ${appLabel} profiles…`}
            style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: T.textPri, fontSize: 12 }}
          />
        </div>
        <div style={{ flex: 1 }} />
        {!isZen && (
          <button
            onClick={openNewMeta}
            style={{
              height: 28, padding: '0 12px', borderRadius: 4,
              background: 'transparent', border: `1px solid ${T.borderDef}`,
              color: T.textSec, fontSize: 12,
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            <span style={{ fontSize: 16, lineHeight: 1, marginTop: -1 }}>+</span>
            New Profile
          </button>
        )}
        <button
          onClick={openNew}
          style={{
            height: 28, padding: '0 12px', borderRadius: 4,
            background: T.accent, border: 'none', color: '#fff', fontSize: 12,
            display: 'flex', alignItems: 'center', gap: 5,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: 1, marginTop: -1 }}>+</span>
          {isZen ? 'Add Profile' : 'Snapshot Account'}
        </button>
      </div>

      {/* ── Body ── */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>

        {/* Sidebar */}
        <div style={{
          width: 180, background: T.surface,
          borderRight: `1px solid ${T.borderSubtle}`,
          display: 'flex', flexDirection: 'column', flexShrink: 0,
        }}>
          <div style={{ padding: '12px 12px 6px', fontSize: 10, color: T.textMut, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            Apps
          </div>
          {(['sober', 'vinegar', 'zen'] as Section[]).map(s => {
            const count = profiles.filter(p => p.app === SECTION_APP[s]).length
            return (
              <SidebarItem
                key={s}
                label={SECTION_APP[s]}
                count={count}
                active={section === s}
                onClick={() => { setSection(s); setSearch('') }}
              />
            )
          })}
          <div style={{ flex: 1 }} />
          <div
            onClick={() => setShowSettings(s => !s)}
            style={{
              height: 32, padding: '0 12px',
              display: 'flex', alignItems: 'center', gap: 8,
              borderTop: `1px solid ${T.borderSubtle}`,
              color: showSettings ? T.accent : T.textMut,
              fontSize: 12, cursor: 'pointer',
              background: showSettings ? T.accentDim : 'transparent',
            }}
          >
            <SettingsIcon />
            Settings
          </div>
        </div>

        {showSettings ? (
          <SettingsPanel useHyprctl={useHyprctl} onToggleHyprctl={handleToggleHyprctl} />
        ) : (
          <ProfileTable
            profiles={visible}
            section={section}
            mullvad={mullvad}
            launching={launching}
            activeIds={activeIds}
            onLaunch={handleLaunch}
            onEdit={openEdit}
            onDelete={handleDelete}
            onSwitch={handleSwitch}
            onSetVpnPolicy={handleSetVpnPolicy}
          />
        )}
      </div>

      {/* ── Status bar ── */}
      <div style={{
        height: 22, background: T.surface,
        borderTop: `1px solid ${T.borderSubtle}`,
        display: 'flex', alignItems: 'center',
        padding: '0 12px', gap: 12, flexShrink: 0,
        fontSize: 11, fontFamily: mono, color: T.textMut,
      }}>
        <span>{visible.length} profile{visible.length !== 1 ? 's' : ''}</span>
        <span>·</span>
        {blockedCount > 0
          ? <span style={{ color: T.warning }}>⚠ {blockedCount} blocked by VPN policy</span>
          : <span>{statusMsg}</span>
        }
        <div style={{ flex: 1 }} />
        <span style={{ color: T.textDis }}>????</span>
      </div>

      {/* ── Modal ── */}
      {showModal && (
        <div
          onClick={() => { setShowModal(false); setEditProfile(null) }}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
          }}
        >
          <div onClick={e => e.stopPropagation()}>
            <NewProfileModal
              initial={editProfile}
              section={section}
              isNewMeta={modalIsNewMeta}
              onSnapshot={handleSnapshot}
              onSaveMeta={handleSaveMeta}
              onCancel={() => { setShowModal(false); setEditProfile(null); setModalIsNewMeta(false) }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function SettingsPanel({ useHyprctl, onToggleHyprctl }: { useHyprctl: boolean; onToggleHyprctl: (val: boolean) => void }) {
  return (
    <div style={{ flex: 1, padding: 24, color: T.textPri, fontSize: 13 }}>
      <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 16 }}>Settings</div>

      <div style={{
        padding: '12px 16px', borderRadius: 6,
        background: T.raised, border: `1px solid ${T.borderDef}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontWeight: 500 }}>Use hyprctl to launch</div>
          <div style={{ fontSize: 11, color: T.textMut, marginTop: 3, fontFamily: mono }}>
            hyprctl dispatch exec "…" instead of direct spawn
          </div>
        </div>
        <button
          onClick={() => onToggleHyprctl(!useHyprctl)}
          style={{
            width: 44, height: 24, borderRadius: 12, padding: 0, border: 'none',
            background: useHyprctl ? T.accent : T.borderStrong,
            position: 'relative', cursor: 'pointer', flexShrink: 0,
            transition: 'background 0.15s',
          }}
        >
          <div style={{
            position: 'absolute', top: 3, left: useHyprctl ? 23 : 3,
            width: 18, height: 18, borderRadius: '50%', background: '#fff',
            transition: 'left 0.15s',
          }} />
        </button>
      </div>
    </div>
  )
}

function WmBtn({ color, onClick }: { color: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      width: 12, height: 12, borderRadius: '50%',
      background: color, border: 'none', padding: 0, opacity: 0.85,
    }} />
  )
}

function SidebarItem({ label, count, active, onClick }: {
  label: string; count: number; active: boolean; onClick: () => void
}) {
  return (
    <div onClick={onClick} style={{
      height: 32, padding: '0 12px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      background: active ? T.accentDim : 'transparent',
      borderLeft: active ? `2px solid ${T.accent}` : '2px solid transparent',
      color: active ? T.accent : T.textMut,
      cursor: 'pointer', fontSize: 13,
    }}>
      <span>{label}</span>
      {count > 0 && (
        <span style={{
          fontSize: 10, fontFamily: mono,
          color: active ? T.accent : T.textDis,
          background: active ? `${T.accent}22` : T.borderDef,
          borderRadius: 3, padding: '1px 5px',
        }}>
          {count}
        </span>
      )}
    </div>
  )
}

function SettingsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="2.5" stroke={T.textMut} strokeWidth="1.3" />
      <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.42 1.42M11.53 11.53l1.42 1.42M11.53 4.47l-1.42 1.42M4.95 11.53l-1.42 1.42"
        stroke={T.textMut} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}
