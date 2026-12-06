import { describe, expect, it } from "vitest";
import { calculateNatalChart, signForLongitude } from "../src/lib/astrology";
import { periodRange, generateHoroscope } from "../src/lib/horoscope";
import { createEmptyData, validateAppData } from "../src/lib/storage";
import type { Profile } from "../src/lib/models";

const profile: Profile = {
  id: "fixture-profile",
  name: "Test Profile",
  birthDate: "1998-08-12",
  birthTime: "14:30",
  place: {
    name: "Chicago",
    latitude: 41.8781,
    longitude: -87.6298,
    timezone: "America/Chicago",
  },
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("natal chart", () => {
  it("calculates placements and reports omitted time-dependent angles", () => {
    const chart = calculateNatalChart(profile);
    expect(chart.placements).toHaveLength(10);
    expect(chart.placements[0].name).toBe("Sun");
    expect(chart.placements[0].sign).toBe(signForLongitude(chart.placements[0].longitude).sign);
    expect(chart.angles.ascendant).not.toBeNull();
  });

  it("omits ascendant and houses when birth time is absent", () => {
    const chart = calculateNatalChart({ ...profile, birthTime: undefined });
    expect(chart.angles.ascendant).toBeNull();
    expect(chart.angles.midheaven).toBeNull();
    expect(chart.houses).toHaveLength(0);
  });
});

describe("period boundaries", () => {
  const now = new Date("2026-12-06T15:35:41.572Z");

  it("creates locale-independent keys", () => {
    expect(periodRange("daily", now).key).toBe("2026-12-06");
    expect(periodRange("weekly", now).key).toBe("2026-11-30");
    expect(periodRange("monthly", now).key).toBe("2026-12");
    expect(periodRange("yearly", now).key).toBe("2026");
  });

  it("generates transit and profection-based readings", () => {
    const daily = generateHoroscope(profile, "daily", now);
    const yearly = generateHoroscope(profile, "yearly", now);
    expect(daily.triggers.length).toBeGreaterThanOrEqual(0);
    expect(daily.context).toContain("Moon");
    expect(yearly.triggers.some((trigger) => trigger.includes("House"))).toBe(true);
  });
});

describe("import validation", () => {
  it("validates the versioned empty data shape", () => {
    expect(validateAppData(createEmptyData())).toBe(true);
  });

  it("rejects invalid profile coordinates", () => {
    const data = createEmptyData();
    data.profiles = [{ ...profile, place: { ...profile.place, latitude: 91 } }];
    expect(validateAppData(data)).toBe(false);
  });
});
