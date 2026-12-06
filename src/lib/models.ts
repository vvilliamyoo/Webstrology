export type Theme = "system" | "light" | "dark";
export type TimeFormat = "12h" | "24h";
export type HoroscopePeriod = "daily" | "weekly" | "monthly" | "yearly";

export interface PlaceSelection {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  country?: string;
  admin1?: string;
}

export interface Profile {
  id: string;
  name: string;
  birthDate: string;
  birthTime?: string;
  place: PlaceSelection;
  createdAt: string;
  updatedAt: string;
}

export interface Preferences {
  theme: Theme;
  timeFormat: TimeFormat;
  visiblePeriods: Record<HoroscopePeriod, boolean>;
}

export interface AppData {
  version: 1;
  profiles: Profile[];
  activeProfileId: string | null;
  preferences: Preferences;
  horoscopeCache: Record<string, CachedHoroscope>;
}

export interface CachedHoroscope {
  period: HoroscopePeriod;
  periodKey: string;
  generatedAt: string;
  heading: string;
  context: string;
  triggers: string[];
  text: string;
}

export interface Placement {
  name: string;
  longitude: number;
  sign: string;
  degree: number;
  house: number | null;
  retrograde: boolean;
  supported: boolean;
  limitation?: string;
}

export interface Aspect {
  planetA: string;
  planetB: string;
  type: "Conjunction" | "Sextile" | "Square" | "Trine" | "Opposition";
  angle: number;
  orb: number;
}

export interface NatalChart {
  placements: Placement[];
  houses: number[];
  angles: { ascendant: number | null; midheaven: number | null; ic: number | null };
  aspects: Aspect[];
  conventions: string[];
}
