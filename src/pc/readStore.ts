// L1-RESET: a mail that has been read stays read, even after its window closes or the player leaves the desk.
// Item ids repeat across sessions ("<eventId>#<n>"), so a new session calls reset().
import { create } from 'zustand'

interface ReadState { read: Record<string, true>; folderOf: Record<string, string>; markRead: (id: string) => void; moveTo: (id: string, folder: string) => void; reset: () => void }

export const useReadStore = create<ReadState>((set) => ({
  read: {},
  folderOf: {},
  markRead: (id) => set((s) => (s.read[id] ? s : { read: { ...s.read, [id]: true } })),
  moveTo: (id, folder) => set((s) => ({ folderOf: { ...s.folderOf, [id]: folder } })),
  reset: () => set({ read: {}, folderOf: {} }),
}))
