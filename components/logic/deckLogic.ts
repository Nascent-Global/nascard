import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { DeckType } from "@/lib/schemas/schema";
import axios from "axios";

export function useCreateDeck() {
  return useMutation({
    mutationFn: async (deckObj: DeckType) => {
      const res = await axios.post("/create/deck", deckObj);
      return res.data;
    },
  });
}
