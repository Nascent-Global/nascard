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

import { useRenameProfileStore } from "@/store/renameProfileStore";
import { useRef } from "react";
import { useProfilesStore } from "@/store/profilesStore";

export default function RenameProfileDialog() {
  const profileNameRef = useRef<HTMLInputElement>(null);
  const { isRDOpen, closeRDialog } = useRenameProfileStore();
  const renameProfile = useProfilesStore((state) => state.renameProfile);
  const selectedProfile = useProfilesStore((state) => state.selectedProfile);

  const handleSubmit = async () => {
    const profileName = profileNameRef.current?.value.trim();
    if (!profileName || !selectedProfile) return;
    renameProfile(selectedProfile.name, profileName);
    closeRDialog();
  };

  return (
    <Dialog open={isRDOpen} onOpenChange={(open) => !open && closeRDialog()}>
      <DialogHeader hidden>
        <DialogTitle>Rename Profile</DialogTitle>
        <DialogTitle>Type the new name of the profile</DialogTitle>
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
            <Button type="submit" className="cursor-pointer">
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
