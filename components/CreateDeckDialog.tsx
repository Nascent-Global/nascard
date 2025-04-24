"use client";
import {
  Dialog,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { useDeckStore } from "@/store/createDeckStore";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useRef } from "react";
import { useDeckListStore } from "@/store/decksStore";
import { deckPost } from "./logic/deckLogic";
import { useProfilesStore } from "@/store/profilesStore";

export default function DeckDialog() {
  const nameRef = useRef<HTMLInputElement>(null);

  const addDeck = useDeckListStore((state) => state.addDeck);
  const activeProfile = useProfilesStore((state) => state.activeProfile);

  const { isOpen, closeDialog } = useDeckStore();

  function handleSubmit() {
    const deckName = nameRef.current?.value.trim();
    if (!deckName) return;
    const deckObj = {
      title: deckName,
      new: 0,
      learn: 0,
      due: 0,
    };
    deckPost({ title: deckName, profileId: activeProfile.name });
    addDeck(deckObj);
    closeDialog();
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogHeader hidden>
        <DialogTitle>Deck</DialogTitle>
        <DialogDescription>Enter the name of the deck</DialogDescription>
      </DialogHeader>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="flex flex-col gap-3"
        >
          <Label htmlFor="deckName">New deck name: </Label>
          <Input name="deckName" ref={nameRef} />
          <DialogFooter>
            <Button type="submit" variant="outline" className="cursor-pointer">
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
