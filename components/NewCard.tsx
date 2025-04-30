"use client";
import { useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import TextEditor from "@/components/CKEditor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDeckListStore } from "@/store/decksStore";

export default function NewCard({ classStyle }: { classStyle: string }) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [tags, setTags] = useState("");
  const [deck, setDeck] = useState("");

  const frontInputRef = useRef<HTMLInputElement>(null);

  const decks = useDeckListStore((state) => state.decks);

  const handleAdd = () => {
    console.log("Front: ", front);
    console.log("Back: ", back);
    setFront("");
    setBack("");
    console.log("Choosen deck: ", deck);

    setTimeout(() => {
      frontInputRef.current?.focus();
    }, 0);
  };
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className={classStyle}>Add</button>
      </DialogTrigger>
      <DialogContent className="w-[70vw] !max-w-[70vw] h-[80vh] p-4">
        <DialogHeader>
          <DialogTitle>Add Card</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2 h-[calc(80vh-120px)] overflow-hidden">
          <div className="flex flex-col gap-2">
            <Label htmlFor="front" className="text-sm font-bold">
              Front
            </Label>
            <div className="flex gap-2">
              <Input
                id="front"
                value={front}
                className="w-full"
                onChange={(e) => setFront(e.target.value)}
                ref={frontInputRef}
              />
              <Select onValueChange={(value) => setDeck(value)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Select a deck" />
                </SelectTrigger>
                <SelectContent className=" text-white">
                  {decks.map((deck) => {
                    return (
                      <SelectItem
                        value={deck.title.toLowerCase()}
                        key={deck.title.toLowerCase()}
                      >
                        {deck.title}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-2 flex-1 overflow-hidden">
            <Label htmlFor="back" className="py-2 text-sm font-bold">
              Back
            </Label>
            <div className="flex-1 min-h-0">
              <TextEditor value={back} onChange={setBack} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="tags" className="text-sm font-bold">
              Tags
            </Label>
            <Input
              id="tags"
              value={tags}
              className="w-full"
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="submit" className="cursor-pointer" onClick={handleAdd}>
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
