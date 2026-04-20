export type AppType = 'Sober' | 'Vinegar' | 'Zen Browser';
export type Section = 'sober' | 'vinegar' | 'zen';
export type VpnPolicy = 'optional' | 'required' | 'blocked';

export interface Profile {
  id: string;
  name: string;
  app: AppType;
  workspace: string;
  require_mullvad: boolean;  // legacy, ignored in UI
  vpn_policy: VpnPolicy;
  zen_profile_path?: string;
}

export interface ActiveIds {
  sober: string | null;
  vinegar: string | null;
}
