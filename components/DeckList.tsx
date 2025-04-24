"use client";
import { useEffect } from "react";
import Deck from "./Deck";
import { useDeckListStore } from "@/store/decksStore";

export default function DeckList() {
  useEffect(() => {
    const userPreferences = localStorage.getItem("preferences");
    if (!userPreferences) {
      localStorage.setItem(
        "preferences",
        JSON.stringify({
          profile: "default",
          colorScheme: window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light",
        })
      );
    }
  }, []);
  const decks = useDeckListStore((state) => state.decks);
  return (
    <div className="flex justify-center text-sm m-5">
      <div className="flex flex-col bg-gray-800 h-1/4 max-w-[55%] min-w-[50%] border border-gray-400 rounded-xs p-1">
        <div className="flex justify-between font-bold px-2 py-1 text-white ">
          <span className="flex-1">Deck</span>
          <div className="flex justify-end ">
            <span className="w-[40px] text-center">New</span>
            <span className="w-[50px] text-center">Learn</span>
            <span className="w-[40px] text-center">Due</span>
          </div>
        </div>
        <hr className="border-gray-600" />
        {decks.map((deck) => (
          <Deck
            // key={deck.title}
            title={deck.title}
            newCard={deck.newCard}
            learn={deck.learn}
            due={deck.due}
          />
        ))}
      </div>
    </div>
  );
}
