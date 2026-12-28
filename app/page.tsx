import DeckList from "@/components/DeckList";
import SavedPresetsBar from "@/components/SavedPresetsBar";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pt-10 pb-14">
      <DeckList />
      <SavedPresetsBar />
    </div>
  );
}
