"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AppDialog from "./AppDialog";
import Disclosure from "./Disclosure";
import SelectField from "./SelectField";
import { FilePickerButton } from "./common";
import { confirmAction } from "@/store/confirmStore";
import { useAppStore, type ImportExportTab } from "@/store/appStore";
import { createBackup } from "./logic/handleKeyboard";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import {
  createDeck,
  db,
  ensureDefaultProfile,
  importSharedDeckPayload,
  restoreDatabase,
} from "@/lib/db/database";
import { parseBackupJson, parseBackupZip, type ParsedBackup } from "@/lib/io/backup";
import { saveFile } from "@/lib/io/saveFile";
import { parseSharedDeckJson } from "@/lib/io/shareDeck";
import { parseApkgFile } from "@/lib/io/apkg";
import {
  exportDeckToApkg,
  formatApkgFilename,
} from "@/lib/io/apkgExport";
import {
  mapRowsToCards,
  parseDelimited,
  serializeCardsToCsv,
  type Delimiter,
} from "@/lib/io/csv";
import { createInitialCardFields } from "@/lib/srs/sm2";
import type { SharedDeckPayload } from "@/lib/db/types";
import { cn } from "@/lib/utils";

type ExportFormat = "apkg" | "csv" | "tsv";

const EXPORT_FORMATS: Array<{ value: ExportFormat; label: string }> = [
  { value: "apkg", label: "Anki (.apkg)" },
  { value: "csv", label: "Spreadsheet (.csv)" },
  { value: "tsv", label: "Tab-separated (.tsv)" },
];

const NEW_DECK = "new";

const DELIMITER_OPTIONS: Array<{ value: Delimiter | "auto"; label: string }> = [
  { value: "auto", label: "Auto-detect" },
  { value: ",", label: "Comma (,)" },
  { value: "\t", label: "Tab (TSV)" },
  { value: ";", label: "Semicolon (;)" },
];

