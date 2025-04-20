export default function DeckOptions() {
  return (
    <div className="flex justify-center text-white gap-4 ">
      <div className="flex justify-between flex-col ">
        <div className="flex-1"></div>
        <div>
          <button className="cursor-pointer bg-gray-800 px-3 py-1 rounded-xl font-bold hover:bg-gray-700">
            Create deck
          </button>
          <button className="cursor-pointer bg-gray-800 px-3 py-1 rounded-xl font-bold hover:bg-gray-700">
            Import file
          </button>
        </div>
      </div>
    </div>
  );
}
