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

export function useGetDecks(profile: string) {
  return useQuery<DeckType[]>({
    queryKey: ["decks", profile],
    queryFn: async () => {
      const res = await axios.get("/get/decks/?profileId=" + profile);
      return res.data;
    },
    enabled: !!profile,
  });
}
