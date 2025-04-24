import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { DeckType } from "@/lib/schemas/schema";
import axios from "axios";

const fetchDeck = async (deckObj: DeckType) => {
  const res = await axios.post("/create/deck", deckObj);
  return res.data;
};

export function deckPost({ title, profileId }: DeckType) {
  const deckObj = { title, profileId };

  const mutation = useMutation({
    mutationFn: fetchDeck,
    onSuccess: () => {
      console.log("Deck Created: ");
    },
    onError: (error) => {
      console.error("Error: ", error?.message);
    },
  });

  mutation.mutate(deckObj);
}
