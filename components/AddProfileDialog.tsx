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

export default function AddProfileDialog() {
  const { isOpen, closeDialog } = useNewProfileStore();

  const handleSubmit = () => {
    closeDialog();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogHeader hidden>
        <DialogTitle>Add new Profile</DialogTitle>
        <DialogTitle>Type the name of the profile</DialogTitle>
      </DialogHeader>
      <DialogContent className="sm:max-w-[320px]">
        <Label htmlFor="profileName">Name:</Label>
        <Input name="profileName" />
        <DialogFooter>
          <Button
            type="submit"
            className="cursor-pointer"
            onClick={handleSubmit}
          >
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
