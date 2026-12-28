"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import AudioFileIcon from "@mui/icons-material/AudioFileOutlined";
import CloseIcon from "@mui/icons-material/Close";
import AppDialog from "./AppDialog";
import Disclosure from "./Disclosure";
import SelectField from "./SelectField";
import MarkdownEditor, { type MarkdownEditorHandle } from "./MarkdownEditor";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import { db, createCard, saveMediaBlob, updateCard } from "@/lib/db/database";
import { extractClozeIndices } from "@/lib/srs/cloze";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";

type NoteMode = "basic" | "basic-reverse" | "cloze" | "type";

const NOTE_MODE_OPTIONS: Array<{ value: NoteMode | "occlusion"; label: string }> = [
  { value: "basic", label: "Basic" },
  { value: "basic-reverse", label: "Basic + reverse" },
  { value: "cloze", label: "Cloze deletion" },
  { value: "type", label: "Type-in answer" },
];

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
  const frontRef = useRef<MarkdownEditorHandle>(null);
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
      setDeckId(defaultCardDeckId ?? "");
    }
  }, [isOpen, editingCardId, editingCard, defaultCardDeckId]);

  // Apart from the reset above: decks can load or change while someone is typing, and that must
  // not clear the card
  useEffect(() => {
    if (!isOpen || editingCardId || decks.length === 0) return;
    setDeckId((prev) => (decks.some((d) => d.id === prev) ? prev : decks[0].id));
  }, [isOpen, editingCardId, decks]);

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

  const handleModeChange = (mode: NoteMode | "occlusion") => {
    if (mode !== "occlusion") {
      setNoteMode(mode);
      return;
    }
    // Image occlusion has its own editor. Let the dropdown close first.
    setTimeout(() => {
      closeDialog();
      openOcclusionDialog(deckId || null);
    }, 0);
  };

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
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title={isEditMode ? "Edit card" : "Add card"}
      fullScreenOnMobile
      actions={
        <>
          {isEditMode && <Button onClick={closeDialog}>Cancel</Button>}
          {!isEditMode && (
            <Button
              variant="tonal"
              disabled={saving || decks.length === 0}
              onClick={() => void handleSave(true)}
            >
              Save &amp; close
            </Button>
          )}
          <Button
            variant="contained"
            disabled={saving || decks.length === 0}
            onClick={() => void handleSave(isEditMode)}
          >
            {saving ? "Saving…" : isEditMode ? "Save changes" : "Add card"}
          </Button>
        </>
      }
    >
      {decks.length === 0 && <Alert severity="warning">Create a deck first.</Alert>}

      {/* Deck & Note Type selectors */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          id="card-deck"
          label="Deck"
          value={deckId}
          onChange={setDeckId}
          options={decks.map((d) => ({ value: d.id, label: d.title }))}
        />
        <SelectField
          id="card-type"
          label="Type"
          value={noteMode}
          onChange={handleModeChange}
          options={
            isEditMode
              ? NOTE_MODE_OPTIONS.filter((o) => o.value !== "basic-reverse")
              : [...NOTE_MODE_OPTIONS, { value: "occlusion", label: "Image occlusion" }]
          }
        />
      </div>

      {/* Front / Cloze Text */}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span id="card-front-label" className="text-sm font-medium">
            {noteMode === "cloze" ? "Text" : "Front"}
          </span>
          {noteMode === "cloze" && clozeIndices.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {isEditMode
                ? `Active cloze: c${editingCard?.clozeIndex ?? clozeIndices[0]}`
                : `Will create ${clozeIndices.length} card(s): ${clozeIndices.map((i) => `c${i}`).join(", ")}`}
            </span>
          )}
        </div>
        <MarkdownEditor
          labelId="card-front-label"
          value={question}
          onChange={setQuestion}
          placeholder={
            noteMode === "cloze"
              ? "Select a word and press the cloze button to hide it"
              : "Question or prompt"
          }
          cloze={noteMode === "cloze"}
          autoFocus
          ref={frontRef}
          onSubmitShortcut={() => void handleSave(isEditMode)}
        />
      </div>

      {/* Back / Extra */}
      <div className="flex flex-col gap-1.5">
        <span id="card-back-label" className="text-sm font-medium">
          {noteMode === "cloze" ? "Extra note" : "Back"}
        </span>
        <MarkdownEditor
          labelId="card-back-label"
          value={answer}
          onChange={setAnswer}
          placeholder={noteMode === "cloze" ? "Optional note" : "Answer"}
          onSubmitShortcut={() => void handleSave(isEditMode)}
        />
      </div>

      <Disclosure
        // Remount when another card loads, so its extras are visible right away
        key={editingCard?.id ?? "new"}
        label="More options"
        defaultOpen={Boolean(
          editingCard &&
            (editingCard.tags.length > 0 || editingCard.audioMediaId || editingCard.suspended)
        )}
      >
      {/* Tags */}
      <div className="flex flex-col gap-2">
        <TextField
          id="card-tags"
          label="Tags"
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
          helperText="Press Enter to add a tag"
        />
        {(tags.length > 0 || suggestedTags.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((tag) => (
              <Chip
                key={tag}
                size="small"
                label={`#${tag}`}
                onDelete={() => setTags((prev) => prev.filter((t) => t !== tag))}
              />
            ))}
            {suggestedTags.map((t) => (
              <Chip
                key={`suggested-${t}`}
                size="small"
                variant="outlined"
                label={`+ ${t}`}
                aria-label={`Add tag ${t}`}
                onClick={() => addTag(t)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Attachments */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={async (e) => {
            const input = e.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            const saved = await saveMediaBlob(file, file.name);
            setAudioMediaId(saved.id);
            toast("Audio attached", "success");
            input.value = "";
          }}
        />
        <Button
          variant="outlined"
          startIcon={<AudioFileIcon />}
          onClick={() => audioInputRef.current?.click()}
        >
          {audioMediaId ? "Replace audio" : "Attach audio"}
        </Button>
        {audioMediaId && (
          <div className="flex items-center gap-1">
            <AudioAttachmentPlayer mediaId={audioMediaId} />
            <IconButton
              size="small"
              onClick={() => setAudioMediaId(undefined)}
              title="Remove audio"
              aria-label="Remove audio"
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </div>
        )}
      </div>

        <div className="flex flex-wrap gap-x-6">
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={isStarred}
                onChange={(e) => setIsStarred(e.target.checked)}
              />
            }
            label="Starred"
            slotProps={{ typography: { variant: "body2" } }}
          />
          {isEditMode && (
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={suspended}
                  onChange={(e) => setSuspended(e.target.checked)}
                />
              }
              label="Suspended"
              slotProps={{ typography: { variant: "body2" } }}
            />
          )}
        </div>
      </Disclosure>

      {error && <Alert severity="error">{error}</Alert>}
    </AppDialog>
  );
}
