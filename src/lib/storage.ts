import type { AppData, Preferences, Profile } from "./models";

export const STORAGE_KEY = "webstrology:v1";

export const defaultPreferences = (): Preferences => ({
  theme: "system",
  timeFormat: "24h",
  visiblePeriods: { daily: true, weekly: true, monthly: true, yearly: true },
});

export function createEmptyData(): AppData {
  return {
    version: 1,
    profiles: [],
    activeProfileId: null,
    preferences: defaultPreferences(),
    horoscopeCache: {},
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPlace(value: unknown): boolean {
  if (!isObject(value)) return false;
  const latitude = value.latitude;
  const longitude = value.longitude;
  return (
    typeof value.name === "string" &&
    typeof value.timezone === "string" &&
    typeof latitude === "number" &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === "number" &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function validProfile(value: unknown): value is Profile {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.birthDate === "string" &&
    (value.birthTime === undefined || typeof value.birthTime === "string") &&
    validPlace(value.place) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

export function validateAppData(value: unknown): value is AppData {
  if (!isObject(value) || value.version !== 1) return false;
  if (!Array.isArray(value.profiles) || !value.profiles.every(validProfile)) return false;
  if (value.activeProfileId !== null && typeof value.activeProfileId !== "string") return false;
  if (!isObject(value.preferences) || !isObject(value.preferences.visiblePeriods)) return false;
  if (
    typeof value.preferences.theme !== "string" ||
    !["system", "light", "dark"].includes(value.preferences.theme)
  )
    return false;
  if (
    typeof value.preferences.timeFormat !== "string" ||
    !["12h", "24h"].includes(value.preferences.timeFormat)
  )
    return false;
  const periods = value.preferences.visiblePeriods as Record<string, unknown>;
  if (!["daily", "weekly", "monthly", "yearly"].every((key) => typeof periods[key] === "boolean"))
    return false;
  if (!isObject(value.horoscopeCache)) return false;
  return Object.values(value.horoscopeCache).every(
    (item) =>
      isObject(item) &&
      typeof item.period === "string" &&
      typeof item.periodKey === "string" &&
      typeof item.generatedAt === "string" &&
      typeof item.heading === "string" &&
      typeof item.context === "string" &&
      Array.isArray(item.triggers) &&
      typeof item.text === "string",
  );
}

export function loadAppData(): { data: AppData; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: createEmptyData(), error: null };
    const parsed: unknown = JSON.parse(raw);
    if (!validateAppData(parsed)) {
      return {
        data: createEmptyData(),
        error:
          "Stored data could not be validated. The original browser record was left unchanged.",
      };
    }
    return { data: parsed, error: null };
  } catch (error) {
    return {
      data: createEmptyData(),
      error:
        error instanceof Error
          ? `Browser storage could not be read: ${error.message}`
          : "Browser storage could not be read.",
    };
  }
}

export function saveAppData(data: AppData): string | null {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return null;
  } catch (error) {
    return error instanceof Error
      ? `Browser storage could not be updated: ${error.message}`
      : "Browser storage could not be updated.";
  }
}

export function cacheKey(profileId: string, period: string, periodKey: string): string {
  return `${profileId}:${period}:${periodKey}`;
}
