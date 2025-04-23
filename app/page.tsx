import DeckList from "@/components/DeckList";
import Options from "@/components/Options";
import DeckOptions from "@/components/DeckOptions";
import StudyStat from "@/components/StudyStat";
import ProfilePicker from "@/components/ProfilePicker";
import DeckDialog from "@/components/CreateDeckDialog";
export default function Home() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-auto">
        <Options />
        <ProfilePicker />
        <DeckList />
        <StudyStat noOfCard="20" />
      </div>
      <DeckDialog />
      <DeckOptions />
    </div>
  );
}
