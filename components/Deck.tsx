interface DeckInterface {
  deckName: string;
  newCard: number; // "new" is a inbuilt keyword
  learn: number;
  due: number;
}

export default function Deck({ deckName, newCard, learn, due }: DeckInterface) {
  return (
    <div className="cursor-pointer flex justify-between items-center px-2 py-1 hover:bg-gray-700 rounded text-white">
      <span className="flex-1">{deckName}</span>
      <div className="flex justify-end ">
        <span className="w-[40px] text-center text-blue-300">{newCard}</span>
        <span className="w-[50px] text-center text-green-300">{learn}</span>
        <span className="w-[40px] text-center text-red-400">{due}</span>
      </div>
    </div>
  );
}
