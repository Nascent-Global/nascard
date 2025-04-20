export default function StudyStat({ noOfCard }: { noOfCard: string }) {
  return (
    <div className="flex justify-center">
      <span className="mt-4">Studied {noOfCard} cards today</span>
    </div>
  );
}
