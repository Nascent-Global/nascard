{
  description = "Nascard — offline-first Anki-like flashcard app (Next.js + Tauri v2)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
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
          zlib
        ]);

        linuxBuildDeps = pkgs.lib.optionals pkgs.stdenv.isLinux (with pkgs; [
          pkg-config
          patchelf
        ]);
      in
      {
        devShells.default = pkgs.mkShell {
          nativeBuildInputs = with pkgs; [
            nodejs_22
            pnpm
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
            export WEBKIT_DISABLE_DMABUF_RENDERER=1
          '';
        };
      });
}
