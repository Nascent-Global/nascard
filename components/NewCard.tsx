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
import { Textarea } from "@/components/ui/textarea";

export default function NewCard({ classStyle }: { classStyle: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className={classStyle}>Add</button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Add Card</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col">
          <Label htmlFor="front" className="py-2 text-sm font-bold">
            Front
          </Label>
          <Input id="front" type="string" />
          <Label htmlFor="back" className="py-2 text-sm font-bold">
            Back
          </Label>
          <Textarea id="back" placeholder="Answer..." />
        </div>
        <DialogFooter>
          <Button type="submit" className="cursor-pointer">
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
