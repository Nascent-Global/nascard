"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createCard, saveMediaBlob } from "@/lib/db/database";
import type { OcclusionBox } from "@/lib/db/types";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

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
  const [hideMode, setHideMode] = useState<"one" | "all">("one");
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="flex max-h-[92vh] w-[95vw] !max-w-4xl flex-col gap-3 overflow-hidden p-4">
        <DialogHeader>
          <DialogTitle>Image Occlusion</DialogTitle>
          <DialogDescription>
            Upload a diagram, drag rectangles over labels to hide them, and generate one flashcard per box.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Deck</Label>
            <Select value={deckId} onValueChange={setDeckId}>
              <SelectTrigger className="w-48">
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
          </div>

          <div className="flex flex-1 min-w-[160px] flex-col gap-1">
            <Label htmlFor="occ-title" className="text-xs">
              Prompt (Front header)
            </Label>
            <Input
              id="occ-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Label the highlighted part"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="text-xs">Hide Mode</Label>
            <Select value={hideMode} onValueChange={(v) => setHideMode(v as "one" | "all")}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="one">Hide One, Guess One</SelectItem>
                <SelectItem value="all">Hide All, Guess One</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          {!previewUrl ? (
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center cursor-pointer hover:bg-muted/50 transition-colors">
              <Upload className="size-7 text-muted-foreground" />
              <span className="text-sm font-medium">Click to upload a diagram or image</span>
              <span className="text-xs text-muted-foreground">PNG, JPG, WebP, SVG — stored offline in IndexedDB</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
            </label>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="flex flex-col items-center gap-2 md:col-span-2">
                <div
                  ref={stageRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="relative inline-block cursor-crosshair select-none overflow-hidden rounded-lg border border-border bg-muted/20 touch-none"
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
                        "pointer-events-none absolute flex items-center justify-center rounded-[2px] border-2 text-[10px] font-bold",
                        b.id === "draft"
                          ? "border-blue-500 bg-blue-500/25 text-blue-900"
                          : "border-red-600 bg-amber-400/80 text-slate-900"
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

              <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Occlusion Boxes ({boxes.length})</span>
                  {boxes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBoxes([])}
                      className="text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
                  {boxes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      Draw your first box on the image.
                    </p>
                  ) : (
                    boxes.map((b, idx) => (
                      <div key={b.id} className="flex items-center gap-1.5">
                        <span className="w-5 text-center text-xs font-bold text-muted-foreground">
                          {idx + 1}
                        </span>
                        <Input
                          value={b.label ?? ""}
                          onChange={(e) =>
                            setBoxes((prev) =>
                              prev.map((item) =>
                                item.id === b.id ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Label (optional)"
                          className="h-7 bg-card text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setBoxes((prev) => prev.filter((item) => item.id !== b.id))}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive cursor-pointer"
                          aria-label="Delete box"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-auto flex flex-col gap-1 pt-2">
                  <Label htmlFor="occ-tags" className="text-xs">
                    Tags (comma/space separated)
                  </Label>
                  <Input
                    id="occ-tags"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="anatomy exam"
                    className="h-7 bg-card text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border pt-3">
          <Button type="button" variant="outline" onClick={closeDialog}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving || !deckId || !mediaFile || boxes.length === 0}
            onClick={() => void handleGenerate()}
          >
            {saving
              ? "Generating…"
              : `Generate ${boxes.length} ${boxes.length === 1 ? "Card" : "Cards"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
