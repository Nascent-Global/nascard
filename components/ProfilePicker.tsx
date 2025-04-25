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

export default function ProfilePicker() {
  const { isOpen, closeDialog } = useProfileDialogStore();

  const setSelectedProfile = useProfilesStore(
    (state) => state.setSelectedProfile
  );
  const selectedProfile = useProfilesStore((state) => state.selectedProfile);

  const profiles = useProfilesStore((state) => state.profiles);
  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
  } = useGetProfile();
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Choose profile</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-5 gap-3">
          <div className="col-span-3 bg-gray-800 rounded">
            {profiles.map((profile, index) => (
              <div
                key={index}
                className={clsx(
                  `px-1 text-white rounded-md hover:bg-gray-600 cursor-pointer transition`,
                  selectedProfile ? "bg-gray-700" : "bg-gray-800"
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
