"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import FireIcon from "@mui/icons-material/LocalFireDepartment";
import Disclosure from "./Disclosure";
import SelectField from "./SelectField";
import {
  ActivityHeatmap,
  CHART_COLORS,
  ChartCard,
  HistogramChart,
  HourlyChart,
  ReviewHistoryChart,
  TimeBarChart,
} from "./StatsCharts";
import { StatsSkeleton } from "./skeletons";
import { db } from "@/lib/db/database";
import { computeStatistics } from "@/lib/srs/sm2";
import { computeAnkiAnalytics, type StatsRange } from "@/lib/srs/analytics";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";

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

function KpiCard({ label, value, detail }: { label: string; value: ReactNode; detail?: string }) {
  return (
    <Paper variant="outlined" className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-center gap-1 text-2xl font-medium tabular-nums">{value}</div>
      {detail && <div className="text-xs text-muted-foreground tabular-nums">{detail}</div>}
    </Paper>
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
    return <StatsSkeleton />;
  }

  const { stats, analytics } = data;

  const maturityItems = [
    { label: "New", count: stats.maturity.new, color: "bg-easy" },
    { label: "Learning", count: stats.maturity.learning, color: "bg-hard" },
    { label: "Young (<21d)", count: stats.maturity.young, color: "bg-good/50" },
    { label: "Mature (≥21d)", count: stats.maturity.mature, color: "bg-good" },
    { label: "Suspended", count: stats.maturity.suspended, color: "bg-outline" },
  ];

  const totalButtonPresses =
    analytics.buttonDistribution[1] +
    analytics.buttonDistribution[2] +
    analytics.buttonDistribution[3] +
    analytics.buttonDistribution[4];

  const buttonItems = [
    { label: "Again (1)", count: analytics.buttonDistribution[1], color: "bg-again" },
    { label: "Hard (2)", count: analytics.buttonDistribution[2], color: "bg-hard" },
    { label: "Good (3)", count: analytics.buttonDistribution[3], color: "bg-good" },
    { label: "Easy (4)", count: analytics.buttonDistribution[4], color: "bg-easy" },
  ];

  const hasFsrsCards =
    analytics.difficultyDistribution.some((b) => b.count > 0) ||
    analytics.stabilityDistribution.some((b) => b.count > 0);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Typography variant="h1">Statistics</Typography>
          <Typography variant="body2" color="textSecondary">
            {profile?.name ?? "Default"}
          </Typography>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ToggleButtonGroup
            exclusive
            size="small"
            value={range}
            onChange={(_, next: StatsRange | null) => next && setRange(next)}
            aria-label="Time range"
          >
            {RANGE_OPTIONS.map((opt) => (
              <ToggleButton key={opt.value} value={opt.value}>
                {opt.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <SelectField
            label="Deck"
            value={deckFilter}
            onChange={setDeckFilter}
            options={[
              { value: "all", label: "All decks" },
              ...decks.map((d) => ({ value: d.id, label: d.title })),
            ]}
            className="w-52"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Reviewed today"
          value={stats.reviewedToday}
          detail={`Avg ${analytics.avgReviewsPerDay}/day`}
        />
        <KpiCard
          label="Current streak"
          value={
            <>
              <FireIcon className={stats.currentStreak > 0 ? "text-hard" : "text-muted-foreground"} />
              {stats.currentStreak}d
            </>
          }
          detail={`Best: ${stats.longestStreak}d`}
        />
        <KpiCard
          label="True retention"
          value={
            analytics.trueRetention.overall.rate !== null
              ? `${analytics.trueRetention.overall.rate}%`
              : "—"
          }
          detail={`${analytics.trueRetention.overall.total} review cards`}
        />
        <KpiCard
          label={`Time (${range})`}
          value={formatDuration(analytics.totalTimeMs)}
          detail={`${analytics.totalReviewsInRange} reviews`}
        />
      </div>

      {/* 16-week Heatmap */}
      <ActivityHeatmap buckets={stats.heatmap112d} />

      {/* Stacked Review History + Future due forecast */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReviewHistoryChart buckets={analytics.stackedHistory} />
        <TimeBarChart
          title="Upcoming reviews"
          unit="Cards"
          note="today includes overdue"
          buckets={stats.forecast14d.map((b) => ({ dayStart: b.dayStart, value: b.count }))}
          color={CHART_COLORS.good}
          totalLabel={`Total: ${stats.forecast14d.reduce((s, b) => s + b.count, 0)}`}
        />
      </div>

      <Disclosure label="More statistics">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <KpiCard
            label="Avg answer time"
            value={stats.avgAnswerMs !== null ? `${(stats.avgAnswerMs / 1000).toFixed(1)}s` : "—"}
          />
          <KpiCard
            label="Total cards"
            value={stats.totalCards}
            detail={`${stats.maturity.mature} mature`}
          />
        </div>

        {/* True Retention Split */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              ["Young retention (<21d)", analytics.trueRetention.young],
              ["Mature retention (≥21d)", analytics.trueRetention.mature],
              ["Overall retention", analytics.trueRetention.overall],
            ] as const
          ).map(([label, item]) => (
            <KpiCard
              key={label}
              label={label}
              value={item.rate !== null ? `${item.rate}%` : "—"}
              detail={`${item.passed} / ${item.total} passed`}
            />
          ))}
        </div>

        {/* Review Time + Cards Added */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TimeBarChart
            title="Review time"
            unit="Minutes"
            buckets={analytics.reviewTimeSeries}
            color={CHART_COLORS.primary}
            totalLabel={`Total: ${formatDuration(analytics.totalTimeMs)}`}
          />
          <TimeBarChart
            title="Cards added"
            unit="Cards"
            buckets={analytics.cardsAddedSeries}
            color={CHART_COLORS.primary}
            totalLabel={`Total: ${analytics.cardsAddedSeries.reduce((s, b) => s + b.value, 0)}`}
          />
        </div>

        {/* Hourly Breakdown + Interval distribution */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <HourlyChart buckets={analytics.hourlyBreakdown} />
          <HistogramChart
            title="Interval distribution"
            subtitle="Active non-new cards grouped by current interval"
            buckets={analytics.intervalDistribution}
            color={CHART_COLORS.easy}
          />
        </div>

        {/* FSRS Difficulty / Stability OR SM-2 Ease */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {hasFsrsCards ? (
            <>
              <HistogramChart
                title="FSRS difficulty distribution"
                subtitle="1 (easiest) to 10 (hardest)"
                buckets={analytics.difficultyDistribution}
                color={CHART_COLORS.again}
              />
              <HistogramChart
                title="FSRS stability distribution"
                subtitle="Expected days until recall drops to 90%"
                buckets={analytics.stabilityDistribution}
                color={CHART_COLORS.good}
              />
            </>
          ) : (
            <HistogramChart
              title="Card ease distribution (SM-2)"
              subtitle="Distribution of ease factor across active cards"
              buckets={analytics.easeDistribution}
              color={CHART_COLORS.hard}
            />
          )}

          <ChartCard
            title={`Answer buttons (${range})`}
            aside={`${totalButtonPresses} total`}
          >
            <div className="flex flex-col gap-2">
              {buttonItems.map((item) => {
                const pct =
                  totalButtonPresses > 0
                    ? Math.round((item.count / totalButtonPresses) * 100)
                    : 0;
                return (
                  <div key={item.label} className="flex items-center gap-3 text-xs">
                    <span className="w-16 shrink-0 text-muted-foreground">{item.label}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-accent">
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
          </ChartCard>

          <ChartCard title="Card breakdown" aside={`${stats.totalCards} total`}>
            <div className="flex h-5 w-full overflow-hidden rounded-full bg-accent">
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
          </ChartCard>
        </div>

        {/* Retention by Deck */}
        {stats.byDeck.length > 0 && (
          <TableContainer component={Paper} variant="outlined" className="shrink-0">
            <Typography variant="h3" component="h2" className="px-4 py-3">
              Retention by deck
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Deck</TableCell>
                  <TableCell align="right">Cards</TableCell>
                  <TableCell align="right">Reviews</TableCell>
                  <TableCell align="right">Retention</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {stats.byDeck.map((row) => (
                  <TableRow key={row.deckId} hover>
                    <TableCell>
                      <Link
                        href={`/study?deckId=${encodeURIComponent(row.deckId)}`}
                        className="font-medium hover:underline"
                      >
                        {row.title}
                      </Link>
                    </TableCell>
                    <TableCell align="right" className="tabular-nums">
                      {row.totalCards}
                    </TableCell>
                    <TableCell align="right" className="tabular-nums">
                      {row.reviewCount}
                    </TableCell>
                    <TableCell align="right" className="font-medium tabular-nums">
                      {row.retentionRate !== null ? `${row.retentionRate}%` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Disclosure>
    </div>
  );
}
