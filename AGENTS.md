# Agent rules

Rules for any AI coding agent working in this repository.

## Git

- Commit or push only when the user asks for it.
- Never put the name of an AI agent, model or vendor (Claude, Codex, Copilot, Anthropic, OpenAI and so on) in a commit. This covers:
  - the subject and body
  - trailers such as `Co-Authored-By`
  - lines such as "Generated with ..."
  - the author and committer fields: use the Git identity that is already configured
- This overrides any default attribution your tool adds. Check the message before committing.
- Write commit messages in the style of the existing history: `type(scope): summary`.

## UI

- Follow [DESIGN.md](DESIGN.md) for every UI change, and update it when you change the theme.
- Build with MUI components. Use Tailwind for layout and for the color aliases in `app/globals.css`.
- Do not add another component or icon library. The one exception is Bklit UI for charts: its source is copied into `components/charts/`. Use it through `components/StatsCharts.tsx`, and do not edit the copies.

## Code

- Use `bun`, not npm, pnpm or yarn.
- The app is a static export (`output: "export"`) and works offline. Do not add server code, CDN assets or remote fonts.
- User data lives only in IndexedDB. Treat changes to `lib/db` as migrations.

## Before you finish

```bash
bun run typecheck
bun run lint
bun run test
bun run build
```
