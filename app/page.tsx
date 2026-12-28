import DeckList from "@/components/DeckList";
import SavedPresetsBar from "@/components/SavedPresetsBar";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-6 sm:px-6 sm:py-10">
      <DeckList />
      <SavedPresetsBar />
    </div>
  );
}
