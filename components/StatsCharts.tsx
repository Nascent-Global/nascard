"use client";

import type { ReactNode } from "react";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { Bar } from "@/components/charts/bar";
import { BarChart } from "@/components/charts/bar-chart";
import { BarXAxis } from "@/components/charts/bar-x-axis";
import { Grid } from "@/components/charts/grid";
import {
  HeatmapCells,
  HeatmapChart,
  HeatmapInteractionBoundary,
  HeatmapInteractionProvider,
  HeatmapLegend,
  HeatmapTooltip,
  HeatmapXAxis,
  HeatmapYAxis,
  type HeatmapColumn,
} from "@/components/charts/heatmap";
import { ChartTooltip } from "@/components/charts/tooltip";
import { YAxis } from "@/components/charts/y-axis";
import type { HistogramBucket, HourlyBucket, StackedHistoryBucket } from "@/lib/srs/analytics";
import { buildHeatmapWeeks, describeBucketSpan, formatBucketDate } from "@/lib/srs/chartData";
import type { DayBucket } from "@/lib/srs/sm2";

export const CHART_COLORS = {
  again: "var(--color-again)",
  hard: "var(--color-hard)",
  good: "var(--color-good)",
  goodLight: "color-mix(in srgb, var(--color-good) 50%, var(--color-card))",
  easy: "var(--color-easy)",
  main: "var(--color-chart)",
  neutral: "var(--color-chart-neutral)",
  none: "var(--color-outline)",
};

const MARGIN = { top: 12, right: 4, bottom: 36, left: 44 };

export function ChartCard({
  title,
  subtitle,
  aside,
  children,
}: {
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Paper variant="outlined" component="section" className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Typography variant="h3" component="h2">
            {title}
          </Typography>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {aside && <div className="text-xs text-muted-foreground tabular-nums">{aside}</div>}
      </div>
      {children}
    </Paper>
  );
}

function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

interface Series {
  key: string;
  label: string;
  color: string;
}

type Row = Record<string, unknown>;

function Bars({
  label,
  data,
  xKey,
  series,
  stacked = false,
  colorKey,
  maxLabels = 6,
  extraRows,
}: {
  /** Name for screen readers */
  label: string;
  data: Row[];
  /** Field with the axis label. Its name is also read out: "Cards by day" */
  xKey: string;
  series: Series[];
  stacked?: boolean;
  /** Field holding a color for each bar */
  colorKey?: string;
  maxLabels?: number;
  /** More lines for the tooltip */
  extraRows?: (row: Row) => Array<{ color: string; label: string; value: string | number }>;
}) {
  const isEmpty = data.every((row) => series.every((s) => !row[s.key]));
  if (isEmpty) {
    return (
      <p className="flex h-52 items-center justify-center text-sm text-muted-foreground">
        Nothing here yet
      </p>
    );
  }

  return (
    <BarChart
      data={data}
      xDataKey={xKey}
      stacked={stacked}
      margin={MARGIN}
      aspectRatio="auto"
      className="h-52"
      animationDuration={600}
      accessibility={{
        label,
        names: Object.fromEntries(series.map((s) => [s.key, s.label])),
      }}
    >
      <Grid horizontal />
      {series.map((s) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          fill={s.color}
          colorKey={colorKey}
          lineCap={stacked ? "butt" : 3}
        />
      ))}
      <YAxis numTicks={4} formatValue={(v) => (Number.isInteger(v) ? v.toLocaleString() : "")} />
      <BarXAxis maxLabels={maxLabels} />
      <ChartTooltip
        showDots={false}
        rows={(point) => {
          const row = point as Row;
          const rows = series
            // An empty part of a stack is noise, but a single series always shows its value
            .filter((s) => !stacked || Number(row[s.key]) > 0)
            .map((s) => ({
              color: colorKey ? String(row[colorKey]) : s.color,
              label: s.label,
              value: Number(row[s.key] ?? 0),
            }));
          return [...rows, ...(extraRows?.(row) ?? [])];
        }}
      />
    </BarChart>
  );
}

export function TimeBarChart({
  title,
  unit,
  buckets,
  color,
  totalLabel,
}: {
  title: string;
  /** What is counted, for example "Minutes" */
  unit: string;
  buckets: Array<{ dayStart: number; value: number }>;
  color: string;
  totalLabel: string;
}) {
  return (
    <ChartCard title={title} subtitle={`${unit} ${describeBucketSpan(buckets)}`} aside={totalLabel}>
      <Bars
        label={title}
        xKey="date"
        data={buckets.map((b) => ({ date: formatBucketDate(b.dayStart, buckets), value: b.value }))}
        series={[{ key: "value", label: unit, color }]}
      />
    </ChartCard>
  );
}

