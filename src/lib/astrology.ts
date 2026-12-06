import * as Astronomy from "astronomy-engine";
import type { Aspect, NatalChart, Placement, Profile } from "./models";
import { birthDateToUtc } from "./time";

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (radiansValue: number) => (radiansValue * 180) / Math.PI;
const normalize = (longitude: number) => ((longitude % 360) + 360) % 360;

export const signs = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

export function signForLongitude(longitude: number): { sign: string; degree: number } {
  const normalized = normalize(longitude);
  const index = Math.floor(normalized / 30);
  return { sign: signs[index], degree: normalized - index * 30 };
}

export function formatLongitude(longitude: number): string {
  const whole = signForLongitude(longitude);
  const deg = Math.floor(whole.degree);
  const minutes = Math.round((whole.degree - deg) * 60);
  return `${deg}°${minutes.toString().padStart(2, "0")}′ ${whole.sign}`;
}

export function longitudeDifference(a: number, b: number): number {
  const difference = Math.abs(normalize(a) - normalize(b));
  return Math.min(difference, 360 - difference);
}

function retrograde(body: Astronomy.Body, date: Date): boolean {
  if (body === Astronomy.Body.Sun) return false;
  const now = Astronomy.EclipticLongitude(body, date);
  const later = Astronomy.EclipticLongitude(body, new Date(date.getTime() + 86400000));
  const difference = normalize(later - now);
  return difference > 180;
}

export function calculateAngles(date: Date, latitude: number, longitude: number) {
  const lst = normalize(Astronomy.SiderealTime(date) * 15 + longitude);
  const theta = radians(lst);
  const phi = radians(latitude);
  const epsilon = radians(23.439291);
  const ascendant = normalize(
    degrees(
      Math.atan2(
        -Math.cos(theta),
        Math.sin(theta) * Math.cos(epsilon) + Math.tan(phi) * Math.sin(epsilon),
      ),
    ),
  );
  const midheaven = normalize(
    degrees(Math.atan2(Math.sin(theta), Math.cos(theta) * Math.cos(epsilon))),
  );
  return { ascendant, midheaven, ic: normalize(midheaven + 180) };
}

export function houseForLongitude(longitude: number, ascendant: number | null): number | null {
  if (ascendant === null) return null;
  return Math.floor(normalize(longitude - ascendant) / 30) + 1;
}

export function calculateNatalChart(profile: Profile): NatalChart {
  const birth = birthDateToUtc(profile.birthDate, profile.birthTime, profile.place.timezone);
  const date = birth ?? new Date(`${profile.birthDate}T12:00:00Z`);
  const supportedBodies: Array<[string, Astronomy.Body]> = [
    ["Sun", Astronomy.Body.Sun],
    ["Moon", Astronomy.Body.Moon],
    ["Mercury", Astronomy.Body.Mercury],
    ["Venus", Astronomy.Body.Venus],
    ["Mars", Astronomy.Body.Mars],
    ["Jupiter", Astronomy.Body.Jupiter],
    ["Saturn", Astronomy.Body.Saturn],
    ["Uranus", Astronomy.Body.Uranus],
    ["Neptune", Astronomy.Body.Neptune],
    ["Pluto", Astronomy.Body.Pluto],
  ];

  const angles = profile.birthTime
    ? calculateAngles(date, profile.place.latitude, profile.place.longitude)
    : { ascendant: null, midheaven: null, ic: null };

  const placements: Placement[] = supportedBodies.map(([name, body]) => {
    const longitudeValue =
      body === Astronomy.Body.Sun
        ? normalize(Astronomy.SunPosition(date).elon)
        : normalize(Astronomy.EclipticLongitude(body, date));
    const signInfo = signForLongitude(longitudeValue);
    return {
      name,
      longitude: longitudeValue,
      sign: signInfo.sign,
      degree: signInfo.degree,
      house: houseForLongitude(longitudeValue, angles.ascendant),
      retrograde: retrograde(body, date),
      supported: true,
    };
  });

  const houses =
    angles.ascendant === null
      ? []
      : Array.from({ length: 12 }, (_, index) => normalize(angles.ascendant! + index * 30));

  const aspectDefinitions: Array<[Aspect["type"], number, number]> = [
    ["Conjunction", 0, 8],
    ["Sextile", 60, 5],
    ["Square", 90, 7],
    ["Trine", 120, 7],
    ["Opposition", 180, 8],
  ];
  const aspects: Aspect[] = [];
  for (let i = 0; i < placements.length; i += 1) {
    for (let j = i + 1; j < placements.length; j += 1) {
      const separation = longitudeDifference(placements[i].longitude, placements[j].longitude);
      for (const [type, angle, orb] of aspectDefinitions) {
        const difference = Math.abs(separation - angle);
        if (difference <= orb) {
          aspects.push({
            planetA: placements[i].name,
            planetB: placements[j].name,
            type,
            angle,
            orb: difference,
          });
          break;
        }
      }
    }
  }

  return {
    placements,
    houses,
    angles,
    aspects,
    conventions: [
      "Tropical zodiac",
      "Equal houses in 30-degree increments",
      "Conjunction 8°, opposition 8°, square and trine 7°, sextile 5°",
      "Astronomy Engine 2.1.19, a browser-compatible ephemeris library",
      "North Node and Chiron are omitted because this release does not have independently validated browser calculations for them",
    ],
  };
}

export function planetaryLongitude(body: Astronomy.Body, date: Date): number {
  if (body === Astronomy.Body.Sun) {
    return normalize(Astronomy.SunPosition(date).elon);
  }
  return normalize(Astronomy.EclipticLongitude(body, date));
}
