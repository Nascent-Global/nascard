"use client";

import { useState } from "react";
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

export default function StatsDashboard() {
  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const [deckFilter, setDeckFilter] = useState("all");

  const stats = useLiveQuery(async () => {
    if (!profile) return null;
    const [cards, reviews] =
      deckFilter === "all"
        ? await Promise.all([
            db.cards.where("profileId").equals(profile.id).toArray(),
            db.reviews.where("profileId").equals(profile.id).toArray(),
          ])
        : await Promise.all([
            db.cards.where("deckId").equals(deckFilter).toArray(),
            db.reviews.where("deckId").equals(deckFilter).toArray(),
          ]);
    return computeStatistics(reviews, cards, profile.dayRolloverHour);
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

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Statistics</h1>
          <p className="text-xs text-muted-foreground">
            Study progress and spaced repetition forecast for {profile?.name ?? "Default"}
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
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
          <div className="text-xs text-muted-foreground">Mature Cards</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.maturity.mature}</div>
        </div>
        <div className="col-span-2 rounded-xl border border-border bg-card p-4 shadow-xs lg:col-span-1">
          <div className="text-xs text-muted-foreground">Total Cards</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.totalCards}</div>
        </div>
      </div>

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

      {/* Card Maturity Breakdown */}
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
  );
}
