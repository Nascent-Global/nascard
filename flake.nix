{
  description = "Nascard — offline-first Anki-like flashcard app (Next.js + Tauri v2)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    # Only for the Android shell: Rust in nixpkgs has no Android targets
    rust-overlay = {
      url = "github:oxalica/rust-overlay";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs = { self, nixpkgs, flake-utils, rust-overlay }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};

        linuxLibs = pkgs.lib.optionals pkgs.stdenv.isLinux (with pkgs; [
          atk
          cairo
          dbus
          gdk-pixbuf
          glib
          gtk3
          libappindicator-gtk3
          librsvg
          libsoup_3
          openssl
          pango
          webkitgtk_4_1
          xz
          zlib
        ]);

        linuxBuildDeps = pkgs.lib.optionals pkgs.stdenv.isLinux (with pkgs; [
          pkg-config
          patchelf
        ]);

        # Using this shell means accepting the Android SDK licence:
        # https://developer.android.com/studio/terms
        androidPkgs = import nixpkgs {
          inherit system;
          overlays = [ rust-overlay.overlays.default ];
          config = {
            allowUnfree = true;
            android_sdk.accept_license = true;
          };
        };
        androidBuildTools = "36.0.0";
        androidNdk = "28.2.13676358";
        android = androidPkgs.androidenv.composeAndroidPackages {
          platformVersions = [ "36" "37.0" ];
          buildToolsVersions = [ androidBuildTools ];
          includeNDK = true;
          ndkVersions = [ androidNdk ];
          includeEmulator = false;
          includeSystemImages = false;
        };
      in
      {
        devShells.default = pkgs.mkShell {
          nativeBuildInputs = with pkgs; [
            bun
            rustc
            cargo
            rustfmt
            clippy
            rust-analyzer
          ] ++ linuxBuildDeps;

          buildInputs = linuxLibs;

          shellHook = pkgs.lib.optionalString pkgs.stdenv.isLinux ''
            export LD_LIBRARY_PATH="${pkgs.lib.makeLibraryPath linuxLibs}:$LD_LIBRARY_PATH"
            export XDG_DATA_DIRS="${pkgs.gtk3}/share/gsettings-schemas/${pkgs.gtk3.name}:${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}:$XDG_DATA_DIRS"
          '';
        };

        # nix develop .#android -c bun run tauri android build --apk --debug --target aarch64
        devShells.android = androidPkgs.mkShell rec {
          nativeBuildInputs = [
            androidPkgs.bun
            androidPkgs.jdk17
            android.androidsdk
            (androidPkgs.rust-bin.stable.latest.minimal.override {
              targets = [ "aarch64-linux-android" "x86_64-linux-android" ];
            })
          ];
          JAVA_HOME = androidPkgs.jdk17.home;
          ANDROID_HOME = "${android.androidsdk}/libexec/android-sdk";
          NDK_HOME = "${ANDROID_HOME}/ndk/${androidNdk}";
          # For the Tauri command line
          LD_LIBRARY_PATH = androidPkgs.lib.makeLibraryPath (with androidPkgs; [ bzip2 stdenv.cc.cc xz zlib ]);
          # The aapt2 that Gradle downloads does not run on NixOS
          GRADLE_OPTS = "-Dorg.gradle.project.android.aapt2FromMavenOverride=${ANDROID_HOME}/build-tools/${androidBuildTools}/aapt2";
        };
      });
}
