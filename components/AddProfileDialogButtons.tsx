"use client";
import { Button } from "./ui/button";
import { useNewProfileStore } from "@/store/newProfileStore";
import { useProfilesStore } from "@/store/profilesStore";
import { useRenameProfileStore } from "@/store/renameProfileStore";
import { useEffect, useState } from "react";
import RenameProfileDialog from "./RenameProfileDialog";
import { useGetProfile, useGetProfileByName } from "./logic/profileLogic";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";

export default function AddProfileDialogButton() {
  const openDialog = useNewProfileStore((state) => state.openDialog);
  const openRDialog = useRenameProfileStore((state) => state.openRDialog);
  const { closeDialog: closeProfilePickerDialog } = useProfileDialogStore();

  const activeProfile = useProfilesStore((state) => state.activeProfile);
  const setActiveProfile = useProfilesStore((state) => state.setActiveProfile);
  const deleteProfile = useProfilesStore((state) => state.deleteProfile);

  const selectedProfile = useProfilesStore(
    (state) => state.selectedProfile
  ) || { name: "eedf9416-ce81-4bf9-bcec-2eb4e049588b" };

  const setSelectedProfile = useProfilesStore(
    (state) => state.setSelectedProfile
  );

  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
  } = useGetProfileByName(selectedProfile?.name);

  if (isProfileLoading) return <p>Loading...</p>;
  if (isProfileError) return <p>Profile Load Error</p>;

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
            profile: profileData?.id,
          };

          localStorage.setItem(
            "preferences",
            JSON.stringify(updatedPreferences)
          );
          setActiveProfile(selectedProfile.name);
          closeProfilePickerDialog();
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
