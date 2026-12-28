"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/DownloadOutlined";
import ErrorIcon from "@mui/icons-material/ErrorOutlined";
import { PageMessage } from "./common";
import { SessionSkeleton } from "./skeletons";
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
      <PageMessage
        title="Could not read shared deck"
        icon={<ErrorIcon fontSize="large" className="text-again" />}
        action={
          <Button variant="contained" component={Link} href="/">
            Back to decks
          </Button>
        }
      >
        {error}
      </PageMessage>
    );
  }

  if (!payload) {
    return <SessionSkeleton />;
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-4 sm:py-6">
      <div className="flex flex-col gap-1">
        <Typography variant="h1">{payload.deck.title}</Typography>
        {payload.deck.description && (
          <Typography variant="body1" color="textSecondary">
            {payload.deck.description}
          </Typography>
        )}
        <Typography variant="body2" color="textSecondary">
          {payload.cards.length} {payload.cards.length === 1 ? "card" : "cards"}, importing into
          profile <strong>{profile?.name ?? "Default"}</strong>
        </Typography>
      </div>

      <Paper variant="outlined" className="flex flex-col gap-4 p-4">
        <TextField
          id="import-deck-title"
          label="Deck name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 120 } }}
        />
        <div className="flex justify-end gap-2">
          <Button component={Link} href="/">
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            disabled={importing || !profile}
            onClick={() => void handleImport()}
          >
            {importing ? "Importing…" : "Import & study"}
          </Button>
        </div>
      </Paper>

      {payload.cards.length > 0 && (
        <section className="flex flex-col gap-3">
          <Typography variant="h3" component="h2">
            Preview ({Math.min(5, payload.cards.length)} of {payload.cards.length})
          </Typography>
          {payload.cards.slice(0, 5).map((card, i) => (
            <Paper key={i} variant="outlined" className="p-4 text-sm">
              <div className="font-medium">
                <MarkdownContent content={card.question} />
              </div>
              {card.answer && (
                <div className="mt-3 border-t border-border pt-3 text-muted-foreground">
                  <MarkdownContent content={card.answer} />
                </div>
              )}
            </Paper>
          ))}
        </section>
      )}
    </div>
  );
}
