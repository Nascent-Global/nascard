"use client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import AddProfileDialog from "./AddProfileDialog";
import { useProfilesStore } from "@/store/profilesStore";
import AddProfileDialogButton from "./AddProfileDialogButtons";
import RenameProfileDialog from "./RenameProfileDialog";
import clsx from "clsx";
import { useGetProfile } from "./logic/profileLogic";
import { useEffect } from "react";

export default function ProfilePicker() {
  const { isOpen, closeDialog } = useProfileDialogStore();
  const profiles = useProfilesStore((state) => state.profiles);

  const setSelectedProfile = useProfilesStore(
    (state) => state.setSelectedProfile
  );
  const selectedProfile = useProfilesStore((state) => state.selectedProfile);
  const addMultipleProfiles = useProfilesStore(
    (state) => state.addMultipleProfiles
  );

  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
  } = useGetProfile();

  useEffect(() => {
    profileData && addMultipleProfiles(profileData);
  }, [profileData]);

  if (isProfileLoading) return <p>Profile Loading...</p>;
  if (isProfileError) return <p>Error loading Profiles</p>;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Choose profile</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-5 gap-3">
          <div className="col-span-3 bg-gray-800 rounded">
            {profileData &&
              profileData.map((profile) => (
                <div
                  key={profile.id}
                  className={clsx(
                    `px-1 text-white rounded-md hover:bg-gray-600 cursor-pointer transition`,
                    selectedProfile?.name === profile.name && "bg-gray-700"
                  )}
                  onClick={() => {
                    setSelectedProfile(profile);
                  }}
                >
                  {profile.name}
                </div>
              ))}
          </div>
          <AddProfileDialogButton />
          <RenameProfileDialog />
          <AddProfileDialog />
        </div>
      </DialogContent>
    </Dialog>
  );
}
