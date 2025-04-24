"use client";
import { Button } from "./ui/button";
import { useNewProfileStore } from "@/store/newProfileStore";
import { useProfilesStore } from "@/store/profilesStore";
import { useRenameProfileStore } from "@/store/renameProfileStore";
import { useState } from "react";
import RenameProfileDialog from "./RenameProfileDialog";

export default function AddProfileDialogButton() {
  const openDialog = useNewProfileStore((state) => state.openDialog);
  const openRDialog = useRenameProfileStore((state) => state.openRDialog);

  const deleteProfile = useProfilesStore((state) => state.deleteProfile);

  const selectedProfile = useProfilesStore((state) => state.selectedProfile);
  return (
    <div className="flex flex-col col-span-2 gap-2">
      <Button
        className="pointer-cursor"
        variant="outline"
        onClick={() => {
          const storedPreference = localStorage.getItem("preferences");
          const preferences = storedPreference
            ? JSON.parse(storedPreference)
            : {};

          const updatedPreferences = {
            ...preferences,
            profile: selectedProfile?.name,
          };

          localStorage.setItem(
            "preferences",
            JSON.stringify(updatedPreferences)
          );
        }}
      >
        Open
      </Button>
      <Button className="pointer-cursor" variant="outline" onClick={openDialog}>
        Add
      </Button>
      <Button
        className="pointer-cursor"
        variant="outline"
        onClick={openRDialog}
      >
        Rename
      </Button>
      <Button
        className="pointer-cursor"
        variant="outline"
        onClick={() => {
          selectedProfile && deleteProfile(selectedProfile?.name);
        }}
      >
        Delete
      </Button>
      <Button className="pointer-cursor" variant="outline">
        Quit
      </Button>
    </div>
  );
}
