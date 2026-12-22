"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Flame } from "lucide-react";
import { db } from "@/lib/db/database";
import { computeStatistics } from "@/lib/srs/sm2";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function StudyStat() {
  const profile = useActiveProfile();

  const stats = useLiveQuery(async () => {
    if (!profile) return null;
    const [reviews, cards] = await Promise.all([
      db.reviews.where("profileId").equals(profile.id).toArray(),
      db.cards.where("profileId").equals(profile.id).toArray(),
    ]);
    return computeStatistics(reviews, cards, profile.dayRolloverHour);
  }, [profile]);

  if (!stats) return null;

  return (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span>
        Studied <strong className="text-foreground">{stats.reviewedToday}</strong>{" "}
        {stats.reviewedToday === 1 ? "card" : "cards"} today
      </span>
      <span className="inline-flex items-center gap-1">
        <Flame
          className={
            stats.currentStreak > 0
              ? "size-4 text-amber-500"
              : "size-4 text-muted-foreground/50"
          }
        />
        <strong className="text-foreground">{stats.currentStreak}</strong> day streak
      </span>
    </div>
  );
}
