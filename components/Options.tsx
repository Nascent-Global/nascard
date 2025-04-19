import { Separator } from "@/components/ui/separator";
export default function Options() {
  return (
    <div className="flex justify-center">
      <div className="flex font-bold gap-2 text-sm items-center h-5 border-2 px-4 py-2">
        <button className="cursor-pointer hover:opacity-90 hover:bg-gray-900">
          Decks
        </button>
        <Separator orientation="vertical" />
        <button className="cursor-pointer hover:opacity-90 hover:bg-gray-900">
          Add
        </button>
        <Separator orientation="vertical" />
        <button className="cursor-pointer hover:opacity-90 hover:bg-gray-900">
          Due
        </button>
      </div>
    </div>
  );
}
