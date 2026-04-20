{
  description = "Kris's Universal Profile Manager";

  inputs = {
    nixpkgs.url      = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url  = "github:numtide/flake-utils";
    rust-overlay.url = "github:oxalica/rust-overlay";
    rust-overlay.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs = { self, nixpkgs, flake-utils, rust-overlay }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        overlays = [ (import rust-overlay) ];
        pkgs = import nixpkgs { inherit system overlays; };

        # Stable Rust with the wasm32 target included (useful for Tauri plugins later)
        rust = pkgs.rust-bin.stable.latest.default.override {
          extensions = [ "rust-src" "rust-analyzer" ];
        };

        # Native build dependencies required by Tauri / WebKitGTK
        nativeBuildDeps = with pkgs; [
          pkg-config
          wrapGAppsHook3
        ];

        # Runtime / link-time libraries
        buildDeps = with pkgs; [
          webkitgtk_4_1
          gtk3
          libayatana-appindicator
          openssl
          libsoup_3
          glib
          cairo
          pango
          atk
          gdk-pixbuf
          librsvg
          # GStreamer — required by WebKitGTK media pipeline
          gst_all_1.gstreamer
          gst_all_1.gst-plugins-base
          gst_all_1.gst-plugins-good
          gst_all_1.gst-plugins-bad
          gst_all_1.gst-libav
        ];

        # Full dev environment extras
        devDeps = with pkgs; [
          bun
          cargo-tauri
          cargo-watch
        ];

      in {
        # ── installable package ────────────────────────────────────────────
        packages.default = pkgs.rustPlatform.buildRustPackage {
          pname   = "profile-manager";
          version = "0.1.0";
          src     = ./.;
          cargoLock.lockFile = ./Cargo.lock;

          nativeBuildInputs = nativeBuildDeps ++ [ rust ];
          buildInputs       = buildDeps;

          # Tauri's build script needs this
          GDK_BACKEND   = "x11,wayland";
          WEBKIT_DISABLE_COMPOSITING_MODE = "1";


          meta = with pkgs.lib; {
            description  = "ProfileManager desktop application";
            license      = licenses.mit;
            maintainers  = [];
            platforms    = platforms.linux ++ platforms.darwin;
          };
        };

        # ── dev shell ──────────────────────────────────────────────────────
        devShells.default = pkgs.mkShell {
          nativeBuildInputs = nativeBuildDeps;
          buildInputs       = buildDeps ++ [ rust ] ++ devDeps;

          shellHook = ''
            export PKG_CONFIG_PATH="${pkgs.openssl.dev}/lib/pkgconfig:$PKG_CONFIG_PATH"
            export WEBKIT_DISABLE_COMPOSITING_MODE=1
            echo "Tauri dev shell ready (bun $(bun --version)). Run: cargo tauri dev"
          '';
        };
      }
    );
}
