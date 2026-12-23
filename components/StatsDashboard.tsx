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
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

function BarChart({
  title,
  subtitle,
  buckets,
  barClassName,
}: {
  title: string;
  subtitle: string;
  buckets: DayBucket[];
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
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          Total: {total}
        </span>
      </div>

      <div className="flex h-40 items-end gap-1.5 pt-2">
        {buckets.map((b, i) => {
          const pct = b.count > 0 ? Math.max(6, Math.round((b.count / max) * 100)) : 0;
          return (
            <div
              key={`${b.label}-${i}`}
              className="group flex flex-1 flex-col items-center gap-1 h-full justify-end"
              title={`${b.label}: ${b.count}`}
            >
              <span className="text-[10px] tabular-nums text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                {b.count}
              </span>
              <div className="flex w-full flex-1 items-end">
                <div
                  className={`w-full rounded-t-sm transition-all ${b.count > 0 ? barClassName : "bg-muted h-[2px]"}`}
                  style={b.count > 0 ? { height: `${pct}%` } : undefined}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                {i % 2 === 0 || buckets.length <= 7 ? b.label : ""}
              </span>
            </div>
          );
        })}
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

  // Group into 16 columns (weeks) of 7 rows (days)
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

  const stats = useLiveQuery(async () => {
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
    return computeStatistics(reviews, cards, profile.dayRolloverHour, Date.now(), profileDecks);
  }, [profile, deckFilter]);

  if (!stats) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading statistics…
      </div>
    );
  }

  const maturityItems = [
    { label: "New", count: stats.maturity.new, color: "bg-blue-500" },
    { label: "Learning", count: stats.maturity.learning, color: "bg-amber-500" },
    { label: "Young (<21d)", count: stats.maturity.young, color: "bg-emerald-400" },
    { label: "Mature (≥21d)", count: stats.maturity.mature, color: "bg-emerald-700" },
    { label: "Suspended", count: stats.maturity.suspended, color: "bg-slate-400" },
  ];

  const totalButtonPresses =
    stats.buttonDistribution[1] +
    stats.buttonDistribution[2] +
    stats.buttonDistribution[3] +
    stats.buttonDistribution[4];

  const buttonItems = [
    { label: "Again (1)", count: stats.buttonDistribution[1], color: "bg-red-500" },
    { label: "Hard (2)", count: stats.buttonDistribution[2], color: "bg-amber-500" },
    { label: "Good (3)", count: stats.buttonDistribution[3], color: "bg-emerald-500" },
    { label: "Easy (4)", count: stats.buttonDistribution[4], color: "bg-blue-500" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Statistics</h1>
          <p className="text-xs text-muted-foreground">
            Study progress and spaced repetition analytics for {profile?.name ?? "Default"}
          </p>
        </div>

        <Select value={deckFilter} onValueChange={setDeckFilter}>
          <SelectTrigger className="w-52">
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

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Reviewed Today</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.reviewedToday}</div>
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
          <div className="text-[11px] text-muted-foreground">
            Best: {stats.longestStreak}d
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">30-Day Retention</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {stats.retentionRate !== null ? `${stats.retentionRate}%` : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {stats.totalReviews30d} reviews
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Avg Answer Time</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {stats.avgAnswerMs !== null ? `${(stats.avgAnswerMs / 1000).toFixed(1)}s` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Mature Cards</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.maturity.mature}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="text-xs text-muted-foreground">Total Cards</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.totalCards}</div>
        </div>
      </div>

      {/* 16-week Heatmap */}
      <StudyHeatmap buckets={stats.heatmap112d} />

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChart
          title="Review History"
          subtitle="Cards reviewed per day (last 14 days)"
          buckets={stats.history14d}
          barClassName="bg-blue-500 hover:bg-blue-400"
        />
        <BarChart
          title="Future Due Forecast"
          subtitle="Scheduled cards due (next 14 days, incl. overdue)"
          buckets={stats.forecast14d}
          barClassName="bg-emerald-500 hover:bg-emerald-400"
        />
      </div>

      {/* Button Distribution + Card Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Answer Button Distribution</h2>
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
