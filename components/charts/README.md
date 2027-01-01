# Bklit UI charts

Copied from [Bklit UI](https://bklit.com) (MIT, see `LICENSE`) and unchanged except for one
import path. Use them through `components/StatsCharts.tsx`; do not edit them here.

To update, take the files from `https://bklit.com/r/<name>.json` (`bar-chart`, `y-axis`,
`heatmap-chart` and the items they depend on). Do not run the shadcn or Bklit installer: it adds
its own colors to `app/globals.css`. Ours map the `--chart-*` variables to the MUI theme.
