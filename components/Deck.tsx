import { DeckType } from "@/store/decksStore";

export default function Deck({
  title,
  newCard = 0,
  learn = 0,
  due = 0,
}: DeckType) {
  console.log("In deck: ", { title, newCard, learn, due });
  return (
    <div className="cursor-pointer flex justify-between items-center px-2 py-1 hover:bg-gray-700 rounded text-white">
      <span className="flex-1 truncate pr-1">{title}</span>
      <div className="flex justify-end gap-2">
        <span className="w-[35px] text-center text-blue-300">{newCard}</span>
        <span className="w-[45px] text-center text-green-300">{learn}</span>
        <span className="w-[35px] text-center text-red-400">{due}</span>
      </div>
    </div>
  );
}
