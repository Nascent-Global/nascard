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

export default function DeckDialog() {
  const { isOpen, closeDialog } = useDeckStore();

  function handleSubmit() {
    closeDialog();
    console.log(" :");
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogHeader hidden>
        <DialogTitle>Deck</DialogTitle>
        <DialogDescription>Enter the name of the deck</DialogDescription>
      </DialogHeader>
      <DialogContent>
        <Label htmlFor="deckName">New deck name: </Label>
        <Input name="deckName" />
        <DialogFooter>
          <Button
            type="submit"
            variant="outline"
            onClick={handleSubmit}
            className="cursor-pointer"
          >
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