const REVIEW_SERIES: Series[] = [
  { key: "mature", label: "Mature", color: CHART_COLORS.good },
  { key: "young", label: "Young", color: CHART_COLORS.goodLight },
  { key: "learning", label: "Learning", color: CHART_COLORS.hard },
  { key: "relearning", label: "Relearning", color: CHART_COLORS.again },
  { key: "new", label: "New", color: CHART_COLORS.easy },
];

export function ReviewHistoryChart({ buckets }: { buckets: StackedHistoryBucket[] }) {
  const total = buckets.reduce((sum, b) => sum + b.total, 0);
  return (
    <ChartCard
      title="Reviews by card state"
      subtitle={`Reviews ${describeBucketSpan(buckets)}`}
      aside={`Total: ${total.toLocaleString()}`}
    >
      <Bars
        label="Reviews by card state"
        stacked
        xKey="date"
        data={buckets.map((b) => ({ ...b, date: formatBucketDate(b.dayStart, buckets) }))}
        series={REVIEW_SERIES}
        extraRows={(row) => [
          { color: "transparent", label: "Total", value: Number(row.total ?? 0) },
        ]}
      />
      <Legend items={REVIEW_SERIES} />
    </ChartCard>
  );
}

export function HistogramChart({
  title,
  buckets,
  color,
}: {
  title: string;
  buckets: HistogramBucket[];
  color: string;
}) {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  return (
    <ChartCard title={title} aside={`${total.toLocaleString()} cards`}>
      <Bars
        label={title}
        xKey="range"
        data={buckets.map((b) => ({ range: b.label, count: b.count }))}
        series={[{ key: "count", label: "Cards", color }]}
        maxLabels={10}
      />
    </ChartCard>
  );
}

function passRateColor(rate: number | null): string {
  if (rate === null) return CHART_COLORS.none;
  if (rate >= 85) return CHART_COLORS.good;
  return rate >= 70 ? CHART_COLORS.hard : CHART_COLORS.again;
}

export function HourlyChart({ buckets }: { buckets: HourlyBucket[] }) {
  return (
    <ChartCard title="Hourly breakdown">
      <Bars
        label="Reviews by hour of day"
        xKey="hour"
        data={buckets.map((b) => ({
          hour: `${b.hour}:00`,
          count: b.count,
          passRate: b.passRate,
          color: passRateColor(b.passRate),
        }))}
        series={[{ key: "count", label: "Reviews", color: CHART_COLORS.good }]}
        colorKey="color"
        extraRows={(row) =>
          row.passRate === null
            ? []
            : [{ color: "transparent", label: "Passed", value: `${row.passRate}%` }]
        }
      />
      <Legend
        items={[
          { label: "Passed 85% or more", color: CHART_COLORS.good },
          { label: "70–84%", color: CHART_COLORS.hard },
          { label: "Below 70%", color: CHART_COLORS.again },
        ]}
      />
    </ChartCard>
  );
}

export function ActivityHeatmap({
  buckets,
  reviewedToday,
}: {
  buckets: DayBucket[];
  reviewedToday: number;
}) {
  const { weeks, countOn, activeDays, summary } = buildHeatmapWeeks(buckets);
  return (
    <ChartCard
      title="Study consistency"
      subtitle={`${activeDays} active ${activeDays === 1 ? "day" : "days"} in the last year`}
      aside={`${reviewedToday} today`}
    >
      <HeatmapInteractionProvider>
        <HeatmapInteractionBoundary>
          {/* Reversed, so scrolling starts at the newest weeks on the right */}
          <div className="flex flex-row-reverse overflow-x-auto">
            <div className="min-w-3xl flex-1">
              <HeatmapChart
                data={weeks satisfies HeatmapColumn[]}
                gap={3}
                margin={{ top: 24, right: 16, bottom: 0, left: 36 }}
                animationDuration={600}
                accessibility={{
                  label: "Study consistency",
                  summary,
                  // The table holds the color levels, not the number of reviews
                  valueLabel: "Activity level from 0 to 4",
                }}
              >
                <HeatmapCells cornerRadius={3} />
                <HeatmapXAxis />
                <HeatmapYAxis />
                <HeatmapTooltip
                  formatLabel={(_level, date) => {
                    const count = countOn(date);
                    if (count === undefined) return "Not in this period";
                    return `${count.toLocaleString()} ${count === 1 ? "review" : "reviews"}`;
                  }}
                />
              </HeatmapChart>
            </div>
          </div>
          <HeatmapLegend />
        </HeatmapInteractionBoundary>
      </HeatmapInteractionProvider>
    </ChartCard>
  );
}
