import Deck from "./Deck";

const decks = [
  {
    deckName: "react",
    newCard: 4,
    learn: 0,
    due: 2,
  },
  {
    deckName: "Go",
    newCard: 10,
    learn: 3,
    due: 7,
  },
];

export default function DeckList() {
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
            key={deck.deckName}
            deckName={deck.deckName}
            newCard={deck.newCard}
            learn={deck.learn}
            due={deck.due}
          />
        ))}
      </div>
    </div>
  );
}
