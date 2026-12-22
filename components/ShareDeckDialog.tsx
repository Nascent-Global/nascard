"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, Link2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { buildSharedDeckPayload } from "@/lib/db/database";
import { downloadTextFile } from "@/lib/io/csv";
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
      downloadTextFile(
        formatSharedDeckFilename(payload.deck.title),
        JSON.stringify(payload, null, 2),
        "application/json"
      );
      toast(`Exported "${payload.deck.title}" (.nascard.json)`, "success");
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
    <Dialog open={Boolean(deckId)} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share Deck</DialogTitle>
          <DialogDescription>
            Share <strong>{deckTitle || "this deck"}</strong> ({cardCount}{" "}
            {cardCount === 1 ? "card" : "cards"}) without your personal review history. Friends receive fresh <strong>New</strong> cards.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Preparing share package…
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Option 1: Single-deck file */}
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-4">
              <h3 className="text-sm font-semibold">1. Export `.nascard.json` file</h3>
              <p className="text-xs text-muted-foreground">
                Best for large decks. Send the file to a friend and they can drop it into{" "}
                <strong>Import / Export → Deck JSON</strong>.
              </p>
              <div>
                <Button size="sm" onClick={() => void handleDownloadJson()}>
                  <Download className="size-4" /> Download .nascard.json
                </Button>
              </div>
            </div>

            {/* Option 2: Compressed URL link */}
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Link2 className="size-4" /> 2. Shareable Link (no server needed)
                </h3>
              </div>
              {tooLarge ? (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  This deck is large, so the link may exceed browser/chat URL limits. Use the{" "}
                  <strong>.nascard.json</strong> download above for best reliability.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  The deck is compressed directly inside the URL hash — works completely offline with no backend.
                </p>
              )}
              {shareUrl && (
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 truncate rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyLink()}
                  >
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-emerald-500" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" /> Copy
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
