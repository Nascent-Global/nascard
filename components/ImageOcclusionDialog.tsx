"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import AddPhotoIcon from "@mui/icons-material/AddPhotoAlternateOutlined";
import AppDialog from "./AppDialog";
import SelectField from "./SelectField";
import { createCard, saveMediaBlob } from "@/lib/db/database";
import type { OcclusionBox } from "@/lib/db/types";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

type HideMode = "one" | "all";

const HIDE_MODE_OPTIONS: Array<{ value: HideMode; label: string }> = [
  { value: "one", label: "Hide one, guess one" },
  { value: "all", label: "Hide all, guess one" },
];

export default function ImageOcclusionDialog() {
  const isOpen = useAppStore((s) => s.isOcclusionOpen);
  const defaultDeckId = useAppStore((s) => s.occlusionDefaultDeckId);
  const closeDialog = useAppStore((s) => s.closeOcclusionDialog);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);

  const [deckId, setDeckId] = useState("");
  const [title, setTitle] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [hideMode, setHideMode] = useState<HideMode>("one");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<OcclusionBox[]>([]);
  const [draftBox, setDraftBox] = useState<OcclusionBox | null>(null);
  const [saving, setSaving] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle("");
    setTagsText("");
    setHideMode("one");
    setBoxes([]);
    setDraftBox(null);
    setMediaFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    const preferred =
      defaultDeckId && decks.some((d) => d.id === defaultDeckId)
        ? defaultDeckId
        : decks[0]?.id ?? "";
    setDeckId(preferred);
  }, [isOpen, defaultDeckId, decks]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image file", "error");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setMediaFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setBoxes([]);
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const toPercent = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toPercent(e.clientX, e.clientY);
    dragStartRef.current = p;
    setDraftBox({
      id: "draft",
      x: p.x,
      y: p.y,
      w: 0,
      h: 0,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const p = toPercent(e.clientX, e.clientY);
    const start = dragStartRef.current;
    setDraftBox({
      id: "draft",
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      w: Math.abs(p.x - start.x),
      h: Math.abs(p.y - start.y),
    });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current || !draftBox) {
      dragStartRef.current = null;
      setDraftBox(null);
      return;
    }
    dragStartRef.current = null;
    if (draftBox.w >= 2 && draftBox.h >= 2) {
      setBoxes((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          x: Number(draftBox.x.toFixed(2)),
          y: Number(draftBox.y.toFixed(2)),
          w: Number(draftBox.w.toFixed(2)),
          h: Number(draftBox.h.toFixed(2)),
          label: `Box ${prev.length + 1}`,
        },
      ]);
    }
    setDraftBox(null);
  };

  const handleGenerate = async () => {
    if (!profile || !deckId || !mediaFile || boxes.length === 0) return;
    setSaving(true);
    try {
      const asset = await saveMediaBlob(mediaFile, mediaFile.name);
      const groupId = crypto.randomUUID();
      const tags = tagsText
        .split(/[,\s]+/)
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean);
      const promptTitle = title.trim() || "Identify the hidden label";

      for (const box of boxes) {
        await createCard({
          profileId: profile.id,
          deckId,
          question: promptTitle,
          answer: box.label?.trim() ?? "",
          tags: tags.length > 0 ? [...tags, "occlusion"] : ["occlusion"],
          cardType: "occlusion",
          noteGroupId: groupId,
          occlusion: {
            mediaId: asset.id,
            boxes,
            activeBoxId: box.id,
            hideMode,
          },
        });
      }

      toast(
        `Created ${boxes.length} image occlusion ${boxes.length === 1 ? "card" : "cards"}`,
        "success"
      );
      closeDialog();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create cards", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title="Image occlusion"
      description="Upload a diagram, drag rectangles over the labels to hide, and get one flashcard per box."
      maxWidth="md"
      fullScreenOnMobile
      actions={
        <>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button
            variant="contained"
            disabled={saving || !deckId || !mediaFile || boxes.length === 0}
            onClick={() => void handleGenerate()}
          >
            {saving
              ? "Generating…"
              : `Generate ${boxes.length} ${boxes.length === 1 ? "card" : "cards"}`}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SelectField
          id="occ-deck"
          label="Deck"
          value={deckId}
          onChange={setDeckId}
          options={decks.map((d) => ({ value: d.id, label: d.title }))}
        />
        <TextField
          id="occ-title"
          label="Prompt shown on the front"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <SelectField
          id="occ-hide-mode"
          label="Hide mode"
          value={hideMode}
          onChange={setHideMode}
          options={HIDE_MODE_OPTIONS}
        />
      </div>

      {!previewUrl ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-outline bg-muted py-14 text-center outline-offset-2 transition-colors focus-within:outline-2 focus-within:outline-primary hover:bg-accent">
          <AddPhotoIcon fontSize="large" className="text-muted-foreground" />
          <span className="text-sm font-medium">Choose a diagram or image</span>
          <span className="text-xs text-muted-foreground">
            PNG, JPG, WebP or SVG
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </label>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col items-center gap-2 md:col-span-2">
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="relative inline-block cursor-crosshair select-none overflow-hidden rounded-lg border border-border bg-muted touch-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Occlusion source"
                draggable={false}
                className="block max-h-[340px] w-auto max-w-full object-contain"
              />
              {[...boxes, ...(draftBox ? [draftBox] : [])].map((b, i) => (
                <div
                  key={b.id}
                  style={{
                    left: `${b.x}%`,
                    top: `${b.y}%`,
                    width: `${b.w}%`,
                    height: `${b.h}%`,
                  }}
                  className={cn(
                    "pointer-events-none absolute flex items-center justify-center rounded-[2px] border-2 text-xs font-bold",
                    b.id === "draft"
                      ? "border-easy bg-easy/25"
                      : "border-on-brand bg-brand/85 text-on-brand"
                  )}
                >
                  {b.id !== "draft" && i + 1}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Drag on the image to draw boxes. Each box becomes a card.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex min-h-8 items-center justify-between text-sm font-medium">
              <span>Boxes ({boxes.length})</span>
              {boxes.length > 0 && (
                <Button size="small" onClick={() => setBoxes([])}>
                  Clear all
                </Button>
              )}
            </div>
            <div className="flex max-h-56 flex-col gap-3 overflow-y-auto pt-2">
              {boxes.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Draw your first box on the image.
                </p>
              ) : (
                boxes.map((b, idx) => (
                  <div key={b.id} className="flex items-center gap-1">
                    <TextField
                      label={`Box ${idx + 1} label (optional)`}
                      value={b.label ?? ""}
                      onChange={(e) =>
                        setBoxes((prev) =>
                          prev.map((item) =>
                            item.id === b.id ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                    />
                    <IconButton
                      size="small"
                      onClick={() => setBoxes((prev) => prev.filter((item) => item.id !== b.id))}
                      aria-label={`Delete box ${idx + 1}`}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </div>
                ))
              )}
            </div>
            <TextField
              id="occ-tags"
              label="Tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              helperText="Separate with commas or spaces"
            />
          </div>
        </div>
      )}
    </AppDialog>
  );
}
