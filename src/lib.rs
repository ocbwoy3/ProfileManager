use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

// ── Paths ─────────────────────────────────────────────────────────────────────

fn store_root() -> PathBuf {
    let mut p = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("~/.local/share"));
    p.push("KrisProfileManager");
    fs::create_dir_all(&p).ok();
    p
}

fn state_path() -> PathBuf {
    store_root().join("state.json")
}

fn sober_store(id: &str) -> PathBuf {
    let p = store_root().join("sober").join(id);
    fs::create_dir_all(&p).ok();
    p
}

fn vinegar_store(id: &str) -> PathBuf {
    let p = store_root().join("vinegar").join(id);
    fs::create_dir_all(&p).ok();
    p
}

fn sober_live() -> PathBuf {
    dirs::home_dir().unwrap().join(".var/app/org.vinegarhq.Sober")
}

fn vinegar_live() -> PathBuf {
    dirs::home_dir().unwrap().join(".var/app/org.vinegarhq.Vinegar")
}

fn zen_config() -> PathBuf {
    dirs::home_dir().unwrap().join(".config/zen")
}

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AppType {
    Sober,
    Vinegar,
    #[serde(rename = "Zen Browser")]
    ZenBrowser,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "snake_case")]
pub enum VpnPolicy {
    #[default]
    Optional,   // launch regardless of VPN state
    Required,   // block if Mullvad is OFF
    Blocked,    // block if Mullvad is ON (no VPN allowed)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub app: AppType,
    #[serde(default)]
    pub workspace: String,
    /// Legacy field — migrated to vpn_policy on load, not written on save
    #[serde(default, skip_serializing)]
    pub require_mullvad: bool,
    #[serde(default)]
    pub vpn_policy: VpnPolicy,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zen_profile_path: Option<String>,
}

/// Persisted state file at ~/.local/share/KrisProfileManager/state.json
#[derive(Debug, Default, Serialize, Deserialize)]
struct AppState {
    profiles: Vec<Profile>,
    /// Which profile id currently has its dir AT the live flatpak path
    active_sober: Option<String>,
    active_vinegar: Option<String>,
    /// If true, launch apps via `hyprctl dispatch exec` instead of direct spawn
    #[serde(default)]
    use_hyprctl: bool,
}

fn load_state() -> AppState {
    let mut state: AppState = fs::read_to_string(state_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    // Migrate legacy require_mullvad → vpn_policy
    for p in &mut state.profiles {
        if p.require_mullvad && p.vpn_policy == VpnPolicy::Optional {
            p.vpn_policy = VpnPolicy::Required;
        }
    }
    state
}

fn save_state(state: &AppState) {
    if let Ok(json) = serde_json::to_string_pretty(state) {
        fs::write(state_path(), json).ok();
    }
}

// ── Zen helpers ───────────────────────────────────────────────────────────────

/// Parse ~/.config/zen/profiles.ini into (name, path) pairs
fn read_zen_profiles() -> Vec<(String, String)> {
    let ini_path = zen_config().join("profiles.ini");
    let content = match fs::read_to_string(&ini_path) {
        Ok(c) => c,
        Err(_) => return vec![],
    };

    let mut profiles = Vec::new();
    let mut cur_name: Option<String> = None;
    let mut cur_path: Option<String> = None;

    for line in content.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            // flush previous section
            if let (Some(name), Some(path)) = (cur_name.take(), cur_path.take()) {
                profiles.push((name, path));
            }
        } else if let Some(val) = line.strip_prefix("Name=") {
            cur_name = Some(val.to_string());
        } else if let Some(val) = line.strip_prefix("Path=") {
            cur_path = Some(val.to_string());
        }
    }
    // flush last section
    if let (Some(name), Some(path)) = (cur_name, cur_path) {
        profiles.push((name, path));
    }
    profiles
}

// ── Move helpers ──────────────────────────────────────────────────────────────

