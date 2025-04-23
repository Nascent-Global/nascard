"use client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import AddProfileDialog from "./AddProfileDialog";
import { useProfilesStore } from "@/store/profilesStore";
import AddProfileDialogButton from "./AddProfileDialogButtons";
import RenameProfileDialog from "./RenameProfileDialog";

export default function ProfilePicker() {
  const { isOpen, closeDialog } = useProfileDialogStore();
  const setSelectedProfile = useProfilesStore(
    (state) => state.setSelectedProfile
  );
  const profiles = useProfilesStore((state) => state.profiles);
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
                className="px-1 bg-gray-700 text-white rounded-md hover:bg-gray-600 cursor-pointer transition"
                onClick={() => {
                  setSelectedProfile(profile);
                  console.log(profile);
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
