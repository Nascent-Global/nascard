import { useQuery } from "@tanstack/react-query";
import axios from "axios";

interface DBProfileInterface {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export function useGetProfile() {
  return useQuery<DBProfileInterface[]>({
    queryKey: ["profiles"],
    queryFn: async () => {
      const res = await axios.get("/get/profiles");
      return res.data;
    },
  });
}