/// Move src → dst (rename; falls back to copy+delete if cross-device).
fn move_dir(src: &PathBuf, dst: &PathBuf) -> Result<(), String> {
    if !src.exists() {
        return Err(format!("source does not exist: {}", src.display()));
    }
    // Remove dst if it somehow already exists (shouldn't happen normally)
    if dst.exists() {
        fs::remove_dir_all(dst).map_err(|e| format!("remove dst failed: {e}"))?;
    }
    fs::rename(src, dst).map_err(|e| {
        // If rename fails (cross-device), fall back to recursive copy then remove
        let _ = copy_dir_all(src, dst);
        let _ = fs::remove_dir_all(src);
        format!("rename fallback copy for {}: {e}", src.display())
    })
}

fn copy_dir_all(src: &PathBuf, dst: &PathBuf) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let ty = entry.file_type().map_err(|e| e.to_string())?;
        let d = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_all(&entry.path(), &d)?;
        } else {
            fs::copy(entry.path(), &d).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Check Mullvad via https://am.i.mullvad.net/json
#[tauri::command]
fn get_mullvad_status() -> bool {
    let out = Command::new("curl")
        .args(["-s", "--max-time", "5", "https://am.i.mullvad.net/json"])
        .output();
    match out {
        Ok(o) => {
            let body = String::from_utf8_lossy(&o.stdout);
            body.contains("\"mullvad_exit_ip\":true")
        }
        Err(_) => false,
    }
}

/// List all profiles (ours + auto-imported Zen from profiles.ini)
#[tauri::command]
fn get_profiles() -> Vec<Profile> {
    let mut state = load_state();

    // Auto-import Zen profiles from profiles.ini if not already stored
    let zen_known: Vec<String> = state
        .profiles
        .iter()
        .filter(|p| p.app == AppType::ZenBrowser)
        .filter_map(|p| p.zen_profile_path.clone())
        .collect();

    for (name, path) in read_zen_profiles() {
        if !zen_known.contains(&path) {
            state.profiles.push(Profile {
                id: uuid(),
                name,
                app: AppType::ZenBrowser,
                workspace: String::new(),
                require_mullvad: false,
                vpn_policy: VpnPolicy::Optional,
                zen_profile_path: Some(path),
            });
        }
    }

    save_state(&state);
    state.profiles
}

/// Save (create or update) a profile's metadata without touching data dirs
#[tauri::command]
fn save_profile(profile: Profile) -> Result<(), String> {
    let mut state = load_state();
    if let Some(pos) = state.profiles.iter().position(|p| p.id == profile.id) {
        state.profiles[pos] = profile;
    } else {
        state.profiles.push(profile);
    }
    save_state(&state);
    Ok(())
}

/// Delete a profile and its stored data dir (if any)
#[tauri::command]
fn delete_profile(id: String) -> Result<(), String> {
    let mut state = load_state();

    let profile = state.profiles.iter().find(|p| p.id == id).cloned()
        .ok_or_else(|| format!("profile {id} not found"))?;

    // Remove stored data
    match profile.app {
        AppType::Sober => {
            let d = store_root().join("sober").join(&id);
            if d.exists() { fs::remove_dir_all(&d).ok(); }
            if state.active_sober.as_deref() == Some(&id) {
                state.active_sober = None;
            }
        }
        AppType::Vinegar => {
            let d = store_root().join("vinegar").join(&id);
            if d.exists() { fs::remove_dir_all(&d).ok(); }
            if state.active_vinegar.as_deref() == Some(&id) {
                state.active_vinegar = None;
            }
        }
        AppType::ZenBrowser => {}
    }

    state.profiles.retain(|p| p.id != id);
    save_state(&state);
    Ok(())
}

/// Snapshot current ~/.var/app/org.vinegarhq.Sober into a new Sober profile.
/// Moves the live dir into the store and marks no Sober profile as active.
#[tauri::command]
fn snapshot_sober(name: String, vpn_policy: VpnPolicy) -> Result<Profile, String> {
    let live = sober_live();
    if !live.exists() {
        return Err("~/.var/app/org.vinegarhq.Sober does not exist — nothing to snapshot".into());
    }

    let id = uuid();
    let dst = sober_store(&id);

    move_dir(&live, &dst)?;

    let profile = Profile {
        id: id.clone(),
        name,
        app: AppType::Sober,
        workspace: String::new(),
        require_mullvad: false,
        vpn_policy: vpn_policy.clone(),
        zen_profile_path: None,
    };

    let mut state = load_state();
    // The live dir is now gone — no sober profile is active
    state.active_sober = None;
    state.profiles.push(profile.clone());
    save_state(&state);

    Ok(profile)
}

/// Snapshot current ~/.var/app/org.vinegarhq.Vinegar into a new Vinegar profile.
#[tauri::command]
fn snapshot_vinegar(name: String, vpn_policy: VpnPolicy) -> Result<Profile, String> {
    let live = vinegar_live();
    if !live.exists() {
        return Err("~/.var/app/org.vinegarhq.Vinegar does not exist — nothing to snapshot".into());
    }

    let id = uuid();
    let dst = vinegar_store(&id);

    move_dir(&live, &dst)?;

    let profile = Profile {
        id: id.clone(),
        name,
        app: AppType::Vinegar,
        workspace: String::new(),
        require_mullvad: false,
        vpn_policy,
        zen_profile_path: None,
    };

    let mut state = load_state();
    state.active_vinegar = None;
    state.profiles.push(profile.clone());
    save_state(&state);

    Ok(profile)
}

/// Which Sober/Vinegar profile id currently has its dir live (or null)
#[tauri::command]
fn get_active_ids() -> serde_json::Value {
    let state = load_state();
    serde_json::json!({
        "sober":   state.active_sober,
        "vinegar": state.active_vinegar,
    })
}

/// Swap dirs to make profile active — no VPN check, no app launch.
#[tauri::command]
fn switch_profile(id: String) -> Result<(), String> {
    let mut state = load_state();
    let profile = state.profiles.iter().find(|p| p.id == id).cloned()
        .ok_or_else(|| format!("profile {id} not found"))?;

    match profile.app {
        AppType::Sober => {
            let live = sober_live();
            let target = store_root().join("sober").join(&id);
            if !target.exists() {
                return Err(format!("No stored data for '{}'. Snapshot it first.", profile.name));
            }
            if let Some(active_id) = &state.active_sober {
                if active_id != &id && live.exists() {
                    move_dir(&live, &sober_store(active_id))?;
                }
            } else if live.exists() {
                move_dir(&live, &store_root().join("sober").join("__unmanaged__"))?;
            }
            move_dir(&target, &live)?;
            state.active_sober = Some(id);
            save_state(&state);
        }
        AppType::Vinegar => {
            let live = vinegar_live();
            let target = store_root().join("vinegar").join(&id);
            if !target.exists() {
                return Err(format!("No stored data for '{}'. Snapshot it first.", profile.name));
            }
            if let Some(active_id) = &state.active_vinegar {
                if active_id != &id && live.exists() {
                    move_dir(&live, &vinegar_store(active_id))?;
                }
            } else if live.exists() {
                move_dir(&live, &store_root().join("vinegar").join("__unmanaged__"))?;
            }
            move_dir(&target, &live)?;
            state.active_vinegar = Some(id);
            save_state(&state);
        }
        AppType::ZenBrowser => {} // Zen profiles are always "active" natively
    }
    Ok(())
}

/// Get current use_hyprctl setting
#[tauri::command]
fn get_use_hyprctl() -> bool {
    load_state().use_hyprctl
}

/// Toggle use_hyprctl setting
#[tauri::command]
fn set_use_hyprctl(val: bool) -> Result<(), String> {
    let mut state = load_state();
    state.use_hyprctl = val;
    save_state(&state);
    Ok(())
}

/// Activate a profile:
/// - Sober/Vinegar: swap dirs, update active id, launch flatpak
/// - Zen: just launch `zen -P "name"`
#[tauri::command]
fn launch_profile(id: String) -> Result<(), String> {
    let mut state = load_state();

    let profile = state.profiles.iter().find(|p| p.id == id).cloned()
        .ok_or_else(|| format!("profile {id} not found"))?;

    let use_hyprctl = state.use_hyprctl;

    match profile.app {
        AppType::Sober => {
            let live = sober_live();
            let target_store = store_root().join("sober").join(&id);

            if !target_store.exists() {
                return Err(format!("No stored data for Sober profile '{}'. Snapshot it first.", profile.name));
            }

            // Save currently-live dir back to its owner's store slot
            if let Some(active_id) = &state.active_sober {
                if active_id != &id && live.exists() {
                    let back = sober_store(active_id);
                    move_dir(&live, &back)?;
                }
            } else if live.exists() {
                // Unmanaged dir exists — move it out of the way
                let backup = store_root().join("sober").join("__unmanaged__");
                move_dir(&live, &backup)?;
            }

            move_dir(&target_store, &live)?;
            state.active_sober = Some(id.clone());
            save_state(&state);

            if use_hyprctl {
                Command::new("/run/current-system/sw/bin/hyprctl")
                    .args(["dispatch", "exec", "flatpak run org.vinegarhq.Sober"])
                    .spawn()
                    .map_err(|e| format!("launch sober via hyprctl: {e}"))?;
            } else {
                Command::new("/run/current-system/sw/bin/flatpak")
                    .args(["run", "org.vinegarhq.Sober"])
                    .spawn()
                    .map_err(|e| format!("launch sober: {e}"))?;
            }
        }

        AppType::Vinegar => {
            let live = vinegar_live();
            let target_store = store_root().join("vinegar").join(&id);

            if !target_store.exists() {
                return Err(format!("No stored data for Vinegar profile '{}'. Snapshot it first.", profile.name));
            }

            if let Some(active_id) = &state.active_vinegar {
                if active_id != &id && live.exists() {
                    let back = vinegar_store(active_id);
                    move_dir(&live, &back)?;
                }
            } else if live.exists() {
                let backup = store_root().join("vinegar").join("__unmanaged__");
                move_dir(&live, &backup)?;
            }

            move_dir(&target_store, &live)?;
            state.active_vinegar = Some(id.clone());
            save_state(&state);

            if use_hyprctl {
                Command::new("/run/current-system/sw/bin/hyprctl")
                    .args(["dispatch", "exec", "flatpak run org.vinegarhq.Vinegar"])
                    .spawn()
                    .map_err(|e| format!("launch vinegar via hyprctl: {e}"))?;
            } else {
                Command::new("/run/current-system/sw/bin/flatpak")
                    .args(["run", "org.vinegarhq.Vinegar"])
                    .spawn()
                    .map_err(|e| format!("launch vinegar: {e}"))?;
            }
        }

        AppType::ZenBrowser => {
            if use_hyprctl {
                let cmd = format!("/home/kris/.nix-profile/bin/zen-beta -P '{}'", profile.name.replace('\'', "'\\''"));
                Command::new("/run/current-system/sw/bin/hyprctl")
                    .args(["dispatch", "exec", &cmd])
                    .spawn()
                    .map_err(|e| format!("launch zen via hyprctl: {e}"))?;
            } else {
                Command::new("/home/kris/.nix-profile/bin/zen-beta")
                    .args(["-P", &profile.name])
                    .spawn()
                    .map_err(|e| format!("launch zen: {e}"))?;
            }
        }
    }

    Ok(())
}

// ── Tiny UUID v4 (no dep) ─────────────────────────────────────────────────────

fn uuid() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let t = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let a = t.as_nanos() as u64;
    let b = t.subsec_nanos() as u64;
    format!("{:08x}-{:04x}-4{:03x}-{:04x}-{:012x}",
        (a ^ 0xdeadbeef) as u32,
        (b >> 16) & 0xffff,
        (b >> 4) & 0xfff,
        0x8000u64 | ((b >> 2) & 0x3fff),
        a.wrapping_mul(0x9e3779b97f4a7c15) & 0xffffffffffff,
    )
}

// ── Entry point ───────────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            #[cfg(debug_assertions)]
            {
                use tauri::Manager;
                app.get_webview_window("main").unwrap().open_devtools();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_mullvad_status,
            get_profiles,
            save_profile,
            delete_profile,
            snapshot_sober,
            snapshot_vinegar,
            get_active_ids,
            switch_profile,
            launch_profile,
            get_use_hyprctl,
            set_use_hyprctl,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