export default function ImportExportDialog() {
  const isOpen = useAppStore((s) => s.isImportExportOpen);
  const initialTab = useAppStore((s) => s.importExportTab);
  const closeDialog = useAppStore((s) => s.closeImportExport);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);

  const [tab, setTab] = useState<ImportExportTab>(initialTab);

  const [importError, setImportError] = useState<string | null>(null);
  const [isPasting, setIsPasting] = useState(false);
  const [apkgImporting, setApkgImporting] = useState(false);

  // What the chosen file turned out to be
  const [parsedBackup, setParsedBackup] = useState<ParsedBackup | null>(null);
  const [parsedDeck, setParsedDeck] = useState<SharedDeckPayload | null>(null);
  const [csvText, setCsvText] = useState("");

  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");

  // CSV options
  const [csvDelimiter, setCsvDelimiter] = useState<Delimiter | "auto">("auto");
  const [chosenDeckId, setChosenDeckId] = useState("");
  const [newDeckTitle, setNewDeckTitle] = useState("Imported cards");
  const [frontIndex, setFrontIndex] = useState(0);
  const [backIndex, setBackIndex] = useState(1);
  const [tagsIndex, setTagsIndex] = useState<string>("none");
  const [skipHeader, setSkipHeader] = useState(true);

  // Export options
  const [exportDeckId, setExportDeckId] = useState<string>("all");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("apkg");

  const targetDeckId =
    chosenDeckId === NEW_DECK || decks.some((d) => d.id === chosenDeckId)
      ? chosenDeckId
      : decks[0]?.id ?? NEW_DECK;

  const clearImport = () => {
    setImportError(null);
    setIsPasting(false);
    setParsedBackup(null);
    setParsedDeck(null);
    setCsvText("");
    setCsvDelimiter("auto");
    setFrontIndex(0);
    setBackIndex(1);
    setRestoreMode("merge");
    setNewDeckTitle("Imported cards");
  };

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      clearImport();
    }
  }, [isOpen, initialTab]);

  const parsedCsv = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseDelimited(csvText, csvDelimiter === "auto" ? undefined : csvDelimiter);
  }, [csvText, csvDelimiter]);

  const columnCount = useMemo(() => {
    if (!parsedCsv || parsedCsv.rows.length === 0) return 0;
    return Math.max(...parsedCsv.rows.slice(0, 10).map((r) => r.length));
  }, [parsedCsv]);

  useEffect(() => {
    setTagsIndex(columnCount >= 3 ? "2" : "none");
  }, [columnCount]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    clearImport();

    try {
      const name = file.name.toLowerCase();
      if (name.endsWith(".apkg")) {
        await importApkg(file);
      } else if (name.endsWith(".zip")) {
        const res = await parseBackupZip(file);
        if (res.ok) setParsedBackup(res);
        else setImportError(res.error);
      } else if (name.endsWith(".json")) {
        readJson(await file.text());
      } else {
        setNewDeckTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 100) || "Imported cards");
        const text = await file.text();
        if (text.trim()) setCsvText(text);
        else setImportError("This file is empty.");
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Could not read this file");
    } finally {
      // Lets the same file be chosen again
      input.value = "";
    }
  };

  const readJson = (text: string) => {
    let isBackup = false;
    try {
      const json: unknown = JSON.parse(text);
      isBackup = typeof json === "object" && json !== null && "profiles" in json;
    } catch {
      // The parser below reports invalid JSON
    }
    if (isBackup) {
      const res = parseBackupJson(text);
      if (res.ok) setParsedBackup(res);
      else setImportError(res.error);
    } else {
      const res = parseSharedDeckJson(text);
      if (res.ok) setParsedDeck(res.payload);
      else setImportError(res.error);
    }
  };

  const handleRestore = async () => {
    if (!parsedBackup) return;
    if (restoreMode === "replace") {
      const confirmed = await confirmAction({
        title: "Replace all data?",
        message:
          "Every existing profile, subject, card and review will be deleted and replaced with this backup. This cannot be undone.",
        confirmLabel: "Replace everything",
        destructive: true,
      });
      if (!confirmed) return;
    }
    try {
      const restored = await restoreDatabase(
        parsedBackup.payload,
        parsedBackup.media,
        restoreMode
      );
      if (restoreMode === "replace") {
        // Everything here now comes from that backup, so it counts as the latest one
        const madeAt = Date.parse(parsedBackup.payload.exportedAt);
        if (Number.isFinite(madeAt)) useAppStore.getState().setLastBackupAt(madeAt);
      }
      const firstProfile = await ensureDefaultProfile();
      const stillExists = useAppStore.getState().activeProfileId
        ? await db.profiles.get(useAppStore.getState().activeProfileId!)
        : undefined;
      if (!stillExists) {
        setActiveProfileId(firstProfile.id);
      }
      toast(
        restored > 0
          ? `Restored ${restored} ${restored === 1 ? "card" : "cards"}`
          : "Your cards were already up to date",
        "success"
      );
      setParsedBackup(null);
      closeDialog();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Restore failed");
    }
  };

  const handleImportSharedDeck = async () => {
    if (!profile || !parsedDeck) return;
    try {
      const { deck, cardCount } = await importSharedDeckPayload(profile.id, parsedDeck);
      toast(`Imported "${deck.title}" (${cardCount} cards)`, "success");
      setParsedDeck(null);
      closeDialog();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    }
  };

  const importApkg = async (file: File) => {
    if (!profile) return;
    setApkgImporting(true);
    try {
      const parsed = await parseApkgFile(file);
      if (parsed.cards.length === 0) {
        setImportError("No cards could be extracted from this .apkg package.");
        return;
      }

      // Create or reuse decks by name within current profile
      const deckIdByName = new Map<string, string>();
      for (const deckName of parsed.deckNames) {
        const name = deckName.toLowerCase();
        // Looked up every time, because creating "A::B" also creates "A"
        const decksNow = await db.decks.where("profileId").equals(profile.id).toArray();
        const deck =
          decksNow.find((d) => d.title.toLowerCase() === name) ??
          (await createDeck({
            profileId: profile.id,
            title: deckName,
            description: "Imported from Anki (.apkg)",
          }));
        deckIdByName.set(name, deck.id);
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

      const summary = `Imported ${parsed.cards.length} cards across ${parsed.deckNames.length} Anki deck(s)${
        parsed.mediaCount > 0 ? ` and ${parsed.mediaCount} image(s)` : ""
      }.`;
      toast(summary, "success");
      closeDialog();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to parse .apkg file");
    } finally {
      setApkgImporting(false);
    }
  };

  const handleImportCsv = async () => {
    if (!profile || !parsedCsv) return;
    const mapped = mapRowsToCards(parsedCsv.rows, {
      frontIndex,
      backIndex,
      tagsIndex: tagsIndex === "none" ? null : Number(tagsIndex),
      skipHeader,
    });
    if (mapped.length === 0) {
      setImportError("No valid rows found with both Front and Back populated.");
      return;
    }

    try {
      let deckId = targetDeckId;
      if (deckId === NEW_DECK) {
        const sameName = decks.find((d) => d.title.toLowerCase() === newDeckTitle.toLowerCase());
        deckId =
          sameName?.id ??
          (await createDeck({ profileId: profile.id, title: newDeckTitle, description: "" })).id;
      }

      const base = Date.now();
      await db.cards.bulkAdd(
        mapped.map((m, i) => ({
          id: crypto.randomUUID(),
          profileId: profile.id,
          deckId,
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
      closeDialog();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    }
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
        : decks.find((d) => d.id === exportDeckId)?.title ?? "cards";
    const safeName = deckTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const ext = delim === "\t" ? "tsv" : "csv";
    const mime = delim === "\t" ? "text/tab-separated-values" : "text/csv";

    const saved = await saveFile(
      `${safeName || "nascard"}-cards.${ext}`,
      serializeCardsToCsv(cards, delim),
      mime
    );
    if (saved) toast(`Exported ${cards.length} cards`, "success");
  };

  const handleExportApkg = async () => {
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
    const blob = await exportDeckToApkg(targetDecks, cards);
    const label =
      exportDeckId === "all"
        ? profile.name
        : targetDecks[0]?.title ?? "cards";
    const saved = await saveFile(formatApkgFilename(label), blob);
    if (saved) toast(`Exported ${cards.length} cards`, "success");
  };

  const handleExport = async () => {
    try {
      if (exportFormat === "apkg") await handleExportApkg();
      else await handleExportCsv(exportFormat === "tsv" ? "\t" : ",");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  const deckOptions = decks.map((d) => ({ value: d.id, label: d.title }));
  const columnOptions = Array.from({ length: columnCount }, (_, idx) => ({
    value: String(idx),
    label: `Column ${idx + 1}`,
  }));

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title="Import & export"
      fullScreenOnMobile
    >
      <Tabs
        value={tab}
        onChange={(_, next: ImportExportTab) => setTab(next)}
        variant="fullWidth"
        aria-label="Import or export"
        className="shrink-0 border-b border-border"
      >
        <Tab value="import" label="Import" id="io-tab-import" aria-controls="io-panel" />
        <Tab value="export" label="Export" id="io-tab-export" aria-controls="io-panel" />
      </Tabs>

      <div
        role="tabpanel"
        id="io-panel"
        aria-labelledby={`io-tab-${tab}`}
        className="flex min-h-64 flex-col gap-5 pt-2"
      >
        {tab === "import" && (
          <>
            <Typography variant="body2" color="textSecondary">
              .apkg, .json, .zip, .csv or .tsv
            </Typography>
            <div className="flex flex-wrap items-center gap-2">
              <FilePickerButton
                label="Choose file"
                accept=".apkg,.zip,.json,.csv,.tsv,.txt"
                disabled={apkgImporting}
                onChange={(e) => void handleFileChange(e)}
              />
              {!isPasting && !apkgImporting && (
                <Button
                  onClick={() => {
                    clearImport();
                    setIsPasting(true);
                  }}
                >
                  Paste text
                </Button>
              )}
            </div>

            {apkgImporting && (
              <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                Importing Anki deck…
                <LinearProgress aria-label="Importing Anki deck" />
              </div>
            )}

            {parsedBackup && (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm">
                  Backup with {parsedBackup.payload.decks.length} subjects and topics,{" "}
                  {parsedBackup.payload.cards.length} cards and {parsedBackup.media?.length ?? 0}{" "}
                  images or audio files.
                </p>
                {parsedBackup.media === null && (
                  <Alert severity="info">
                    This older backup has no images or audio. Those already on this device are kept.
                  </Alert>
                )}
                {parsedBackup.missingMedia > 0 && (
                  <Alert severity="warning">
                    {parsedBackup.missingMedia} images or audio files are missing from this backup.
                  </Alert>
                )}
                <RadioGroup
                  value={restoreMode}
                  onChange={(_, next) => setRestoreMode(next as "merge" | "replace")}
                  aria-label="Restore mode"
                >
                  <FormControlLabel
                    value="merge"
                    control={<Radio size="small" />}
                    label="Merge, keeping the newer version of each card"
                  />
                  <FormControlLabel
                    value="replace"
                    control={<Radio size="small" color="error" />}
                    label="Replace all data on this device"
                  />
                </RadioGroup>
                <Button variant="contained" onClick={() => void handleRestore()}>
                  Restore backup
                </Button>
              </div>
            )}

            {parsedDeck && (
              <div className="flex flex-col items-start gap-3">
                <div className="text-sm">
                  <div className="font-medium">{parsedDeck.deck.title}</div>
                  <div className="text-muted-foreground">{parsedDeck.cards.length} cards</div>
                </div>
                <Button variant="contained" onClick={() => void handleImportSharedDeck()}>
                  Import deck
                </Button>
              </div>
            )}

            {isPasting && (
              <TextField
                label="One card per line"
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setImportError(null);
                }}
                multiline
                rows={4}
                autoFocus
                placeholder="Front, Back, Tags"
                slotProps={{ htmlInput: { className: "font-mono text-sm" } }}
              />
            )}

            {parsedCsv && parsedCsv.rows.length > 0 && (
              <>
                <SelectField
                  id="csv-deck"
                  label="Add to"
                  value={targetDeckId}
                  onChange={setChosenDeckId}
                  options={[...deckOptions, { value: NEW_DECK, label: `New subject: ${newDeckTitle}` }]}
                />
                <div>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={skipHeader}
                        onChange={(e) => setSkipHeader(e.target.checked)}
                      />
                    }
                    label="First row is a header"
                    slotProps={{ typography: { variant: "body2" } }}
                  />
                <div
                  role="region"
                  aria-label="File preview"
                  tabIndex={0}
                  className="max-h-36 overflow-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <tbody>
                      {parsedCsv.rows.slice(0, 5).map((r, ri) => (
                        <tr
                          key={ri}
                          className={cn(
                            "border-b border-border last:border-0",
                            ri === 0 && skipHeader && "text-muted-foreground line-through"
                          )}
                        >
                          {Array.from({ length: columnCount }).map((_, ci) => (
                            <td key={ci} className="max-w-40 truncate px-3 py-1.5">
                              {r[ci] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </div>
                <Disclosure label="Adjust columns">
                  <div className="grid grid-cols-2 gap-4">
                    <SelectField
                      label="Front"
                      value={String(frontIndex)}
                      onChange={(v) => setFrontIndex(Number(v))}
                      options={columnOptions}
                    />
                    <SelectField
                      label="Back"
                      value={String(backIndex)}
                      onChange={(v) => setBackIndex(Number(v))}
                      options={columnOptions}
                    />
                    <SelectField
                      label="Tags"
                      value={tagsIndex}
                      onChange={setTagsIndex}
                      options={[{ value: "none", label: "None" }, ...columnOptions]}
                    />
                    <SelectField
                      id="csv-delimiter"
                      label="Separator"
                      value={csvDelimiter}
                      onChange={setCsvDelimiter}
                      options={DELIMITER_OPTIONS}
                    />
                  </div>
                </Disclosure>
                <Button
                  variant="contained"
                  className="self-start"
                  onClick={() => void handleImportCsv()}
                >
                  Import cards
                </Button>
              </>
            )}

            {importError && <Alert severity="error">{importError}</Alert>}
          </>
        )}

        {tab === "export" && (
          <>
            <SelectField
              id="export-deck"
              label="Subject"
              value={exportDeckId}
              onChange={setExportDeckId}
              options={[{ value: "all", label: "All subjects" }, ...deckOptions]}
            />
            <SelectField
              id="export-format"
              label="Format"
              value={exportFormat}
              onChange={setExportFormat}
              options={EXPORT_FORMATS}
            />
            <Button variant="contained" className="self-start" onClick={() => void handleExport()}>
              Export
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <Typography variant="h3">Full backup</Typography>
              <Button variant="tonal" onClick={() => void createBackup()}>
                Back up now
              </Button>
            </div>
          </>
        )}
      </div>
    </AppDialog>
  );
}
