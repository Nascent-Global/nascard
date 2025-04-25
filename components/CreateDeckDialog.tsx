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
import { useEffect, useRef, useState } from "react";
import { useDeckListStore } from "@/store/decksStore";
import { useCreateDeck } from "./logic/deckLogic";
import { useProfilesStore } from "@/store/profilesStore";

export default function DeckDialog() {
  const nameRef = useRef<HTMLInputElement>(null);

  const addDeck = useDeckListStore((state) => state.addDeck);
  const activeProfile = useProfilesStore((state) => state.activeProfile);
  const { isOpen, closeDialog } = useDeckStore();
  const [profileId, setProfileId] = useState<string | null>(null);
  const setActiveProfile = useProfilesStore((state) => state.activeProfile);

  useEffect(() => {
    const preferences = localStorage.getItem("preferences");
    if (preferences) {
      const parsedPreferences: { colorScheme: string; profile: string } =
        JSON.parse(preferences);
      setProfileId(parsedPreferences.profile);
    }
  }, []);

  const { mutate: createDeck, isPending } = useCreateDeck();

  function handleSubmit() {
    const deckName = nameRef.current?.value.trim();
    if (!deckName || !profileId) {
      console.error("Missing required fields:", { deckName, profileId });
      return;
    }

    addDeck({ title: deckName, profileId });
    console.log("Submitting deck creation:", { title: deckName, profileId });
    createDeck(
      { title: deckName, profileId: profileId },
      {
        onSuccess: (newDeck) => {
          console.log("Deck created successfully:", newDeck);
          closeDialog();
        },
        onError: (error) => {
          console.error("Error creating deck:", error);
        },
      }
    );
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
            <Button
              type="submit"
              variant="outline"
              className="cursor-pointer"
              disabled={isPending}
            >
              {isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
