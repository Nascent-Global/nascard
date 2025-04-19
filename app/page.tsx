import DeckList from "@/components/DeckList";
import Options from "@/components/Options";
export default function Home() {
  return (
    <div className="flex-1 overflow-auto">
      <Options />
      <DeckList />
    </div>
  );
}
