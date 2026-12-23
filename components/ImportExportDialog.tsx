"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore, type ImportExportTab } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import {
  createDeck,
  db,
  ensureDefaultProfile,
  exportDatabasePayload,
  importSharedDeckPayload,
  restoreDatabasePayload,
} from "@/lib/db/database";
import { formatBackupFilename, parseBackupJson } from "@/lib/io/backup";
import { parseSharedDeckJson } from "@/lib/io/shareDeck";
import { parseApkgFile } from "@/lib/io/apkg";
import {
  downloadBlobFile,
  exportDeckToApkg,
  formatApkgFilename,
} from "@/lib/io/apkgExport";
import {
  downloadTextFile,
  mapRowsToCards,
  parseDelimited,
  serializeCardsToCsv,
  type Delimiter,
} from "@/lib/io/csv";
import { createInitialCardFields } from "@/lib/srs/sm2";
import type { BackupPayload, SharedDeckPayload } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export default function ImportExportDialog() {
  const isOpen = useAppStore((s) => s.isImportExportOpen);
  const initialTab = useAppStore((s) => s.importExportTab);
  const closeDialog = useAppStore((s) => s.closeImportExport);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);

  const [tab, setTab] = useState<ImportExportTab>(initialTab);

  // Backup state
  const [parsedBackup, setParsedBackup] = useState<BackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [backupError, setBackupError] = useState<string | null>(null);

  // Single-deck JSON import state
  const [parsedDeck, setParsedDeck] = useState<SharedDeckPayload | null>(null);
  const [deckJsonError, setDeckJsonError] = useState<string | null>(null);

  // .apkg import state
  const [apkgImporting, setApkgImporting] = useState(false);
  const [apkgError, setApkgError] = useState<string | null>(null);
  const [apkgSummary, setApkgSummary] = useState<string | null>(null);

  // CSV Import state
  const [csvText, setCsvText] = useState("");
  const [csvDelimiter, setCsvDelimiter] = useState<Delimiter | "auto">("auto");
  const [targetDeckId, setTargetDeckId] = useState("");
  const [frontIndex, setFrontIndex] = useState(0);
  const [backIndex, setBackIndex] = useState(1);
  const [tagsIndex, setTagsIndex] = useState<string>("none");
  const [skipHeader, setSkipHeader] = useState(true);
  const [csvError, setCsvError] = useState<string | null>(null);

  // CSV Export state
  const [exportDeckId, setExportDeckId] = useState<string>("all");

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setBackupError(null);
      setDeckJsonError(null);
      setApkgError(null);
      setApkgSummary(null);
      setCsvError(null);
      setParsedBackup(null);
      setParsedDeck(null);
      if (decks.length > 0 && !decks.some((d) => d.id === targetDeckId)) {
        setTargetDeckId(decks[0].id);
      }
    }
  }, [isOpen, initialTab, decks, targetDeckId]);

  const parsedCsv = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseDelimited(csvText, csvDelimiter === "auto" ? undefined : csvDelimiter);
  }, [csvText, csvDelimiter]);

  const columnCount = useMemo(() => {
    if (!parsedCsv || parsedCsv.rows.length === 0) return 0;
    return Math.max(...parsedCsv.rows.slice(0, 10).map((r) => r.length));
  }, [parsedCsv]);

  useEffect(() => {
    if (columnCount >= 3 && tagsIndex === "none") {
      setTagsIndex("2");
    } else if (columnCount < 3 && tagsIndex !== "none") {
      setTagsIndex("none");
    }
  }, [columnCount, tagsIndex]);

  const handleExportBackup = async () => {
    try {
      const payload = await exportDatabasePayload();
      downloadTextFile(
        formatBackupFilename(),
        JSON.stringify(payload, null, 2),
        "application/json"
      );
      toast("Full JSON backup exported", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupError(null);
    setParsedBackup(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseBackupJson(text);
    if (!res.ok) {
      setBackupError(res.error);
      return;
    }
    setParsedBackup(res.payload);
  };

  const handleRestore = async () => {
    if (!parsedBackup) return;
    if (
      restoreMode === "replace" &&
      !window.confirm("Replace ALL existing profiles, decks, cards, and history with this backup?")
    ) {
      return;
    }
    try {
      await restoreDatabasePayload(parsedBackup, restoreMode);
      const firstProfile = await ensureDefaultProfile();
      const stillExists = useAppStore.getState().activeProfileId
        ? await db.profiles.get(useAppStore.getState().activeProfileId!)
        : undefined;
      if (!stillExists) {
        setActiveProfileId(firstProfile.id);
      }
      toast(
        `Restored ${parsedBackup.cards.length} cards (${restoreMode} mode)`,
        "success"
      );
      setParsedBackup(null);
      closeDialog();
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Restore failed");
    }
  };

  const handleDeckJsonChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setDeckJsonError(null);
    setParsedDeck(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseSharedDeckJson(text);
    if (!res.ok) {
      setDeckJsonError(res.error);
      return;
    }
    setParsedDeck(res.payload);
  };

  const handleImportSharedDeck = async () => {
    if (!profile || !parsedDeck) return;
    try {
      const { deck, cardCount } = await importSharedDeckPayload(profile.id, parsedDeck);
      toast(`Imported "${deck.title}" (${cardCount} cards)`, "success");
      setParsedDeck(null);
      closeDialog();
    } catch (err) {
      setDeckJsonError(err instanceof Error ? err.message : "Import failed");
    }
  };

  const handleApkgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setApkgError(null);
    setApkgSummary(null);
    setApkgImporting(true);
    try {
      const parsed = await parseApkgFile(file);
      if (parsed.cards.length === 0) {
        setApkgError("No cards could be extracted from this .apkg package.");
        return;
      }

      // Create or reuse decks by name within current profile
      const existingDecks = await db.decks.where("profileId").equals(profile.id).toArray();
      const deckIdByName = new Map<string, string>();
      for (const d of existingDecks) {
        deckIdByName.set(d.title.toLowerCase(), d.id);
      }

      for (const deckName of parsed.deckNames) {
        if (!deckIdByName.has(deckName.toLowerCase())) {
          const created = await createDeck({
            profileId: profile.id,
            title: deckName,
            description: "Imported from Anki (.apkg)",
          });
          deckIdByName.set(deckName.toLowerCase(), created.id);
        }
      }

      const base = Date.now();
      await db.cards.bulkAdd(
        parsed.cards.map((c, i) => ({
          id: crypto.randomUUID(),
          profileId: profile.id,
          deckId: deckIdByName.get(c.deckName.toLowerCase())!,
          question: c.question,
          answer: c.answer,
          tags: c.tags,
          isStarred: false,
          suspended: false,
          cardType: c.cardType,
          clozeIndex: c.clozeIndex,
          ...createInitialCardFields(base + i),
          createdAt: base + i,
          updatedAt: base + i,
        }))
      );

      const summary = `Imported ${parsed.cards.length} cards across ${parsed.deckNames.length} deck(s)${
        parsed.mediaCount > 0 ? ` and ${parsed.mediaCount} image(s)` : ""
      }.`;
      setApkgSummary(summary);
      toast(summary, "success");
    } catch (err) {
      setApkgError(err instanceof Error ? err.message : "Failed to parse .apkg file");
    } finally {
      setApkgImporting(false);
      e.target.value = "";
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setCsvError(null);
  };

  const handleImportCsv = async () => {
    if (!profile || !parsedCsv) return;
    if (!targetDeckId) {
      setCsvError("Please create or select a target deck first.");
      return;
    }
    const mapped = mapRowsToCards(parsedCsv.rows, {
      frontIndex,
      backIndex,
      tagsIndex: tagsIndex === "none" ? null : Number(tagsIndex),
      skipHeader,
    });
    if (mapped.length === 0) {
      setCsvError("No valid rows found with both Front and Back populated.");
      return;
    }

    const base = Date.now();
    await db.cards.bulkAdd(
      mapped.map((m, i) => ({
        id: crypto.randomUUID(),
        profileId: profile.id,
        deckId: targetDeckId,
        question: m.question,
        answer: m.answer,
        tags: m.tags,
        isStarred: false,
        suspended: false,
        cardType: "basic" as const,
        ...createInitialCardFields(base + i),
        createdAt: base + i,
        updatedAt: base + i,
      }))
    );

    toast(`Imported ${mapped.length} cards`, "success");
    setCsvText("");
    closeDialog();
  };

  const handleExportCsv = async (delim: Delimiter) => {
    if (!profile) return;
    const cards =
      exportDeckId === "all"
        ? await db.cards.where("profileId").equals(profile.id).toArray()
        : await db.cards.where("deckId").equals(exportDeckId).toArray();

    if (cards.length === 0) {
      toast("No cards to export", "error");
      return;
    }
    const deckTitle =
      exportDeckId === "all"
        ? profile.name
        : decks.find((d) => d.id === exportDeckId)?.title ?? "deck";
    const safeName = deckTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const ext = delim === "\t" ? "tsv" : "csv";
    const mime = delim === "\t" ? "text/tab-separated-values" : "text/csv";

    downloadTextFile(
      `${safeName || "nascard"}-cards.${ext}`,
      serializeCardsToCsv(cards, delim),
      mime
    );
    toast(`Exported ${cards.length} cards to ${ext.toUpperCase()}`, "success");
  };

  const tabs: Array<[ImportExportTab, string]> = [
    ["backup", "JSON Backup"],
    ["deck-json", "Deck JSON"],
    ["apkg", "Anki .apkg"],
    ["csv-import", "CSV Import"],
    ["csv-export", "CSV Export"],
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="flex max-h-[88vh] w-[95vw] !max-w-2xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle>Import &amp; Export</DialogTitle>
          <DialogDescription>
            Back up your collection, import a friend&apos;s shared `.nascard.json` deck, import Anki `.apkg` packages, or use CSV/TSV.
          </DialogDescription>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/60 p-1 text-xs sm:text-sm">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex-1 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium cursor-pointer transition-colors",
                tab === id
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {tab === "backup" && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-4">
                <h3 className="text-sm font-semibold">Create Full Backup</h3>
                <p className="text-xs text-muted-foreground">
                  Downloads all profiles, decks, cards, scheduling progress, and review history as a single JSON file.
                </p>
                <div>
                  <Button onClick={() => void handleExportBackup()} size="sm">
                    <Download className="size-4" /> Download JSON Backup
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
                <h3 className="text-sm font-semibold">Restore from Backup</h3>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleBackupFileChange}
                  className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent cursor-pointer"
                />
                {backupError && <p className="text-sm text-destructive">{backupError}</p>}
                {parsedBackup && (
                  <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-3 text-sm">
                    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-muted-foreground">Profiles:</span>{" "}
                        <strong>{parsedBackup.profiles.length}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Decks:</span>{" "}
                        <strong>{parsedBackup.decks.length}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Cards:</span>{" "}
                        <strong>{parsedBackup.cards.length}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Reviews:</span>{" "}
                        <strong>{parsedBackup.reviews.length}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={restoreMode === "merge"}
                          onChange={() => setRestoreMode("merge")}
                        />
                        <span>Merge (upsert by ID)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={restoreMode === "replace"}
                          onChange={() => setRestoreMode("replace")}
                        />
                        <span className="text-destructive">Replace all local data</span>
                      </label>
                    </div>
                    <div>
                      <Button size="sm" onClick={() => void handleRestore()}>
                        <Upload className="size-4" /> Restore Backup
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "deck-json" && (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
              <h3 className="text-sm font-semibold">Import Shared Deck (`.nascard.json`)</h3>
              <p className="text-xs text-muted-foreground">
                Imports a single deck file shared by a friend into profile{" "}
                <strong>{profile?.name ?? "Default"}</strong> with fresh New cards.
              </p>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleDeckJsonChange}
                className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent cursor-pointer"
              />
              {deckJsonError && <p className="text-sm text-destructive">{deckJsonError}</p>}
              {parsedDeck && (
                <div className="flex flex-col gap-2 rounded-md border border-border bg-card p-3 text-sm">
                  <div className="font-semibold">{parsedDeck.deck.title}</div>
                  {parsedDeck.deck.description && (
                    <div className="text-xs text-muted-foreground">
                      {parsedDeck.deck.description}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    Contains <strong>{parsedDeck.cards.length}</strong> card(s)
                  </div>
                  <div>
                    <Button size="sm" onClick={() => void handleImportSharedDeck()}>
                      <Upload className="size-4" /> Import Deck
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "apkg" && (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
              <h3 className="text-sm font-semibold">Import Anki Deck Package (`.apkg`)</h3>
              <p className="text-xs text-muted-foreground">
                Parses `.apkg` archives entirely in your browser (using local WASM SQLite). Imports basic &amp; cloze notes, preserves nested deck names (`::`), converts basic HTML to Markdown, and stores embedded images offline in IndexedDB.
              </p>
              <input
                type="file"
                accept=".apkg,application/zip"
                disabled={apkgImporting}
                onChange={handleApkgFileChange}
                className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent cursor-pointer disabled:opacity-50"
              />
              {apkgImporting && (
                <p className="text-xs text-muted-foreground">
                  Unpacking .apkg and reading SQLite collection…
                </p>
              )}
              {apkgError && <p className="text-sm text-destructive">{apkgError}</p>}
              {apkgSummary && (
                <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-sm text-emerald-700 dark:text-emerald-300">
                  {apkgSummary}
                </p>
              )}
            </div>
          )}

          {tab === "csv-import" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label>Target Deck</Label>
                  {decks.length === 0 ? (
                    <p className="text-xs text-destructive">Create a deck first.</p>
                  ) : (
                    <Select value={targetDeckId} onValueChange={setTargetDeckId}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Choose deck" />
                      </SelectTrigger>
                      <SelectContent>
                        {decks.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Delimiter</Label>
                  <Select
                    value={csvDelimiter}
                    onValueChange={(v) => setCsvDelimiter(v as Delimiter | "auto")}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto-detect</SelectItem>
                      <SelectItem value=",">Comma (,)</SelectItem>
                      <SelectItem value={"\t"}>Tab (TSV)</SelectItem>
                      <SelectItem value=";">Semicolon (;)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Upload CSV/TSV or paste text below</Label>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                  onChange={handleCsvFileChange}
                  className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent cursor-pointer"
                />
                <textarea
                  value={csvText}
                  onChange={(e) => {
                    setCsvText(e.target.value);
                    setCsvError(null);
                  }}
                  rows={4}
                  placeholder={`Front,Back,Tags\n"What is DNS?","Domain Name System","networking"`}
                  className="rounded-md border border-input bg-background p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              {parsedCsv && parsedCsv.rows.length > 0 && (
                <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/30 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      Detected <strong>{parsedCsv.rows.length}</strong> rows (delimiter:{" "}
                      <code>{parsedCsv.delimiter === "\t" ? "\\t" : parsedCsv.delimiter}</code>)
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skipHeader}
                        onChange={(e) => setSkipHeader(e.target.checked)}
                      />
                      <span>Skip header row</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="flex flex-col gap-1">
                      <Label className="text-xs">Front column</Label>
                      <Select
                        value={String(frontIndex)}
                        onValueChange={(v) => setFrontIndex(Number(v))}
                      >
                        <SelectTrigger className="w-full" size="sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: columnCount }).map((_, idx) => (
                            <SelectItem key={idx} value={String(idx)}>
                              Col {idx + 1}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-xs">Back column</Label>
                      <Select
                        value={String(backIndex)}
                        onValueChange={(v) => setBackIndex(Number(v))}
                      >
                        <SelectTrigger className="w-full" size="sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: columnCount }).map((_, idx) => (
                            <SelectItem key={idx} value={String(idx)}>
                              Col {idx + 1}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-xs">Tags column</Label>
                      <Select value={tagsIndex} onValueChange={setTagsIndex}>
                        <SelectTrigger className="w-full" size="sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          {Array.from({ length: columnCount }).map((_, idx) => (
                            <SelectItem key={idx} value={String(idx)}>
                              Col {idx + 1}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="max-h-36 overflow-auto rounded border border-border bg-card">
                    <table className="w-full text-xs">
                      <tbody>
                        {parsedCsv.rows.slice(0, 5).map((r, ri) => (
                          <tr
                            key={ri}
                            className={cn(
                              "border-b border-border last:border-0",
                              ri === 0 && skipHeader && "bg-muted/60 text-muted-foreground line-through"
                            )}
                          >
                            {Array.from({ length: columnCount }).map((_, ci) => (
                              <td key={ci} className="max-w-[160px] truncate px-2 py-1">
                                {r[ci] ?? ""}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {csvError && <p className="text-sm text-destructive">{csvError}</p>}

              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={!parsedCsv || decks.length === 0}
                  onClick={() => void handleImportCsv()}
                >
                  <Upload className="size-4" /> Import Cards
                </Button>
              </div>
            </div>
          )}

          {tab === "csv-export" && (
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex flex-col gap-1.5">
                <Label>Select Deck</Label>
                <Select value={exportDeckId} onValueChange={setExportDeckId}>
                  <SelectTrigger className="w-full sm:w-72">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All decks in {profile?.name ?? "profile"}</SelectItem>
                    {decks.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void handleExportCsv(",")}>
                  <Download className="size-4" /> Export CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handleExportCsv("\t")}>
                  <Download className="size-4" /> Export TSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    if (!profile) return;
                    const targetDecks =
                      exportDeckId === "all"
                        ? decks
                        : decks.filter((d) => d.id === exportDeckId);
                    const cards =
                      exportDeckId === "all"
                        ? await db.cards.where("profileId").equals(profile.id).toArray()
                        : await db.cards.where("deckId").equals(exportDeckId).toArray();
                    if (cards.length === 0) {
                      toast("No cards to export", "error");
                      return;
                    }
                    try {
                      toast("Building .apkg package…", "info");
                      const blob = await exportDeckToApkg(targetDecks, cards);
                      const label =
                        exportDeckId === "all"
                          ? profile.name
                          : targetDecks[0]?.title ?? "deck";
                      downloadBlobFile(formatApkgFilename(label), blob);
                      toast(`Exported ${cards.length} cards to .apkg`, "success");
                    } catch (err) {
                      toast(err instanceof Error ? err.message : "Export failed", "error");
                    }
                  }}
                >
                  <Download className="size-4" /> Export Anki (.apkg)
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
