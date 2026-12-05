import type { LocalDevice } from "./types";

const DEVICES = "plasma.devices.v1";
export const ACTIVE = "plasma.activeDevice";
const TEMPS = "plasma.tempHistory.v1";
const PLAYLISTS = "plasma.playlists.v1";

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const v = window.localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* quota */
  }
}

export const loadLocalDevices = () => read<LocalDevice[]>(DEVICES, []);
export const saveLocalDevices = (d: LocalDevice[]) => write(DEVICES, d);

export interface TempPoint {
  t: number;
  c: number;
  avg: number;
}
export const loadTemps = (deviceId: string) => read<TempPoint[]>(`${TEMPS}.${deviceId}`, []);
export const saveTemps = (deviceId: string, p: TempPoint[]) => write(`${TEMPS}.${deviceId}`, p);

export interface PlaylistItem {
  uid: string;
  kind: "preset" | "pattern";
  name: string;
  effect: string;
  colours: string[];
  speed: number;
  useSpeed: boolean;
}
export interface Playlist {
  id: string;
  name: string;
  seconds: number;
  loop: boolean;
  items: PlaylistItem[];
}
export const loadPlaylists = () => read<Playlist[]>(PLAYLISTS, []);
export const savePlaylists = (p: Playlist[]) => write(PLAYLISTS, p);
