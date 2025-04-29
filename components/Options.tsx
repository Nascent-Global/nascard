import NewCard from "@/components/NewCard";
import { Separator } from "@/components/ui/separator";
import ProfilePicker from "./ProfilePicker";
export default function Options() {
  return (
    <div className="flex justify-center">
      <div className="flex font-bold gap-3 text-sm items-center h-5 border border-gray-400 px-4 py-3 bg-gray-800 rounded-xs text-white">
        <button className="cursor-pointer hover:opacity-90 hover:bg-gray-900">
          Decks
        </button>
        <Separator orientation="vertical" />
        <NewCard classStyle="cursor-pointer hover:opacity-90 hover:bg-gray-900" />
        <Separator orientation="vertical" />
        <button className="cursor-pointer hover:opacity-90 hover:bg-gray-900">
          Stats
        </button>
      </div>
    </div>
  );
}
