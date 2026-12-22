# Nascard

An offline-first, Anki-inspired flashcard app built with Next.js 15, React 19, Tailwind CSS v4, Dexie.js (IndexedDB), SM-2 spaced repetition, Markdown, and KaTeX.

## Features

- **Browser-only & Offline-first**: All profiles, decks, cards, and review history live in IndexedDB (`nascard-db`) — no server database required.
- **SM-2 Spaced Repetition**: New, learning, review, and relearning states with learning steps (`1m`, `10m`), interval previews, daily limits, study day rollover, lapse recovery, and undo (`Ctrl+Z`).
- **Markdown + Math Editor**: Lightweight offline editor with Write / Split / Preview modes, GFM tables, syntax-highlighted code blocks, and KaTeX math (`$...$` / `$$...$$`).
- **Card Browser**: Full-text search, deck/state/tag filtering, sortable columns, inline star toggle, and bulk move/suspend/reset/delete actions.
- **Statistics**: Today's reviews, current/longest streak, 30-day retention rate, 14-day review history, 14-day due forecast, and card maturity breakdown.
- **Import / Export & Backups**: Versioned full JSON backup & restore (merge or replace) plus CSV/TSV deck import with delimiter detection & column mapping.
- **Themes & Shortcuts**: Light / Dark / System themes, zoom controls, fullscreen mode, and Anki-style study keyboard shortcuts (`Space`, `1`–`4`, `E`, `S`, `*`, `Ctrl+Z`, `A`).

## Getting Started

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). On first launch, a **Default** profile is created automatically — click **Load Sample Deck** to try out Markdown, code, and math cards right away.

## Scripts

```bash
pnpm dev        # Start dev server (Turbopack)
pnpm build      # Build production bundle
pnpm start      # Run production server
pnpm test       # Run Vitest unit tests (SM-2, CSV/TSV, backup validation)
pnpm typecheck  # Run TypeScript check
```
