import { create } from "zustand";

interface ProfileInterface {
  name: string;
}

interface ProfileState {
  profiles: ProfileInterface[];
  selectedProfile: ProfileInterface | null;
  setSelectedProfile: (profile: ProfileInterface) => void;
  addProfile: (profile: string) => void;
  addMultipleProfiles: (allProfiles: ProfileInterface[]) => void;
  renameProfile: (oldProfile: string, newProfile: string) => void;
  deleteProfile: (profile: string) => void;
  activeProfile: string;
  setActiveProfile: (profile: string) => void;
}

export const useProfilesStore = create<ProfileState>((set) => ({
  profiles: [],
  activeProfile: "",
  selectedProfile: null,

  setSelectedProfile: (profile) =>
    set(() => ({
      selectedProfile: profile,
    })),

  addProfile: (profile) =>
    set((state) => ({
      profiles: [...state.profiles, { name: profile }],
    })),

  addMultipleProfiles: (allProfiles) =>
    set((state) => ({
      profiles: allProfiles,
    })),

  renameProfile: (oldProfile, newProfile) =>
    set((state) => ({
      profiles: [
        ...state.profiles.filter(
          (profileObj) => oldProfile !== profileObj.name,
        ),
        { name: newProfile },
      ],
    })),

  deleteProfile: (profile) =>
    set((state) => ({
      profiles: state.profiles.filter((p) => p.name !== profile),
    })),

  setActiveProfile: (profile) =>
    set(() => ({
      activeProfile: profile,
    })),
}));
