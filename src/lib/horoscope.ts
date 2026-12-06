import * as Astronomy from "astronomy-engine";
import type { CachedHoroscope, HoroscopePeriod, Profile } from "./models";
import {
  calculateNatalChart,
  formatLongitude,
  longitudeDifference,
  planetaryLongitude,
  signForLongitude,
} from "./astrology";

export interface PeriodRange {
  key: string;
  start: Date;
  end: Date;
  label: string;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function periodRange(period: HoroscopePeriod, now = new Date()) {
  const start = new Date(now);
  let end = new Date(now);
  let key = "";
  if (period === "daily") {
    start.setHours(0, 0, 0, 0);
    end = new Date(start);
    end.setDate(end.getDate() + 1);
    key = isoDate(start);
  } else if (period === "weekly") {
    const day = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - day);
    start.setHours(0, 0, 0, 0);
    end = new Date(start);
    end.setDate(end.getDate() + 7);
    key = isoDate(start);
  } else if (period === "monthly") {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
  } else {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    end = new Date(start.getFullYear() + 1, 0, 1);
    key = String(start.getFullYear());
  }
  return {
    key,
    start,
    end,
    label:
      period === "daily"
        ? start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
        : `${start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} to ${new Date(end.getTime() - 1).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`,
  } satisfies PeriodRange;
}

const periodContext: Record<HoroscopePeriod, string> = {
  daily:
    "The daily view follows the fast-moving Moon, which describes mood shifts and immediate emphasis rather than fixed fate.",
  weekly:
    "The weekly view is a modern 7-day transit digest. It gives extra weight to Sun, Mercury, Venus, and Mars contacts and any New or Full Moon within the window.",
  monthly:
    "The monthly view follows the Sun through the chart houses and marks the New Moon and Full Moon placements for the month.",
  yearly:
    "The yearly view combines slow Jupiter and Saturn house/aspect cycles with Hellenistic Annual Profections. Each year advances the profected house one place from the Ascendant, or from the natal Sun sign if a birth time is unavailable.",
};

function aspectName(separation: number): string | null {
  const types: Array<[number, number, string]> = [
    [0, 8, "conjunction"],
    [60, 5, "sextile"],
    [90, 7, "square"],
    [120, 7, "trine"],
    [180, 8, "opposition"],
  ];
  for (const [angle, orb, name] of types) {
    if (Math.abs(longitudeDifference(separation, angle)) <= orb) return name;
  }
  return null;
}

