"use client";

import { useMemo, useState, type ReactNode } from "react";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import Link from "./AppLink";
import Disclosure from "./Disclosure";
import Later from "./Later";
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
import { sessionHref } from "@/lib/library/paths";
import { countReviewsByDay } from "@/lib/srs/chartData";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { computeStatistics } from "@/lib/srs/sm2";
import { computeAnkiAnalytics, type StatsRange } from "@/lib/srs/analytics";
import { cn } from "@/lib/utils";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { useProfileRows, useReviewHistory } from "./logic/useProfileRows";

const RANGE_OPTIONS: Array<{ value: StatsRange; label: string }> = [
  { value: "14d", label: "Last 14 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 3 months" },
  { value: "365d", label: "Last year" },
  { value: "all", label: "All time" },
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
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-center gap-1 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </div>
      {detail && <div className="text-xs text-muted-foreground tabular-nums">{detail}</div>}
    </Paper>
  );
}

interface StatsDashboardProps {
  /** Only this deck and its subdecks, as a section of a subject */
  rootDeckId?: string;
}

export default function StatsDashboard({ rootDeckId }: StatsDashboardProps) {
  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const [deckFilter, setDeckFilter] = useState("all");
  const [range, setRange] = useState<StatsRange>("30d");

  const rows = useProfileRows(profile?.id);
  /** Null is every deck */
  const deckIds = useMemo(() => {
    const deckId = rootDeckId ?? deckFilter;
    return deckId === "all" ? null : rows && getDeckAndDescendantIds(rows.decks, deckId);
  }, [rows, rootDeckId, deckFilter]);
  const reviews = useReviewHistory(deckIds === undefined ? undefined : profile?.id, deckIds ?? null);
  const rolloverHour = profile?.dayRolloverHour;

  const scoped = useMemo(() => {
    if (!rows || !reviews || rolloverHour === undefined) return undefined;
    const inScope = deckIds && new Set(deckIds);
    const cards = inScope ? rows.cards.filter((c) => inScope.has(c.deckId)) : rows.cards;
    const scopeDecks = inScope ? rows.decks.filter((d) => inScope.has(d.id)) : rows.decks;
    const now = Date.now();
    return {
      cards,
      heatmap: countReviewsByDay(reviews, 365, rolloverHour, now),
      stats: computeStatistics(reviews, cards, rolloverHour, now, scopeDecks),
    };
  }, [rows, reviews, deckIds, rolloverHour]);

  // Apart from the rest, which does not depend on the range
  const analytics = useMemo(
    () => scoped && reviews && computeAnkiAnalytics(reviews, scoped.cards, range, rolloverHour),
    [scoped, reviews, range, rolloverHour]
  );

  if (!scoped || !analytics) {
    return <StatsSkeleton />;
  }

  const { stats, heatmap } = scoped;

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
    <div className={cn(
        "mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 sm:px-8",
        rootDeckId ? "py-5" : "py-6 sm:py-8"
      )}>
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!rootDeckId && <Typography variant="h1">Statistics</Typography>}

        <div className="flex w-full gap-3 sm:w-auto">
          <SelectField
            label="Period"
            value={range}
            onChange={setRange}
            options={RANGE_OPTIONS}
            className="sm:w-44"
          />
          {!rootDeckId && (
            <SelectField
              label="Subject"
              value={deckFilter}
              onChange={setDeckFilter}
              options={[
                { value: "all", label: "All subjects" },
                ...decks.map((d) => ({ value: d.id, label: d.title })),
              ]}
              className="sm:w-52"
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Reviews"
          value={analytics.totalReviewsInRange.toLocaleString()}
          detail={`${analytics.avgReviewsPerDay} per day`}
        />
        <KpiCard
          label="True retention"
          value={
            analytics.trueRetention.overall.rate !== null
              ? `${analytics.trueRetention.overall.rate}%`
              : "—"
          }
          detail={`${analytics.trueRetention.overall.passed} of ${analytics.trueRetention.overall.total} passed`}
        />
        <KpiCard
          label="Study time"
          value={formatDuration(analytics.totalTimeMs)}
          detail={
            stats.avgAnswerMs !== null
              ? `${(stats.avgAnswerMs / 1000).toFixed(1)}s per answer`
              : undefined
          }
        />
        <KpiCard
          label="Streak"
          value={`${stats.currentStreak}d`}
          detail={`Best: ${stats.longestStreak}d`}
        />
      </div>

      <Later placeholder={<Skeleton variant="rounded" className="h-72 rounded-xl" />}>
        {/* Heatmap */}
        <ActivityHeatmap buckets={heatmap} reviewedToday={stats.reviewedToday} />

        {/* Review history + Future due forecast */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TimeBarChart
            title="Review history"
            unit="Cards"
            buckets={analytics.stackedHistory.map((b) => ({ dayStart: b.dayStart, value: b.total }))}
            color={CHART_COLORS.main}
            totalLabel={`Total: ${analytics.totalReviewsInRange}`}
          />
          <TimeBarChart
            title="Upcoming reviews"
            unit="Cards"
            buckets={stats.forecast14d.map((b) => ({ dayStart: b.dayStart, value: b.count }))}
            color={CHART_COLORS.neutral}
            totalLabel={`Total: ${stats.forecast14d.reduce((s, b) => s + b.count, 0)}`}
          />
        </div>
      </Later>

      <Disclosure label="More statistics">
        <ReviewHistoryChart buckets={analytics.stackedHistory} />

        {/* True Retention Split */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["Young retention (<21d)", analytics.trueRetention.young],
              ["Mature retention (≥21d)", analytics.trueRetention.mature],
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
            color={CHART_COLORS.main}
            totalLabel={`Total: ${formatDuration(analytics.totalTimeMs)}`}
          />
          <TimeBarChart
            title="Cards added"
            unit="Cards"
            buckets={analytics.cardsAddedSeries}
            color={CHART_COLORS.main}
            totalLabel={`Total: ${analytics.cardsAddedSeries.reduce((s, b) => s + b.value, 0)}`}
          />
        </div>

        {/* Hourly Breakdown + Interval distribution */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <HourlyChart buckets={analytics.hourlyBreakdown} />
          <HistogramChart
            title="Interval distribution"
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
                buckets={analytics.difficultyDistribution}
                color={CHART_COLORS.again}
              />
              <HistogramChart
                title="FSRS stability distribution"
                buckets={analytics.stabilityDistribution}
                color={CHART_COLORS.good}
              />
            </>
          ) : (
            <HistogramChart
              title="Card ease distribution (SM-2)"
              buckets={analytics.easeDistribution}
              color={CHART_COLORS.hard}
            />
          )}

          <ChartCard title={"Answer buttons"} aside={`${totalButtonPresses} total`}>
            <div className="flex flex-col gap-2">
              {buttonItems.map((item) => {
                const pct =
                  totalButtonPresses > 0 ? Math.round((item.count / totalButtonPresses) * 100) : 0;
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

        {/* Retention by subject or topic */}
        {stats.byDeck.length > 0 && (
          <TableContainer component={Paper} variant="outlined" className="shrink-0">
            <Typography variant="h3" component="h2" className="px-4 py-3">
              {rootDeckId ? "Retention by topic" : "Retention by subject"}
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{rootDeckId ? "Topic" : "Subject"}</TableCell>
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
                        href={sessionHref("study", row.deckId, rootDeckId)}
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
