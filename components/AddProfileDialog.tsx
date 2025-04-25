"use client";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogContent,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

import { useNewProfileStore } from "@/store/newProfileStore";
import { useRef } from "react";
import { useProfilesStore } from "@/store/profilesStore";
import { useCreateProfile } from "./logic/profileLogic";

export default function AddProfileDialog() {
  const profileNameRef = useRef<HTMLInputElement>(null);
  const { isOpen, closeDialog } = useNewProfileStore();
  const addProfile = useProfilesStore((state) => state.addProfile);

  const { mutate: createDeck, isPending } = useCreateProfile();

  const handleSubmit = async () => {
    const profileName = profileNameRef.current?.value.trim();
    if (!profileName) return;
    addProfile(profileName);
    createDeck(profileName);
    closeDialog();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogHeader hidden>
        <DialogTitle>Add new Profile</DialogTitle>
        <DialogTitle>Type the name of the profile</DialogTitle>
      </DialogHeader>
      <DialogContent className="sm:max-w-[320px]">
        <form
          action=""
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="flex flex-col gap-3"
        >
          <Label htmlFor="profileName">Name:</Label>
          <Input name="profileName" ref={profileNameRef} autoComplete="off" />
          <DialogFooter>
            <Button
              type="submit"
              className="cursor-pointer"
              disabled={isPending}
            >
              {isPending ? "Adding..." : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
