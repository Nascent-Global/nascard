"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Download } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import MarkdownContent from "./MarkdownContent";
import { importSharedDeckPayload } from "@/lib/db/database";
import { decodeSharedDeckFromHash } from "@/lib/io/shareDeck";
import type { SharedDeckPayload } from "@/lib/db/types";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useAppStore } from "@/store/appStore";

export default function SharedDeckImportClient() {
  const router = useRouter();
  const profile = useActiveProfile();
  const toast = useAppStore((s) => s.toast);

  const [payload, setPayload] = useState<SharedDeckPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    const res = decodeSharedDeckFromHash(hash);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPayload(res.payload);
    setTitle(res.payload.deck.title);
  }, []);

  const handleImport = async () => {
    if (!profile || !payload) return;
    setImporting(true);
    try {
      const { deck, cardCount } = await importSharedDeckPayload(profile.id, payload, title);
      toast(`Imported "${deck.title}" (${cardCount} cards)`, "success");
      router.push(`/study?deckId=${encodeURIComponent(deck.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
      setImporting(false);
    }
  };

  if (error) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <AlertCircle className="size-6" />
        </div>
        <h1 className="text-lg font-semibold">Could not read shared deck</h1>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button asChild>
          <Link href="/">Back to Decks</Link>
        </Button>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Decoding shared deck link…
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-8">
      <div className="flex flex-col gap-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4" /> Shared Deck Ready
        </div>
        <h1 className="text-2xl font-bold">{payload.deck.title}</h1>
        {payload.deck.description && (
          <p className="text-sm text-muted-foreground">{payload.deck.description}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {payload.cards.length} {payload.cards.length === 1 ? "card" : "cards"} · Importing into profile{" "}
          <strong>{profile?.name ?? "Default"}</strong>
        </p>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
        <Label htmlFor="import-deck-title">Deck name</Label>
        <Input
          id="import-deck-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" asChild>
            <Link href="/">Cancel</Link>
          </Button>
          <Button disabled={importing || !profile} onClick={() => void handleImport()}>
            <Download className="size-4" /> {importing ? "Importing…" : "Import & Study"}
          </Button>
        </div>
      </div>

      {payload.cards.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Preview ({Math.min(5, payload.cards.length)} of {payload.cards.length})
          </h2>
          <div className="flex flex-col gap-2">
            {payload.cards.slice(0, 5).map((card, i) => (
              <div
                key={i}
                className="rounded-lg border border-border bg-card p-3 text-sm"
              >
                <div className="font-medium">
                  <MarkdownContent content={card.question} />
                </div>
                {card.answer && (
                  <div className="mt-2 border-t border-border/60 pt-2 text-muted-foreground">
                    <MarkdownContent content={card.answer} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
