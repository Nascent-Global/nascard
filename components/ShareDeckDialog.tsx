"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import AppDialog from "./AppDialog";
import { buildSharedDeckPayload, db } from "@/lib/db/database";
import { exportDeckToApkg, formatApkgFilename } from "@/lib/io/apkgExport";
import { serializeCardsToCsv } from "@/lib/io/csv";
import { saveFile } from "@/lib/io/saveFile";
import {
  encodeSharedDeckToHash,
  formatSharedDeckFilename,
} from "@/lib/io/shareDeck";
import { useAppStore } from "@/store/appStore";

export default function ShareDeckDialog() {
  const deckId = useAppStore((s) => s.sharingDeckId);
  const closeDialog = useAppStore((s) => s.closeShareDeck);
  const toast = useAppStore((s) => s.toast);

  const [deckTitle, setDeckTitle] = useState("");
  const [cardCount, setCardCount] = useState(0);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [tooLarge, setTooLarge] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!deckId) return;
    setCopied(false);
    setShareUrl(null);
    setTooLarge(false);
    setLoading(true);

    void buildSharedDeckPayload(deckId)
      .then((payload) => {
        setDeckTitle(payload.deck.title);
        setCardCount(payload.cards.length);
        const { encoded, tooLargeForUrl } = encodeSharedDeckToHash(payload);
        setTooLarge(tooLargeForUrl);
        if (typeof window !== "undefined") {
          setShareUrl(`${window.location.origin}/import#${encoded}`);
        }
      })
      .catch((err) => {
        toast(err instanceof Error ? err.message : "Failed to prepare share", "error");
        closeDialog();
      })
      .finally(() => setLoading(false));
  }, [deckId, toast, closeDialog]);

  const handleDownloadJson = async () => {
    if (!deckId) return;
    try {
      const payload = await buildSharedDeckPayload(deckId);
      const saved = await saveFile(
        formatSharedDeckFilename(payload.deck.title),
        JSON.stringify(payload, null, 2),
        "application/json"
      );
      if (saved) toast(`Exported "${payload.deck.title}"`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  const handleExport = async (format: "apkg" | "csv") => {
    if (!deckId) return;
    try {
      const deck = await db.decks.get(deckId);
      const cards = await db.cards.where("deckId").equals(deckId).toArray();
      if (!deck || cards.length === 0) {
        toast("Deck has no cards to export", "error");
        return;
      }
      let saved: boolean;
      if (format === "apkg") {
        saved = await saveFile(
          formatApkgFilename(deck.title),
          await exportDeckToApkg([deck], cards)
        );
      } else {
        const slug = deck.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        saved = await saveFile(
          `${slug || "deck"}-cards.csv`,
          serializeCardsToCsv(cards),
          "text/csv"
        );
      }
      if (saved) toast(`Exported ${cards.length} cards`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast("Shareable link copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Could not copy automatically — select the URL below", "error");
    }
  };

  return (
    <AppDialog
      open={Boolean(deckId)}
      onClose={closeDialog}
      title={`Share ${deckTitle || "deck"}`}
      description={loading ? undefined : `${cardCount} ${cardCount === 1 ? "card" : "cards"}, without your review history.`}
    >
      {loading ? (
        <div role="status" className="loading-placeholder flex flex-col gap-4">
          <span className="sr-only">Preparing the deck</span>
          <Skeleton variant="rounded" className="h-10" />
          <Skeleton variant="rounded" className="h-10 w-2/3" />
        </div>
      ) : (
        <>
          {shareUrl && !tooLarge && (
            <div className="flex items-center gap-3">
              <TextField
                label="Share link"
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                slotProps={{ htmlInput: { readOnly: true } }}
              />
              <Button
                variant="contained"
                className="shrink-0"
                startIcon={copied ? <CheckIcon /> : <ContentCopyIcon />}
                onClick={() => void handleCopyLink()}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
          {tooLarge && (
            <Alert severity="info">This deck is too large for a link. Send it as a file.</Alert>
          )}

          <div className="flex flex-col gap-3">
            <Typography variant="h3">Download as a file</Typography>
            <div className="flex flex-wrap gap-2">
              <Button variant="tonal" onClick={() => void handleDownloadJson()}>
                Nascard
              </Button>
              <Button variant="tonal" onClick={() => void handleExport("apkg")}>
                Anki
              </Button>
              <Button variant="tonal" onClick={() => void handleExport("csv")}>
                CSV
              </Button>
            </div>
          </div>
        </>
      )}
    </AppDialog>
  );
}
