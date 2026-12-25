"use client";

import { useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Flame } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { db } from "@/lib/db/database";
import { computeStatistics, type DayBucket } from "@/lib/srs/sm2";
import {
  computeAnkiAnalytics,
  type HistogramBucket,
  type HourlyBucket,
  type StackedHistoryBucket,
  type StatsRange,
  type TimeSeriesBucket,
} from "@/lib/srs/analytics";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

const RANGE_OPTIONS: Array<{ value: StatsRange; label: string }> = [
  { value: "14d", label: "14d" },
  { value: "30d", label: "1m" },
  { value: "90d", label: "3m" },
  { value: "365d", label: "1y" },
  { value: "all", label: "All" },
];

function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`;
}

function BarChart({
  title,
  subtitle,
  buckets,
  barClassName,
  totalLabel,
}: {
  title: string;
  subtitle: string;
  buckets: Array<{ label: string; value: number }>;
  barClassName: string;
  totalLabel: string;
}) {
  const max = Math.max(1, ...buckets.map((b) => b.value));
  const labelStride = Math.max(1, Math.ceil(buckets.length / 8));

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {totalLabel}
        </span>
      </div>

      <div className="flex h-36 items-end gap-[3px] pt-2">
        {buckets.map((b, i) => {
          const pct = b.value > 0 ? Math.max(5, Math.round((b.value / max) * 100)) : 0;
          return (
            <div
              key={`${b.label}-${i}`}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1 min-w-0"
              title={`${b.label}: ${b.value}`}
            >
              <div className="flex w-full flex-1 items-end">
                <div
                  className={cn(
                    "w-full rounded-t-[2px] transition-all",
                    b.value > 0 ? barClassName : "h-[2px] bg-muted"
                  )}
                  style={b.value > 0 ? { height: `${pct}%` } : undefined}
                />
              </div>
              <span className="h-3 w-full truncate text-center text-[9px] text-muted-foreground">
                {i % labelStride === 0 ? b.label : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StackedReviewChart({ buckets }: { buckets: StackedHistoryBucket[] }) {
  const max = Math.max(1, ...buckets.map((b) => b.total));
  const total = buckets.reduce((sum, b) => sum + b.total, 0);
  const labelStride = Math.max(1, Math.ceil(buckets.length / 8));

  const legend = [
    { key: "new" as const, label: "New", color: "bg-blue-500" },
    { key: "learning" as const, label: "Learning", color: "bg-amber-500" },
    { key: "relearning" as const, label: "Relearn", color: "bg-orange-500" },
    { key: "young" as const, label: "Young", color: "bg-emerald-400" },
    { key: "mature" as const, label: "Mature", color: "bg-emerald-700" },
  ];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Review History (Stacked)</h2>
          <p className="text-xs text-muted-foreground">
            Reviews broken down by card state before answering
          </p>
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          Total: {total}
        </span>
      </div>

      <div className="flex h-40 items-end gap-[3px] pt-2">
        {buckets.map((b, i) => {
          const totalPct = b.total > 0 ? Math.max(6, Math.round((b.total / max) * 100)) : 0;
          const tip = `${b.label} (${b.total}): New ${b.new}, Learn ${b.learning}, Relearn ${b.relearning}, Young ${b.young}, Mature ${b.mature}`;
          return (
            <div
              key={`${b.label}-${i}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1 min-w-0"
              title={tip}
            >
              <div className="flex w-full flex-1 items-end">
                {b.total > 0 ? (
                  <div
                    className="flex w-full flex-col-reverse overflow-hidden rounded-t-[2px]"
                    style={{ height: `${totalPct}%` }}
                  >
                    {legend.map((seg) => {
                      const val = b[seg.key];
                      if (val <= 0) return null;
                      return (
                        <div
                          key={seg.key}
                          className={seg.color}
                          style={{ height: `${(val / b.total) * 100}%` }}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="h-[2px] w-full bg-muted" />
                )}
              </div>
              <span className="h-3 w-full truncate text-center text-[9px] text-muted-foreground">
                {i % labelStride === 0 ? b.label : ""}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {legend.map((l) => (
          <div key={l.key} className="flex items-center gap-1.5">
            <span className={`inline-block size-2.5 rounded-sm ${l.color}`} />
            <span>{l.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function HistogramCard({
  title,
  subtitle,
  buckets,
  barClassName,
}: {
  title: string;
  subtitle: string;
  buckets: HistogramBucket[];
  barClassName: string;
}) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{total} cards</span>
      </div>

      {total === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">No data yet.</p>
      ) : (
        <div className="flex h-36 items-end gap-1.5 pt-2">
          {buckets.map((b) => {
            const pct = b.count > 0 ? Math.max(6, Math.round((b.count / max) * 100)) : 0;
            return (
              <div
                key={b.label}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1 min-w-0"
                title={`${b.label}: ${b.count}`}
              >
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {b.count > 0 ? b.count : ""}
                </span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={cn(
                      "w-full rounded-t-sm",
                      b.count > 0 ? barClassName : "h-[2px] bg-muted"
                    )}
                    style={b.count > 0 ? { height: `${pct}%` } : undefined}
                  />
                </div>
                <span className="w-full truncate text-center text-[9px] text-muted-foreground">
                  {b.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HourlyBreakdownChart({ buckets }: { buckets: HourlyBucket[] }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Hourly Breakdown</h2>
          <p className="text-xs text-muted-foreground">
            Review count &amp; recall rate by hour of day (hover for %)
          </p>
        </div>
      </div>

      <div className="flex h-36 items-end gap-[3px] pt-2">
        {buckets.map((b) => {
          const pct = b.count > 0 ? Math.max(8, Math.round((b.count / max) * 100)) : 0;
          const color =
            b.passRate === null
              ? "bg-muted"
              : b.passRate >= 85
                ? "bg-emerald-500"
                : b.passRate >= 70
                  ? "bg-amber-500"
                  : "bg-red-500";
          return (
            <div
              key={b.hour}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1 min-w-0"
              title={`${b.hour}:00 — ${b.count} review(s)${b.passRate !== null ? `, ${b.passRate}% passed` : ""}`}
            >
              <div className="flex w-full flex-1 items-end">
                <div
                  className={cn("w-full rounded-t-[2px]", b.count > 0 ? color : "h-[2px] bg-muted")}
                  style={b.count > 0 ? { height: `${pct}%` } : undefined}
                />
              </div>
              <span className="h-3 w-full text-center text-[9px] text-muted-foreground">
                {b.hour % 4 === 0 ? `${b.hour}h` : ""}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-emerald-500" /> ≥85% pass
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-amber-500" /> 70–84% pass
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-red-500" /> &lt;70% pass
        </span>
      </div>
    </div>
  );
}

function StudyHeatmap({ buckets }: { buckets: DayBucket[] }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));

  const levelClass = (count: number) => {
    if (count <= 0) return "bg-muted";
    const ratio = count / max;
    if (ratio < 0.25) return "bg-emerald-500/30";
    if (ratio < 0.5) return "bg-emerald-500/55";
    if (ratio < 0.8) return "bg-emerald-500/80";
    return "bg-emerald-500";
  };

  const weeks: DayBucket[][] = [];
  for (let i = 0; i < buckets.length; i += 7) {
    weeks.push(buckets.slice(i, i + 7));
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Study Activity Heatmap</h2>
          <p className="text-xs text-muted-foreground">
            Last 16 weeks ({buckets.filter((b) => b.count > 0).length} active days)
          </p>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <span>Less</span>
          <span className="size-2.5 rounded-[2px] bg-muted" />
          <span className="size-2.5 rounded-[2px] bg-emerald-500/30" />
          <span className="size-2.5 rounded-[2px] bg-emerald-500/55" />
          <span className="size-2.5 rounded-[2px] bg-emerald-500/80" />
          <span className="size-2.5 rounded-[2px] bg-emerald-500" />
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {week.map((day) => (
                <div
                  key={day.label}
                  title={`${day.label}: ${day.count} review${day.count === 1 ? "" : "s"}`}
                  className={cn(
                    "size-3.5 rounded-[3px] transition-colors sm:size-4",
                    levelClass(day.count)
                  )}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function StatsDashboard() {
  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const [deckFilter, setDeckFilter] = useState("all");
  const [range, setRange] = useState<StatsRange>("30d");

  const data = useLiveQuery(async () => {
    if (!profile) return null;
    const [cards, reviews, profileDecks] =
      deckFilter === "all"
        ? await Promise.all([
            db.cards.where("profileId").equals(profile.id).toArray(),
            db.reviews.where("profileId").equals(profile.id).toArray(),
            db.decks.where("profileId").equals(profile.id).toArray(),
          ])
        : await Promise.all([
            db.cards.where("deckId").equals(deckFilter).toArray(),
            db.reviews.where("deckId").equals(deckFilter).toArray(),
            db.decks.where("id").equals(deckFilter).toArray(),
          ]);
    const now = Date.now();
    return {
      stats: computeStatistics(reviews, cards, profile.dayRolloverHour, now, profileDecks),
      analytics: computeAnkiAnalytics(reviews, cards, range, profile.dayRolloverHour, now),
    };
  }, [profile, deckFilter, range]);

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading statistics…
      </div>
    );
  }

  const { stats, analytics } = data;

  const maturityItems = [
    { label: "New", count: stats.maturity.new, color: "bg-blue-500" },
    { label: "Learning", count: stats.maturity.learning, color: "bg-amber-500" },
    { label: "Young (<21d)", count: stats.maturity.young, color: "bg-emerald-400" },
    { label: "Mature (≥21d)", count: stats.maturity.mature, color: "bg-emerald-700" },
    { label: "Suspended", count: stats.maturity.suspended, color: "bg-slate-400" },
  ];

  const totalButtonPresses =
    analytics.buttonDistribution[1] +
    analytics.buttonDistribution[2] +
    analytics.buttonDistribution[3] +
    analytics.buttonDistribution[4];

  const buttonItems = [
    { label: "Again (1)", count: analytics.buttonDistribution[1], color: "bg-red-500" },
    { label: "Hard (2)", count: analytics.buttonDistribution[2], color: "bg-amber-500" },
    { label: "Good (3)", count: analytics.buttonDistribution[3], color: "bg-emerald-500" },
    { label: "Easy (4)", count: analytics.buttonDistribution[4], color: "bg-blue-500" },
  ];

  const hasFsrsCards =
    analytics.difficultyDistribution.some((b) => b.count > 0) ||
    analytics.stabilityDistribution.some((b) => b.count > 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Statistics</h1>
          <p className="text-xs text-muted-foreground">
            Anki-style analytics for {profile?.name ?? "Default"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Time Range Switcher */}
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors",
                  range === opt.value
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Select value={deckFilter} onValueChange={setDeckFilter}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="All decks" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All decks</SelectItem>
              {decks.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Reviewed Today</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.reviewedToday}</div>
          <div className="text-[11px] text-muted-foreground">
            Avg {analytics.avgReviewsPerDay}/day
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Current Streak</div>
          <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold tabular-nums">
            <Flame
              className={
                stats.currentStreak > 0
                  ? "size-5 text-amber-500"
                  : "size-5 text-muted-foreground/40"
              }
            />
            {stats.currentStreak}d
          </div>
          <div className="text-[11px] text-muted-foreground">Best: {stats.longestStreak}d</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">True Retention</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {analytics.trueRetention.overall.rate !== null
              ? `${analytics.trueRetention.overall.rate}%`
              : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {analytics.trueRetention.overall.total} review cards
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Avg Answer Time</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {stats.avgAnswerMs !== null ? `${(stats.avgAnswerMs / 1000).toFixed(1)}s` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Time ({range})</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {formatDuration(analytics.totalTimeMs)}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {analytics.totalReviewsInRange} reviews
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Total Cards</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.totalCards}</div>
          <div className="text-[11px] text-muted-foreground">
            {stats.maturity.mature} mature
          </div>
        </div>
      </div>

      {/* True Retention Split */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            ["Young Review Retention (<21d)", analytics.trueRetention.young],
            ["Mature Review Retention (≥21d)", analytics.trueRetention.mature],
            ["Overall Review Retention", analytics.trueRetention.overall],
          ] as const
        ).map(([label, item]) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 shadow-xs"
          >
            <div>
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="text-[11px] text-muted-foreground tabular-nums">
                {item.passed} / {item.total} passed
              </div>
            </div>
            <div className="text-xl font-bold tabular-nums">
              {item.rate !== null ? `${item.rate}%` : "—"}
            </div>
          </div>
        ))}
      </div>

      {/* 16-week Heatmap */}
      <StudyHeatmap buckets={stats.heatmap112d} />

      {/* Stacked Review History + Future Due Forecast */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <StackedReviewChart buckets={analytics.stackedHistory} />
        <BarChart
          title="Future Due Forecast"
          subtitle="Scheduled cards due (next 14 days, incl. overdue)"
          buckets={stats.forecast14d.map((b) => ({ label: b.label, value: b.count }))}
          barClassName="bg-emerald-500 hover:bg-emerald-400"
          totalLabel={`Total: ${stats.forecast14d.reduce((s, b) => s + b.count, 0)}`}
        />
      </div>

      {/* Review Time + Cards Added */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChart
          title="Review Time"
          subtitle="Minutes studied per period"
          buckets={analytics.reviewTimeSeries as TimeSeriesBucket[]}
          barClassName="bg-indigo-500 hover:bg-indigo-400"
          totalLabel={`Total: ${formatDuration(analytics.totalTimeMs)}`}
        />
        <BarChart
          title="Cards Added"
          subtitle="New flashcards created per period"
          buckets={analytics.cardsAddedSeries as TimeSeriesBucket[]}
          barClassName="bg-cyan-500 hover:bg-cyan-400"
          totalLabel={`Total: ${analytics.cardsAddedSeries.reduce((s, b) => s + b.value, 0)}`}
        />
      </div>

      {/* Hourly Breakdown + Interval Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HourlyBreakdownChart buckets={analytics.hourlyBreakdown} />
        <HistogramCard
          title="Interval Distribution"
          subtitle="Active non-new cards grouped by current interval"
          buckets={analytics.intervalDistribution}
          barClassName="bg-blue-500"
        />
      </div>

      {/* FSRS Difficulty / Stability OR SM-2 Ease */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {hasFsrsCards ? (
          <>
            <HistogramCard
              title="FSRS Difficulty Distribution"
              subtitle="1 (easiest) to 10 (hardest)"
              buckets={analytics.difficultyDistribution}
              barClassName="bg-rose-500"
            />
            <HistogramCard
              title="FSRS Stability Distribution"
              subtitle="Expected days until recall drops to 90%"
              buckets={analytics.stabilityDistribution}
              barClassName="bg-teal-500"
            />
          </>
        ) : (
          <HistogramCard
            title="Card Ease Distribution (SM-2)"
            subtitle="Distribution of ease factor across active cards"
            buckets={analytics.easeDistribution}
            barClassName="bg-amber-500"
          />
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Answer Button Distribution ({range})</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {totalButtonPresses} total
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {buttonItems.map((item) => {
              const pct =
                totalButtonPresses > 0
                  ? Math.round((item.count / totalButtonPresses) * 100)
                  : 0;
              return (
                <div key={item.label} className="flex items-center gap-3 text-xs">
                  <span className="w-16 shrink-0 text-muted-foreground">{item.label}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right tabular-nums">
                    {item.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Card Breakdown</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {stats.totalCards} total
            </span>
          </div>

          <div className="flex h-5 w-full overflow-hidden rounded-full bg-muted">
            {stats.totalCards > 0 &&
              maturityItems.map((item) => {
                const pct = (item.count / stats.totalCards) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={item.label}
                    className={item.color}
                    style={{ width: `${pct}%` }}
                    title={`${item.label}: ${item.count}`}
                  />
                );
              })}
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {maturityItems.map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <span className={`inline-block size-2.5 rounded-full ${item.color}`} />
                <span className="text-muted-foreground">{item.label}:</span>
                <span className="font-semibold tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Retention by Deck */}
      {stats.byDeck.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border px-5 py-3">
            <h2 className="text-sm font-semibold">Retention by Deck</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-2">Deck</th>
                  <th className="px-5 py-2 text-right">Cards</th>
                  <th className="px-5 py-2 text-right">Reviews</th>
                  <th className="px-5 py-2 text-right">Retention</th>
                </tr>
              </thead>
              <tbody>
                {stats.byDeck.map((row) => (
                  <tr
                    key={row.deckId}
                    className="border-b border-border last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-5 py-2.5 font-medium">
                      <Link
                        href={`/study?deckId=${encodeURIComponent(row.deckId)}`}
                        className="hover:underline"
                      >
                        {row.title}
                      </Link>
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-muted-foreground">
                      {row.totalCards}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{row.reviewCount}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums">
                      {row.retentionRate !== null ? `${row.retentionRate}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
