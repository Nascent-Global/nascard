"use client";
import { useDeckStore } from "@/store/createDeckStore";

export default function DeckOptions() {
  const openDialog = useDeckStore((state) => state.openDialog);
  return (
    <div className="flex justify-center text-white p-4 pg-gray-900 ">
      <div className="flex gap-4">
        <button
          className="cursor-pointer bg-gray-800 px-3 py-1 rounded-xl font-bold hover:bg-gray-700"
          onClick={openDialog}
        >
          Create deck
        </button>
        <button className="cursor-pointer bg-gray-800 px-3 py-1 rounded-xl font-bold hover:bg-gray-700">
          Import file
        </button>
      </div>
    </div>
  );
}
