# Nascard design

Nascard uses Material Design 3 ideas on top of [MUI](https://mui.com/material-ui/). The theme in `lib/theme/theme.ts` is the source of truth; this file explains how to use it.

## Principles

1. **The card comes first.** During study, the card gets the space and everything else stays quiet.
2. **Yellow means "act here".** It marks the main action and the current place, nothing else.
3. **Color carries meaning.** Red, amber, green and blue belong to ratings and card states.
4. **Keyboard and touch are equal.** Every action works with both.
5. **One main job per view.** Show what most people need every time. Put the rest one step away, in a menu or a `Disclosure`, and never drop a feature to save space.

## Brand colors

| Name | Hex | Use |
|---|---|---|
| Nascard Yellow | `#FFD21A` | Fills: main button, FAB, current navigation item, selected toggle |
| Primary Ink | `#25231F` | Text and icons in light mode, and anything on yellow |
| Warm Ivory | `#FAF8F2` | Light background, dark mode text |
| Dark Background | `#181818` | Dark background |

### The yellow rule

Yellow on ivory has a contrast of 1.37:1, so in light mode **yellow is never text, an icon, an outline or a thin line**. Ink on yellow has 10.8:1.

The theme enforces this with two roles:

- `primary` is for text, icons, outlines, indicators and focus rings. It is Ink in light mode and yellow in dark mode. MUI components use it by default, so they are safe as they come.
- `brand` is for yellow fills, always with `brand.contrastText` (Ink) on top. The contained primary button and the FAB already use it.

### Logo and app icons

All artwork comes from the nasCard brand kit. Do not redraw, recolor or stretch it.

| Files | Use |
|---|---|
| `public/brand/` | Logos inside the app, through the `BrandLogo` component. It picks the light or dark version. |
| `public/favicon.ico`, `public/favicon.svg`, `public/apple-touch-icon.png`, `public/icons/` | Browser and installed web app |
| `src-tauri/app-icon/` | Sources for the desktop and mobile icons. The Android layers are padded so round launchers do not clip the mark. |
| `src-tauri/icons/` | Generated, never edited by hand: `bun run tauri icon src-tauri/app-icon/manifest.json` |

## Color roles

| Role | Tailwind name | Light | Dark |
|---|---|---|---|
| Background | `background` | `#FAF8F2` | `#181818` |
| Card, dialog, menu | `card` | `#FFFEFB` | `#212120` |
| Container: navigation, grouped content | `muted` | `#F3F0E6` | `#282826` |
| High container: hover, selected row, tag | `accent` | `#EBE7DA` | `#323230` |
| Text | `foreground` | `#25231F` | `#FAF8F2` |
| Secondary text | `muted-foreground` | `#625E54` | `#CBC6BA` |
| Divider | `border` | `#DDD8C9` | `#3B3A37` |
| Control outline | `outline` | `#7B776C` | `#969083` |

### Ratings and states

| Tailwind name | MUI color | Rating | Card state | Light | Dark |
|---|---|---|---|---|---|
| `again` | `error` | Again | Relearning in charts, errors, destructive actions | `#B3261E` | `#FFB4AB` |
| `hard` | `warning` | Hard | Learning, stars, streak | `#8F4E00` | `#FFB870` |
| `good` | `success` | Good | Review, due | `#1E6B3A` | `#86D89B` |
| `easy` | `info` | Easy | New | `#1F5FA8` | `#A3C9FF` |

Use a 10% tint (16% on hover) behind text in the same color, for example `bg-good/10 text-good`. Never rely on color alone: pair it with a label, icon or number.

The Tailwind names are aliases defined in `app/globals.css`. Change values in the theme, not there. Do not use raw palette classes such as `bg-emerald-500`, or hex values in components.

## Type

Roboto and Roboto Mono, bundled with the app so they work offline.

| Use | Variant | Size and weight |
|---|---|---|
| Page title | `h1` | 1.75rem, 500 |
| Session title, dialog title | `h2`, `DialogTitle` | about 1.25 to 1.375rem, 500 |
| Section title | `h3` | 1rem, 500 |
| Body | `body1`, `body2` | 1rem, 0.875rem |
| Labels and details | `text-xs` | 0.75rem |

- Use sentence case for titles, buttons and menu items.
- Use `tabular-nums` for counts, times and percentages.
- Use the mono font for code, typed answers and key hints.

## Shape, spacing and elevation

| Element | Radius |
|---|---|
| Buttons, search bar, toggles, navigation indicator | Pill |
| Dialogs | 28px |
| Study card, rating buttons, FAB | 16px |
| Cards, menus, grouped content | 12px |
| Text fields, chips | 8px |

- Spacing follows a 0.5rem grid. Use rem or Tailwind steps, not px: app zoom scales the root font size.
- Surfaces are separated by tone and a 1px divider. Only the FAB, menus, dialogs and notifications cast a shadow.

## Motion

Use MUI's default transitions and short color fades. Do not animate card content or layout during study. `prefers-reduced-motion` is respected globally.

## Layout

| Width | Navigation |
|---|---|
| Below 640px | Bottom bar and a floating Add button |
| 640px and up | Navigation rail on the left with the Add button on top |

Study is a focus mode: it hides the top bar and navigation at every width and has its own way back.

The top bar holds the logo, search (command palette), profile and the overflow menu. MUI and Tailwind share the same breakpoints: 640, 768, 1024 and 1280px. The shell in `components/AppShell.tsx` owns scrolling, so pages must not set viewport heights.

## Components

| Need | Use |
|---|---|
| Main action, one per view | `<Button variant="contained">` |
| Secondary action | `<Button variant="tonal">` |
| Low emphasis, Cancel | `<Button>` |
| Destructive action | `color="error"` and `confirmAction()` |
| Confirmation | `confirmAction()` from `store/confirmStore.ts`, never `window.confirm` |
| Dialog | `AppDialog` |
| Occasional settings and details | `Disclosure` |
| Actions beyond the main one or two | An overflow `Menu`, at most about six items |
| Dropdown | `SelectField` |
| Text input | `TextField` with a real `label` |
| Card text | `MarkdownEditor`. It formats Markdown in place, so hide syntax rather than explain it |
| On/off setting | `Switch`; use `Checkbox` for selecting items |
| 2 to 5 exclusive views | `ToggleButtonGroup` |
| File upload | `FilePickerButton` |
| Static label, card state, key hint | `Tag`, `CardStateTag`, `Kbd` from `components/common.tsx` |
| App start | `SplashScreen`: the logo, no text |
| Loading page | A skeleton from `components/skeletons.tsx` that mirrors the page, never "Loading…" text |
| Empty or error page | `PageMessage` |
| Saving a file | `saveFile()` from `lib/io/saveFile.ts`, not a download link |
| Chart | `components/StatsCharts.tsx`, built on Bklit UI. Colors come from `CHART_COLORS`; never use the library defaults |
| Short feedback | `toast()` from the app store |
| Error inside a form | `<Alert severity="error">` |

Icons come from `@mui/icons-material`, in the outlined style where one exists. Import each from its own path, for example `@mui/icons-material/EditOutlined`.

When a menu item opens a dialog, close the menu first and open the dialog in `setTimeout(..., 0)`, as `Deck.tsx` does. Otherwise the menu takes the focus back from the dialog.

## Wording

Say what happened for the user, not how it works. Do not mention storage, databases or file internals, and skip a message when the result is already visible.

## Accessibility

- Text contrast is at least 4.5:1. Control outlines and icons are at least 3:1.
- Icon-only buttons need an `aria-label`.
- Keep focus visible. The theme draws a 2px `primary` ring on MUI controls.
- Controls that appear on hover must also appear on keyboard focus and on touch screens.
- Page shortcuts must ignore events where `isTypingTarget()` is true. It covers fields, menus and dialogs.
- `Enter` and `Space` belong to the focused control. Page shortcuts that use them must also check `isActivatable()`.
- When a step replaces the button that was just used, move focus to the next main action with `useFocusRecovery()`.
- Long lists and toolbars are one tab stop, and arrow keys move inside them. See `CardBrowser.tsx` and `MarkdownEditor.tsx`.
- Anything done by dragging needs a keyboard way too, like the boxes in `ImageOcclusionDialog.tsx`.
- List every shortcut in `AboutDialog.tsx`.
