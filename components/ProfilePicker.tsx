"use client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "./ui/button";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import AddProfileDialog from "./AddProfileDialog";
import { useNewProfileStore } from "@/store/newProfileStore";

const profiles = [
  {
    name: "default",
  },
  {
    name: "4th sem",
  },
];

export default function ProfilePicker() {
  const { isOpen, closeDialog } = useProfileDialogStore();
  const openDialog = useNewProfileStore((state) => state.openDialog);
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
              >
                {profile.name}
              </div>
            ))}
          </div>
          <AddProfileDialog />
          <div className="flex flex-col col-span-2 gap-2">
            <Button className="pointer-cursor" variant="outline">
              Open
            </Button>
            <Button
              className="pointer-cursor"
              variant="outline"
              onClick={openDialog}
            >
              Add
            </Button>
            <Button className="pointer-cursor" variant="outline">
              Rename
            </Button>
            <Button className="pointer-cursor" variant="outline">
              Delete
            </Button>
            <Button className="pointer-cursor" variant="outline">
              Quit
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
