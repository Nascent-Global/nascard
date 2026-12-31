import DeckList from "@/components/DeckList";
import SavedPresetsBar from "@/components/SavedPresetsBar";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-6 sm:px-8 sm:py-8">
      <DeckList />
      <SavedPresetsBar />
    </div>
  );
}
