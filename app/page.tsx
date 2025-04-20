import DeckList from "@/components/DeckList";
import Options from "@/components/Options";
import DeckOptions from "@/components/DeckOptions";
import StudyStat from "@/components/StudyStat";
export default function Home() {
  return (
    <div className="flex-1 overflow-auto">
      <Options />
      <DeckList />
      <StudyStat noOfCard="20" />
      <DeckOptions />
    </div>
  );
}
