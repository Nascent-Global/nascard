# Nascard

An offline-first, Anki-inspired flashcard app built with Next.js 15, React 19, Material UI, Tailwind CSS v4, Dexie.js (IndexedDB), FSRS/SM-2 spaced repetition, Markdown, KaTeX, and Tauri v2.

## Features

- **Browser-only & Offline-first**: All profiles, subjects, cards, media, and review history live in IndexedDB (`nascard-db`) — no server database required.
- **FSRS v4.5 (default) & SM-2 Spaced Repetition**: Configurable desired retention, interval fuzz, sibling burying, leech detection/auto-suspend, undo (`Ctrl+Z`), and review logging.
- **Rich Cards & Study Modes**: Markdown + GFM tables + syntax-highlighted code + KaTeX math, Cloze deletions, Basic + Reverse cards, Type-in-the-answer diff, Image Occlusion, offline audio/TTS, Custom Study/Cram + saved presets, and Multiple-Choice Quiz mode.
- **Card Browser & Analytics**: Full-text search, keyboard navigation (`j`/`k`/`Enter`/`x`/`s`/`/`), live side-pane preview, bulk actions, and Anki-parity `/stats` dashboard with time-range toggle, 16-week heatmap, stacked history, true retention, hourly breakdown, and FSRS/SM-2 histograms.
- **Import / Export & Sharing**: Single-subject `.nascard.json` export/import & compressed URL-hash share links (`/import#...`), Anki `.apkg` import & export (local `sql.js` WASM), CSV/TSV, and full backup/restore including images and audio.
- **Library**: Everything you study is a subject, with its cards, topics and statistics in one place. In the installed app, a subject can also have a folder: connect course folders from anywhere on your device, and pin a syllabus. PDFs, images, code and Markdown open inside the app. The cards and progress are also saved to `nascard.sqlite` in the folder, so they come along when you copy or sync it to another device. Nascard never changes any other file.
- **Multi-Platform**: Works as an installable PWA and wraps into a lightweight native WebView app via **Tauri v2** (desktop & mobile).

## Getting Started

```bash
bun install
bun run dev
```

`dev` and `build` first copy PDF.js into `public/pdfjs/`, which is not in Git.

Open [http://localhost:3000](http://localhost:3000). On first launch, a **Default** profile is created automatically. Create a subject or import cards to get started. Press `?` for all keyboard shortcuts.

## Scripts

```bash
bun run dev          # Start dev server (Turbopack)
bun run build        # Build static export (out/)
bun run start        # Run production server
bun run lint         # Run ESLint
bun run test         # Run Vitest unit tests
bun run typecheck    # Run TypeScript check
bun run tauri:dev    # Launch Tauri desktop dev window
bun run tauri:build  # Build Tauri desktop bundles
```

For Android, with [Nix](https://nixos.org) (using this shell accepts the [Android SDK licence](https://developer.android.com/studio/terms)):

```bash
nix develop .#android -c bun run tauri android build --apk --debug --target aarch64
```

Stop `dev` before any build: both write to `.next`.

## Releasing

1. Set `version` in `package.json`. The apps read it from there.
2. Commit, then push a tag with the same version, such as `v0.1.0`.

GitHub Actions builds the Linux, Windows, macOS and Android apps and adds them to a draft release. Check the draft, then publish it.

The Android app is signed with a key that is not in this repository. The workflow reads it from two secrets: `ANDROID_KEYSTORE` (the key file, as base64) and `ANDROID_KEYSTORE_PASSWORD`. Keep a copy of both. Android only installs an update that is signed with the same key, so a lost key means that people have to uninstall the app, which deletes their cards. To create the key:

```bash
keytool -genkeypair -keystore ~/nascard.jks -storetype PKCS12 -alias nascard -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Nascard"
base64 -w0 ~/nascard.jks | gh secret set ANDROID_KEYSTORE
gh secret set ANDROID_KEYSTORE_PASSWORD
```

## Contributing

- [DESIGN.md](DESIGN.md) describes the Material theme, color roles and component rules.
- [AGENTS.md](AGENTS.md) holds the rules for AI coding agents.
