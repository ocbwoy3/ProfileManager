import { invoke } from '@tauri-apps/api/core';
import type { Profile, VpnPolicy } from './types';

export const ipc = {
  getMullvadStatus: (): Promise<boolean> =>
    invoke('get_mullvad_status'),

  getProfiles: (): Promise<Profile[]> =>
    invoke('get_profiles'),

  saveProfile: (profile: Profile): Promise<void> =>
    invoke('save_profile', { profile }),

  deleteProfile: (id: string): Promise<void> =>
    invoke('delete_profile', { id }),

  launchProfile: (id: string): Promise<void> =>
    invoke('launch_profile', { id }),

  switchProfile: (id: string): Promise<void> =>
    invoke('switch_profile', { id }),

  snapshotSober: (name: string, vpn_policy: VpnPolicy): Promise<Profile> =>
    invoke('snapshot_sober', { name, vpnPolicy: vpn_policy }),

  snapshotVinegar: (name: string, vpn_policy: VpnPolicy): Promise<Profile> =>
    invoke('snapshot_vinegar', { name, vpnPolicy: vpn_policy }),

  getActiveIds: (): Promise<{ sober: string | null; vinegar: string | null }> =>
    invoke('get_active_ids'),

  getUseHyprctl: (): Promise<boolean> =>
    invoke('get_use_hyprctl'),

  setUseHyprctl: (val: boolean): Promise<void> =>
    invoke('set_use_hyprctl', { val }),
};
