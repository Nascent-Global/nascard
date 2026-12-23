"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Image as ImageIcon, Music, Star, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import MarkdownEditor from "./MarkdownEditor";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import { db, createCard, saveMediaBlob, updateCard } from "@/lib/db/database";
import { extractClozeIndices } from "@/lib/srs/cloze";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

type NoteMode = "basic" | "basic-reverse" | "cloze" | "type";

export default function CardEditorDialog() {
  const isOpen = useAppStore((s) => s.isCardDialogOpen);
  const editingCardId = useAppStore((s) => s.editingCardId);
  const defaultCardDeckId = useAppStore((s) => s.defaultCardDeckId);
  const closeDialog = useAppStore((s) => s.closeCardDialog);
  const openOcclusionDialog = useAppStore((s) => s.openOcclusionDialog);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const editingCard = useLiveQuery(
    () => (editingCardId ? db.cards.get(editingCardId) : undefined),
    [editingCardId]
  );

  // Existing tags for quick suggestion
  const allProfileTags = useLiveQuery(async () => {
    if (!profile?.id) return [];
    const cards = await db.cards.where("profileId").equals(profile.id).toArray();
    const set = new Set<string>();
    for (const c of cards) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [profile?.id]);

  const [deckId, setDeckId] = useState("");
  const [noteMode, setNoteMode] = useState<NoteMode>("basic");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [isStarred, setIsStarred] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [audioMediaId, setAudioMediaId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const isEditMode = Boolean(editingCardId);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setTagInput("");

    if (editingCardId && editingCard) {
      setDeckId(editingCard.deckId);
      setNoteMode(
        editingCard.cardType === "cloze"
          ? "cloze"
          : editingCard.cardType === "type"
            ? "type"
            : "basic"
      );
      setQuestion(editingCard.question);
      setAnswer(editingCard.answer);
      setTags(editingCard.tags);
      setIsStarred(editingCard.isStarred);
      setSuspended(editingCard.suspended);
      setAudioMediaId(editingCard.audioMediaId);
    } else if (!editingCardId) {
      setNoteMode("basic");
      setQuestion("");
      setAnswer("");
      setTags([]);
      setIsStarred(false);
      setSuspended(false);
      setAudioMediaId(undefined);
      const preferred =
        defaultCardDeckId && decks.some((d) => d.id === defaultCardDeckId)
          ? defaultCardDeckId
          : decks[0]?.id ?? "";
      setDeckId(preferred);
    }
  }, [isOpen, editingCardId, editingCard, defaultCardDeckId, decks]);

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, "");
    if (!cleaned) return;
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  };

  const suggestedTags = useMemo(() => {
    if (!allProfileTags) return [];
    return allProfileTags
      .filter((t) => !tags.some((existing) => existing.toLowerCase() === t.toLowerCase()))
      .filter((t) =>
        tagInput.trim() ? t.toLowerCase().includes(tagInput.trim().toLowerCase()) : true
      )
      .slice(0, 6);
  }, [allProfileTags, tags, tagInput]);

  const clozeIndices = useMemo(() => extractClozeIndices(question), [question]);

  const handleSave = async (closeAfter: boolean) => {
    if (!profile) return;
    if (!deckId) {
      setError("Please create or select a deck first.");
      return;
    }
    if (!question.trim()) {
      setError(noteMode === "cloze" ? "Cloze text cannot be empty." : "Front content cannot be empty.");
      return;
    }
    if (noteMode === "cloze" && clozeIndices.length === 0) {
      setError("Add at least one cloze deletion like {{c1::answer}}.");
      return;
    }
    if (noteMode !== "cloze" && !answer.trim()) {
      setError("Back content cannot be empty.");
      return;
    }

    const finalTags = tagInput.trim()
      ? [...tags, tagInput.trim().replace(/^#/, "")]
      : tags;

    setSaving(true);
    setError(null);
    try {
      if (isEditMode && editingCardId) {
        await updateCard(editingCardId, {
          deckId,
          question,
          answer,
          tags: finalTags,
          isStarred,
          suspended,
          audioMediaId,
          cardType:
            editingCard?.cardType === "occlusion"
              ? "occlusion"
              : noteMode === "cloze"
                ? "cloze"
                : noteMode === "type"
                  ? "type"
                  : "basic",
          clozeIndex:
            noteMode === "cloze"
              ? editingCard?.clozeIndex && clozeIndices.includes(editingCard.clozeIndex)
                ? editingCard.clozeIndex
                : clozeIndices[0]
              : undefined,
        });
        toast("Card updated", "success");
        closeDialog();
      } else if (noteMode === "cloze") {
        const groupId = crypto.randomUUID();
        for (const idx of clozeIndices) {
          await createCard({
            profileId: profile.id,
            deckId,
            question,
            answer,
            tags: finalTags,
            isStarred,
            audioMediaId,
            cardType: "cloze",
            clozeIndex: idx,
            noteGroupId: groupId,
          });
        }
        toast(
          `Added ${clozeIndices.length} cloze ${clozeIndices.length === 1 ? "card" : "cards"}`,
          "success"
        );
        if (closeAfter) {
          closeDialog();
        } else {
          setQuestion("");
          setAnswer("");
          setTagInput("");
          setIsStarred(false);
          setAudioMediaId(undefined);
          requestAnimationFrame(() => frontRef.current?.focus());
        }
      } else if (noteMode === "basic-reverse") {
        const groupId = crypto.randomUUID();
        await createCard({
          profileId: profile.id,
          deckId,
          question,
          answer,
          tags: finalTags,
          isStarred,
          audioMediaId,
          cardType: "basic",
          noteGroupId: groupId,
        });
        await createCard({
          profileId: profile.id,
          deckId,
          question: answer,
          answer: question,
          tags: finalTags,
          isStarred,
          audioMediaId,
          cardType: "basic",
          noteGroupId: groupId,
        });
        toast("Added Front→Back and Reverse cards", "success");
        if (closeAfter) {
          closeDialog();
        } else {
          setQuestion("");
          setAnswer("");
          setTagInput("");
          setIsStarred(false);
          setAudioMediaId(undefined);
          requestAnimationFrame(() => frontRef.current?.focus());
        }
      } else {
        await createCard({
          profileId: profile.id,
          deckId,
          question,
          answer,
          tags: finalTags,
          isStarred,
          audioMediaId,
          cardType: noteMode === "type" ? "type" : "basic",
        });
        toast("Card added", "success");
        if (closeAfter) {
          closeDialog();
        } else {
          setQuestion("");
          setAnswer("");
          setTagInput("");
          setIsStarred(false);
          setAudioMediaId(undefined);
          requestAnimationFrame(() => frontRef.current?.focus());
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="flex max-h-[92vh] w-[95vw] !max-w-4xl flex-col gap-3 overflow-hidden p-4">
        <DialogHeader className="flex-row items-center justify-between space-y-0 pr-6">
          <DialogTitle>{isEditMode ? "Edit Card" : "Add Card"}</DialogTitle>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsStarred((s) => !s)}
              title="Star card"
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs cursor-pointer transition-colors",
                isStarred
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <Star className={cn("size-3.5", isStarred && "fill-current")} />
              <span>{isStarred ? "Starred" : "Star"}</span>
            </button>
            {isEditMode && (
              <button
                type="button"
                onClick={() => setSuspended((s) => !s)}
                className={cn(
                  "rounded-md border px-2 py-1 text-xs cursor-pointer transition-colors",
                  suspended
                    ? "border-orange-500/40 bg-orange-500/10 text-orange-500"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {suspended ? "Suspended" : "Active"}
              </button>
            )}
          </div>
        </DialogHeader>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          {/* Deck & Note Type selectors */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="card-deck" className="text-sm font-semibold">
                Deck
              </Label>
              {decks.length === 0 ? (
                <p className="text-sm text-destructive">Create a deck first.</p>
              ) : (
                <Select value={deckId} onValueChange={setDeckId}>
                  <SelectTrigger id="card-deck" className="w-56">
                    <SelectValue placeholder="Select a deck" />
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

            <div className="flex items-center gap-2">
              <Label htmlFor="card-type" className="text-sm font-semibold">
                Type
              </Label>
              <Select
                value={noteMode}
                onValueChange={(v) => setNoteMode(v as NoteMode)}
              >
                <SelectTrigger id="card-type" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basic">Basic</SelectItem>
                  {!isEditMode && (
                    <SelectItem value="basic-reverse">Basic + Reverse</SelectItem>
                  )}
                  <SelectItem value="cloze">Cloze Deletion</SelectItem>
                  <SelectItem value="type">Type-in-the-Answer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {!isEditMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const chosen = deckId;
                  closeDialog();
                  openOcclusionDialog(chosen || null);
                }}
              >
                <ImageIcon className="size-3.5" /> Image Occlusion
              </Button>
            )}

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const saved = await saveMediaBlob(file, file.name);
                setAudioMediaId(saved.id);
                toast("Audio attached (stored offline)", "success");
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => audioInputRef.current?.click()}
            >
              <Music className="size-3.5" /> {audioMediaId ? "Replace Audio" : "Attach Audio"}
            </Button>
            {audioMediaId && (
              <div className="flex items-center gap-1.5">
                <AudioAttachmentPlayer mediaId={audioMediaId} />
                <button
                  type="button"
                  onClick={() => setAudioMediaId(undefined)}
                  className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive cursor-pointer"
                  title="Remove audio"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Front / Cloze Text */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="card-front" className="text-sm font-semibold">
                {noteMode === "cloze" ? "Text (use {{c1::answer}} or {{c1::answer::hint}})" : "Front"}
              </Label>
              {noteMode === "cloze" && clozeIndices.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {isEditMode
                    ? `Active cloze: c${editingCard?.clozeIndex ?? clozeIndices[0]}`
                    : `Will create ${clozeIndices.length} card(s): ${clozeIndices.map((i) => `c${i}`).join(", ")}`}
                </span>
              )}
            </div>
            <MarkdownEditor
              id="card-front"
              value={question}
              onChange={setQuestion}
              placeholder={
                noteMode === "cloze"
                  ? "The capital of Nepal is {{c1::Kathmandu::city}}."
                  : "Question or prompt… (supports Markdown, `code`, $math$)"
              }
              minHeightClass="min-h-[82px] max-h-[120px]"
              defaultMode="split"
              autoFocus
              inputRef={frontRef}
              onSubmitShortcut={() => void handleSave(isEditMode)}
            />
          </div>

          {/* Back / Extra */}
          <div className="flex flex-col gap-1">
            <Label htmlFor="card-back" className="text-sm font-semibold">
              {noteMode === "cloze" ? "Extra (optional note shown on back)" : "Back"}
            </Label>
            <MarkdownEditor
              id="card-back"
              value={answer}
              onChange={setAnswer}
              placeholder={
                noteMode === "cloze"
                  ? "Optional extra context, formula, or image…"
                  : "Answer, explanation, code snippet, table, or $$formula$$…"
              }
              minHeightClass="min-h-[104px] max-h-[160px]"
              defaultMode="split"
              onSubmitShortcut={() => void handleSave(isEditMode)}
            />
          </div>

          {/* Tags */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="card-tags" className="text-sm font-semibold">
              Tags
            </Label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring/40">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={`Remove tag ${tag}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <Input
                id="card-tags"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "," || e.key === " ") {
                    if (tagInput.trim()) {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
                    setTags((prev) => prev.slice(0, -1));
                  }
                }}
                placeholder="Type tag and press Enter…"
                className="h-7 flex-1 min-w-[140px] border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
              />
            </div>
            {suggestedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span>Suggestions:</span>
                {suggestedTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => addTag(t)}
                    className="rounded border border-border px-1.5 py-0.5 hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    +{t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter className="flex-row items-center justify-between border-t border-border pt-3 sm:justify-between">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Tip: Press <kbd className="rounded border border-border px-1 py-0.5 font-mono">Ctrl+Enter</kbd> to save · paste/drop images to attach offline
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            {!isEditMode && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving || decks.length === 0}
                onClick={() => void handleSave(true)}
              >
                Save &amp; Close
              </Button>
            )}
            <Button
              type="button"
              disabled={saving || decks.length === 0}
              onClick={() => void handleSave(isEditMode)}
            >
              {saving ? "Saving…" : isEditMode ? "Save Changes" : "Add Card"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
