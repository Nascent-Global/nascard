import { useQuery, useMutation } from "@tanstack/react-query";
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

export function useGetProfileByName(name: string) {
  return useQuery<DBProfileInterface>({
    queryKey: ["profile", name],
    queryFn: async () => {
      const res = await axios.get("/get/profiles/?name=" + name);
      return res.data;
    },
  });
}

export function useCreateProfile() {
  return useMutation({
    mutationFn: async (name: string) => {
      const nameObj = { name };
      const res = await axios.post("/create/profile", nameObj);
      return res.data;
    },
  });
}
