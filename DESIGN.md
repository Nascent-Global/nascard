# Nascard design

Nascard is a quiet, dense desktop tool for daily study. It is built with [MUI](https://mui.com/material-ui/), whose behavior and accessibility we keep, but it should not look like a Material template. The theme in `lib/theme/theme.ts` is the source of truth; this file explains how to use it.

## Principles

1. **The card comes first.** During study, the card gets the space and everything else stays quiet.
2. **Yellow means "act here".** It marks the main action, the current place and progress, nothing else.
3. **Color carries meaning.** Red, amber, green and blue belong to ratings and card states.
4. **Keyboard and touch are equal.** Every action works with both.
5. **One main job per view.** Show what most people need every time. Put the rest one step away, in a menu or a `Disclosure`, and never drop a feature to save space.

## Colors

The light theme is "Warm paper", the dark theme "Dark graphite". Surfaces stay neutral: do not tint them with yellow.

| Role | Tailwind name | Light | Dark |
|---|---|---|---|
| Background | `background` | `#FAF9F6` | `#111113` |
| Card, dialog, menu, field | `card` | `#FFFFFF` | `#1C1C1F` |
| Sidebar, table header | `muted` | `#F2F1EB` | `#19191C` |
| Hover, tag, tonal button | `accent` | `#E9E7E0` | `#2A2A2F` |
| Current page or row | `selected` | `#FFF0B3` | `#3B3315` |
| Text | `foreground` | `#18181B` | `#F4F4F5` |
| Secondary text, icons | `muted-foreground` | `#65635D` | `#A9A9B2` |
| Divider, card border | `border` | `#E5E3DC` | `#2F2F35` |
| Field outline | `outline` | `#85827A` | `#74747E` |
| Charts | `chart`, `chart-neutral` | `#DDAA0C`, `#8A8C96` | `#E3B416`, `#80828D` |

### The yellow rule

Nascard Yellow is `#FFD21F`, always with Ink `#191919` on top. On paper it has a contrast of about 1.4:1, so **yellow is never text, an icon or an outline**. The progress bar is the one thin yellow shape, and a number always stands next to it.

- `brand` is for yellow fills: the one contained button of a view, the mobile Create button, progress.
- `selected` is the quiet yellow for the current place.
- `primary` is for text, icons, checkboxes and focus rings. It is near black in light mode and near white in dark mode.

### Logo and app icons

All artwork comes from the nasCard brand kit. Do not redraw, recolor or stretch it.

| Files | Use |
|---|---|
| `public/brand/` | Logos inside the app, through the `BrandLogo` component. It picks the light or dark version. |
| `public/favicon.ico`, `public/favicon.svg`, `public/apple-touch-icon.png`, `public/icons/` | Browser and installed web app |
| `src-tauri/app-icon/` | Sources for the desktop and mobile icons. The Android layers are padded so round launchers do not clip the mark. |
| `src-tauri/icons/` | Generated, never edited by hand: `bun run tauri icon src-tauri/app-icon/manifest.json` |

### Ratings and states

| Tailwind name | MUI color | Rating | Card state | Light | Dark |
|---|---|---|---|---|---|
| `again` | `error` | Again | Due, relearning, errors, destructive actions | `#B3261E` | `#FFB4AB` |
| `hard` | `warning` | Hard | Learning, stars, streak | `#8F4E00` | `#FFB870` |
| `good` | `success` | Good | Review | `#1E6B3A` | `#86D89B` |
| `easy` | `info` | Easy | New | `#1F5FA8` | `#A3C9FF` |

Use a 10% tint (16% on hover) behind text in the same color, for example `bg-good/10 text-good`. Never rely on color alone: pair it with a label, icon or number.

The Tailwind names are aliases defined in `app/globals.css`. Change values in the theme, not there. Do not use raw palette classes such as `bg-emerald-500`, or hex values in components.

## Type

Inter and Roboto Mono, bundled with the app so they work offline. Newsreader (`font-editorial`) is only for the heading of the session complete screen.

| Use | Variant | Size and weight |
|---|---|---|
| Page title | `h1` | 1.75rem, 600 |
| Section, dialog title | `h2`, `DialogTitle` | 1.25rem, 600 |
| Card, chart and session title | `h3` | 1rem, 600 |
| Flashcard | in `StudySession` | 1.125 to 1.75rem |
| Body | `body1`, `body2` | 1rem, 0.875rem |
| Labels and details | `text-xs` | 0.75rem |

- Use sentence case for titles, buttons and menu items.
- Use `tabular-nums` for counts, times and percentages.
- Use the mono font for code, typed answers and key hints.

## Shape, spacing and elevation

| Element | Radius |
|---|---|
| Buttons, fields, rating buttons, sidebar rows | 8px |
| Cards, dialogs, menus, study card, mobile Create button | 12px |
| Chips and tags | 6px |

- Spacing follows a 0.25rem grid. Use rem or Tailwind steps, not px: app zoom scales the root font size.
- Surfaces are separated by tone and a 1px divider. Only the mobile Create button, menus, dialogs and notifications cast a shadow.

## Motion

Use MUI's default transitions and short color fades. Do not animate card content or layout during study. `prefers-reduced-motion` is respected globally.

## Layout

| Width | Navigation | Browse |
|---|---|---|
| Below 640px | Top bar, bottom bar and a floating Create button | List; a tap opens the editor |
| 640px | 64px sidebar with icons | List |
| 1024px | 232px sidebar, collapsible with `[` | List and details |

- The shell in `components/AppShell.tsx` owns scrolling, so pages must not set viewport heights. Browse is the exception: its panels scroll on their own.
- The Library is at most 64rem wide, Statistics 72rem. Browse uses the full width.
- The sidebar is the only column on the left. Browse filters open in a drawer from the right at every width, and each active filter is a removable `Chip` above the list.
- The Library is the first page and lists every subject once. A row opens its subject; its Study button starts a session. Phones show one number instead of three, so the button fits.
- A subject has one header (name, today's count, Add card, Quiz, Study) and three sections as tabs: Files, Cards, Statistics. It opens on Files with a folder, otherwise on Cards. A topic uses the same page, without Files unless it has a folder of its own. Take the address from `subjectHref()`. All are at most 72rem wide, so nothing moves between them. An open file uses the full width and scrolls on its own.
- Cards and Statistics are the pages from the main menu with `rootDeckId`, not copies of them.
- A study session or quiz leads back to where it started. Use `useSessionExit()` for the link and its label.
- Folders only exist in the installed app. Check `canUseDirectories()` before showing anything about them.
- Study is a focus mode: it hides the shell at every width and has its own way back. Its content is at most 800px wide.
- Everything that adds content is in `CreateMenu`. Do not repeat those actions on pages, except in empty states.
- MUI and Tailwind share the same breakpoints: 640, 768, 1024 and 1280px.

### Flashcards

Short prompts are centered. Lists, tables, code and long text are left-aligned, both sides together; `readsBetterLeftAligned()` decides.

### Counts

New, Learning and Due are colored numbers, and the column header names them once. Do not repeat the words in each row. Due is red because it waits for the user; green would say it is done. A count of zero is gray.

## Components

| Need | Use |
|---|---|
| Main action, one per view | `<Button variant="contained">` |
| Secondary action | `<Button variant="tonal">` |
| Low emphasis, Cancel | `<Button>` |
| Destructive action | `color="error"` and `confirmAction()` |
| Confirmation | `confirmAction()` from `store/confirmStore.ts`, never `window.confirm` |
| Dialog | `AppDialog`, listed in `Dialogs.tsx`, which loads its code on demand |
| Occasional settings and details | `Disclosure` |
| Actions beyond the main one or two | An overflow `Menu`, at most about six items |
| Dropdown | `SelectField` |
| Rows in the sidebar, the filter drawer, folders | `RowList` with `rowClass()` |
| Today's counts, next subject | `useDeckOverview()` |
| Text input | `TextField` with a real `label` |
| PDF | `PdfViewer`. Pages stay white in dark mode, on an `accent` background |
| Card text | `MarkdownEditor`. It formats Markdown in place, so hide syntax rather than explain it |
| On/off setting | `Switch`; use `Checkbox` for selecting items |
| 2 to 5 exclusive options | `ToggleButtonGroup` |
| File upload | `FilePickerButton` |
| Static label, card state, key hint | `Tag`, `CardStateTag`, `Kbd` from `components/common.tsx` |
| App start | The page itself, already in the exported HTML. What depends on the device waits for `useIsHydrated()`, and `InitLayoutScript` applies saved sizes |
| Long or costly content below the first screen | `Later`, or `useDeferredValue` for a list, as in `Library.tsx` |
| Link to a page | `AppLink`, not `next/link`, which loads every page with a link in view |
| Loading page | A skeleton from `components/skeletons.tsx` that mirrors the page, never "Loading…" text |
| Empty or error page | `PageMessage` |
| Saving a file | `saveFile()` from `lib/io/saveFile.ts`, not a download link |
| Chart | `components/StatsCharts.tsx`, built on Bklit UI. Gold for what happened, gray for what is planned, rating colors only for states. Colors come from `CHART_COLORS` |
| End of a study session | `SessionComplete`: no card frame, its own paper tones in `app/globals.css`, one ink line illustration |
| Short feedback | `toast()` from the app store |
| Error inside a form | `<Alert severity="error">` |

Icons come from `@mui/icons-material`, in the outlined style where one exists. Import each from its own path, for example `@mui/icons-material/EditOutlined`.

When a menu item opens a dialog, close the menu first and open the dialog in `setTimeout(..., 0)`, as `SubjectMenu.tsx` does. Otherwise the menu takes the focus back from the dialog.

## Wording

Say what happened for the user, not how it works. Do not mention storage, databases or file internals (the location of a folder is the exception, in the options of its subject), and skip a message when the result is already visible.

Do not explain a screen under its title. Add helper text only when someone could get stuck without it, such as `::` when moving a topic.

A **subject** is what someone studies, a **topic** is a part of it, and a **folder** is where its files are. The code calls subjects and topics decks and connected folders directories, but the interface does not: "deck" is only for Anki files.

## Accessibility

- Text contrast is at least 4.5:1. Control outlines and icons are at least 3:1.
- Icon-only buttons need an `aria-label`.
- Keep focus visible. The theme draws a 2px `primary` ring on MUI controls.
- Controls that appear on hover must also appear on keyboard focus and on touch screens.
- Page shortcuts must ignore events where `isTypingTarget()` is true. It covers fields, menus and dialogs.
- `Enter` and `Space` belong to the focused control. Page shortcuts that use them must also check `isActivatable()`.
- When a step replaces the button that was just used, move focus to the next main action with `useFocusRecovery()`. If a second press there would commit an answer, focus the content instead, as `QuizSession.tsx` does.
- Browse only renders the rows in view. Move the focus with `focusRow()`, never by looking up a row yourself.
- Long lists and toolbars are one tab stop, and arrow keys move inside them. See `CardBrowser.tsx` and `MarkdownEditor.tsx`.
- Anything done by dragging needs a keyboard way too, like the boxes in `ImageOcclusionDialog.tsx` or the edge of `CardDetails.tsx`.
- List every shortcut in `AboutDialog.tsx`.
