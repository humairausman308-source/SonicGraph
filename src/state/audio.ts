import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Mode = 'earcons'|'both'|'speech';
export interface AudioEvent {
  seq: number; type: string; node: string; sound: string;
  pan: number; pitch: number; time: string; speech?: string;
}
interface AudioState {
  master: number; earcon: number; voice: number; speed: number;
  mode: Mode; muted: boolean; events: AudioEvent[];
  update: (p: Partial<AudioState>) => void;
}

export const useAudio = create<AudioState>()(persist(set => ({
  master: 0.7, earcon: 0.8, voice: 0.8, speed: 1, mode: 'earcons', muted: false, events: [],
  update: p => set(p),
}), { name: 'sonicgraph-audio', partialize: ({ events, muted, ...rest }) => rest }));