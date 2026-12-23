import DeckList from "@/components/DeckList";
import DeckOptions from "@/components/DeckOptions";
import SavedPresetsBar from "@/components/SavedPresetsBar";
import StudyStat from "@/components/StudyStat";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-6">
      <DeckList />
      <DeckOptions />
      <SavedPresetsBar />
      <StudyStat />
    </div>
  );
}
