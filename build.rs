use std::process::Command;

fn main() {
    // Rebuild frontend when sources change
    println!("cargo:rerun-if-changed=frontend/src");
    println!("cargo:rerun-if-changed=frontend/index.html");
    println!("cargo:rerun-if-changed=frontend/package.json");
    println!("cargo:rerun-if-changed=frontend/vite.config.ts");
    println!("cargo:rerun-if-changed=frontend/tsconfig.json");

    let status = Command::new("bun")
        .args(["run", "build"])
        .current_dir("frontend")
        .status()
        .expect("failed to run bun run build — is bun installed?");

    if !status.success() {
        panic!("frontend build failed");
    }

    tauri_build::build()
}
