"use client";
import { useEffect } from "react";
import Deck from "./Deck";
import { useDeckListStore } from "@/store/decksStore";
import { useGetProfile } from "./logic/profileLogic";
import { ProfileType } from "@/lib/schemas/schema";
import { useProfilesStore } from "@/store/profilesStore";
import { useGetDecks } from "./logic/deckLogic";

export default function DeckList() {
  const decks = useDeckListStore((state) => state.decks);

  const setActiveProfile = useProfilesStore((state) => state.setActiveProfile);
  const activeProfile = useProfilesStore((state) => state.activeProfile);
  const addMultipleDecks = useDeckListStore((state) => state.addMultipleDecks);

  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
  } = useGetProfile();

  const {
    data: deckData,
    isLoading: isDeckLoading,
    isError: isDeckError,
  } = useGetDecks(activeProfile);

  useEffect(() => {
    const userPreferences = localStorage.getItem("preferences");
    if (deckData) {
      addMultipleDecks([]);
      const normalizedDecks = deckData.map((deck) => ({
        ...deck,
        newCard: deck.new ?? 0,
        learn: deck.learn ?? 0,
        due: deck.due ?? 0,
      }));
      addMultipleDecks(normalizedDecks);
    }
    if (!userPreferences && profileData) {
      const defaultProfile = profileData?.find(
        (value) => value.name === "default",
      );
      const defaultProfileId = defaultProfile?.id;
      defaultProfileId && setActiveProfile(defaultProfileId);
      localStorage.setItem(
        "preferences",
        JSON.stringify({
          profile: defaultProfileId,
          colorScheme: window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light",
        }),
      );
    } else {
      if (userPreferences && JSON.parse(userPreferences)) {
        const parsedPreferences: { profile: string; colorScheme: string } =
          JSON.parse(userPreferences);
        setActiveProfile(parsedPreferences.profile);
        console.log("Active profile: ", activeProfile);
      }
    }
  }, [profileData, deckData]);

  if (isProfileLoading || isDeckLoading) return <p>Loading...</p>;
  if (isProfileError || isDeckError) return <p>Error loading profiles...</p>;

  return (
    <div className="flex justify-center text-sm m-5">
      <div className="flex flex-col bg-gray-800 h-1/4 w-full max-w-[80%] md:max-w-[55%] min-w-[70%] sm:min-w-[50%] border border-gray-400 rounded-xs p-1">
        <div className="flex justify-between font-bold px-2 py-1 text-white">
          <span className="flex-1 truncate">Deck</span>
          <div className="flex justify-end gap-2">
            <span className="w-[35px] text-center">New</span>
            <span className="w-[45px] text-center">Learn</span>
            <span className="w-[35px] text-center">Due</span>
          </div>
        </div>
        <hr className="border-gray-600" />
        {decks.map((deck) => (
          <Deck
            key={deck.id || `${deck.profileId}-{deck.title}`}
            id={deck.id}
            title={deck.title}
            newCard={deck.newCard}
            learn={deck.learn}
            due={deck.due}
            profileId={deck.profileId}
          />
        ))}
      </div>
    </div>
  );
}