export function generateHoroscope(
  profile: Profile,
  period: HoroscopePeriod,
  now = new Date(),
): CachedHoroscope {
  const range = periodRange(period, now);
  const chart = calculateNatalChart(profile);
  const moon = signForLongitude(planetaryLongitude(Astronomy.Body.Moon, range.start));
  const moonHouse =
    chart.angles.ascendant === null
      ? null
      : (chart.placements.find((item) => item.name === "Moon")?.house ?? null);
  const triggers: string[] = [];
  let text = "";

  if (period === "daily") {
    if (chart.placements.length) {
      for (const natal of chart.placements) {
        const transit = planetaryLongitude(Astronomy.Body.Moon, range.start);
        const separation = longitudeDifference(transit, natal.longitude);
        const aspect = aspectName(separation);
        if (aspect) {
          triggers.push(`Transiting Moon ${aspect} natal ${natal.name}`);
        }
      }
      triggers.slice(0, 3);
    }
    const houseLine =
      chart.angles.ascendant === null
        ? "A birth time was not provided, so this reading does not assign a Moon house."
        : `It falls in House ${moonHouse ?? "outside the equal-house fallback"}.`;
    text = `The Moon is in ${moon.sign}. ${houseLine} Use the day to notice immediate reactions rather than fixed outcomes.`;
  } else if (period === "weekly") {
    const inner = [
      ["Sun", Astronomy.Body.Sun],
      ["Mercury", Astronomy.Body.Mercury],
      ["Venus", Astronomy.Body.Venus],
      ["Mars", Astronomy.Body.Mars],
    ] as const;
    const candidates: Array<{ text: string; orb: number }> = [];
    for (let day = 0; day < 7; day += 1) {
      const date = new Date(range.start);
      date.setDate(date.getDate() + day);
      for (const [name, body] of inner) {
        const transitLongitude = planetaryLongitude(body, date);
        for (const natal of chart.placements) {
          const separation = longitudeDifference(transitLongitude, natal.longitude);
          const aspect = aspectName(separation);
          if (aspect) {
            const orb = Math.min(8, separation);
            candidates.push({
              text: `Transiting ${name} ${aspect} natal ${natal.name}, peak ${date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`,
              orb,
            });
          }
        }
      }
    }
    for (const candidate of candidates.sort((a, b) => a.orb - b.orb).slice(0, 3)) {
      triggers.push(candidate.text);
    }
    text = triggers.length
      ? "The closest inner-planet contacts this week emphasize the areas named by these natal placements."
      : "No exact inner-planet contact is prominent in this 7-day window.";
  } else if (period === "monthly") {
    const sun = signForLongitude(planetaryLongitude(Astronomy.Body.Sun, range.start));
    const newMoon = Astronomy.SearchMoonPhase(0, range.start, 31);
    const fullMoon = Astronomy.SearchMoonPhase(180, range.start, 31);
    if (newMoon) {
      const moonSign = signForLongitude(
        Astronomy.EclipticLongitude(Astronomy.Body.Moon, newMoon.date),
      );
      triggers.push(`New Moon at ${moonSign.sign}`);
    }
    if (fullMoon) {
      const moonSign = signForLongitude(
        Astronomy.EclipticLongitude(Astronomy.Body.Moon, fullMoon.date),
      );
      triggers.push(`Full Moon at ${moonSign.sign}`);
    }
    const natalSun = chart.placements.find((item) => item.name === "Sun");
    text = `The Sun enters the month from ${sun.sign}. ${natalSun ? `It relates to natal Sun at ${formatLongitude(natalSun.longitude)}.` : ""} The lunations mark points for starting and reviewing monthly themes.`;
  } else {
    const age = now.getUTCFullYear() - Number(profile.birthDate.slice(0, 4));
    const asc = chart.angles.ascendant;
    const natalSun = chart.placements.find((item) => item.name === "Sun");
    const profectedHouse = asc === null ? (((age % 12) + 11) % 12) + 1 : 1 + (age % 12);
    const sunSignHouse = natalSun ? Math.floor(natalSun.longitude / 30) + 1 : null;
    const usedHouse = asc === null ? (sunSignHouse ?? null) : profectedHouse;
    triggers.push(
      `Year ${age}: ${usedHouse ? `${usedHouse}${ordinal(usedHouse)} House` : "Solar house"} profection`,
    );
    for (const [name, body] of [
      ["Jupiter", Astronomy.Body.Jupiter],
      ["Saturn", Astronomy.Body.Saturn],
    ] as const) {
      const longitudeValue = planetaryLongitude(body, range.start);
      const house =
        chart.angles.ascendant === null
          ? null
          : 1 + Math.floor(longitudeDifference(longitudeValue, chart.angles.ascendant) / 30);
      triggers.push(
        `${name} at ${formatLongitude(longitudeValue)}${house ? `, ${house}${ordinal(house)} House` : ""}`,
      );
    }
    text =
      asc === null
        ? `This year uses the natal Sun sign as a Solar-house fallback because no birth time was supplied. ${usedHouse ? `The fallback places the profection in House ${usedHouse}.` : ""}`
        : `Age ${age} advances the annual profection to House ${profectedHouse}.`;
  }

  return {
    period,
    periodKey: range.key,
    generatedAt: new Date().toISOString(),
    heading: range.label,
    context: periodContext[period],
    triggers,
    text,
  };
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return "th";
  if (value % 10 === 1) return "st";
  if (value % 10 === 2) return "nd";
  if (value % 10 === 3) return "rd";
  return "th";
}
