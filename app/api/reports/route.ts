import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { odourReports } from "../../../db/schema";

type ReportInput = {
  latitude?: number;
  longitude?: number;
  gridEasting?: number;
  gridNorthing?: number;
  odourType?: string;
  suspectedSource?: string;
  intensity?: number;
  noticedAt?: string;
  stillOccurring?: string;
  duration?: string;
  impact?: string;
};

type WeatherSnapshot = {
  temperatureC: number;
  humidityPercent: number;
  pressureHpa: number;
  windSpeedMph: number;
  windDirectionDegrees: number;
  observedAt: string;
};

async function getWeatherSnapshot(latitude: number, longitude: number, noticedAt: string): Promise<WeatherSnapshot | null> {
  const noticed = new Date(noticedAt);
  if (Number.isNaN(noticed.getTime()) || noticed.getTime() > Date.now() + 60 * 60 * 1000) return null;
  const londonParts = (value: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(value).map(part => [part.type, part.value]));
  const noticedParts = londonParts(noticed);
  const todayParts = londonParts(new Date());
  const date = `${noticedParts.year}-${noticedParts.month}-${noticedParts.day}`;
  const today = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
  const host = date >= today
    ? "https://api.open-meteo.com/v1/forecast"
    : date >= "2022-01-01"
      ? "https://historical-forecast-api.open-meteo.com/v1/forecast"
      : "https://archive-api.open-meteo.com/v1/archive";
  const params = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude), start_date: date, end_date: date,
    hourly: "temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m",
    wind_speed_unit: "mph", timezone: "Europe/London",
  });
  const response = await fetch(`${host}?${params}`);
  if (!response.ok) return null;
  const data = await response.json() as { hourly?: Record<string, Array<number | string | null>> };
  const hourly = data.hourly;
  const times = hourly?.time as string[] | undefined;
  if (!hourly || !times?.length) return null;
  const requestedHour = `${date}T${noticedParts.hour}:00`;
  let index = times.indexOf(requestedHour);
  if (index < 0) index = times.reduce((best, time, current) => Math.abs(new Date(time).getTime() - noticed.getTime()) < Math.abs(new Date(times[best]).getTime() - noticed.getTime()) ? current : best, 0);
  const values = [hourly.temperature_2m?.[index], hourly.relative_humidity_2m?.[index], hourly.surface_pressure?.[index], hourly.wind_speed_10m?.[index], hourly.wind_direction_10m?.[index]];
  if (values.some(value => typeof value !== "number")) return null;
  return { temperatureC: values[0] as number, humidityPercent: values[1] as number, pressureHpa: values[2] as number, windSpeedMph: values[3] as number, windDirectionDegrees: values[4] as number, observedAt: times[index] };
}

export async function GET() {
  try {
    const db = getDb();
    const rows = await db.select().from(odourReports).orderBy(desc(odourReports.createdAt)).limit(500);
    for (const report of rows.filter(row => row.temperatureC == null).slice(0, 10)) {
      try {
        const snapshot = await getWeatherSnapshot(report.latitude, report.longitude, report.noticedAt);
        if (!snapshot) continue;
        await db.update(odourReports).set({ temperatureC: snapshot.temperatureC, humidityPercent: snapshot.humidityPercent, pressureHpa: snapshot.pressureHpa, windSpeedMph: snapshot.windSpeedMph, windDirectionDegrees: snapshot.windDirectionDegrees, weatherObservedAt: snapshot.observedAt }).where(eq(odourReports.id, report.id));
        Object.assign(report, snapshot, { weatherObservedAt: snapshot.observedAt });
      } catch { /* The report remains available even if historical weather cannot be backfilled. */ }
    }
    return Response.json({ reports: rows });
  } catch {
    return Response.json({ reports: [] });
  }
}

export async function POST(request: Request) {
  try {
    const reportDay = new Date().toISOString().slice(0, 10);
    if (request.headers.get("cookie")?.split(";").some(cookie => cookie.trim() === `civicair_report_day=${reportDay}`)) {
      return Response.json({ error: "This device has already submitted a report today." }, { status: 429 });
    }
    const payload = await request.json() as ReportInput;
    if (![payload.latitude, payload.longitude, payload.gridEasting, payload.gridNorthing, payload.intensity].every(Number.isFinite) || !payload.odourType || !payload.noticedAt || !payload.stillOccurring || !payload.duration) {
      return Response.json({ error: "Missing or invalid report details." }, { status: 400 });
    }
    const noticedTime = new Date(payload.noticedAt).getTime();
    if (!Number.isFinite(noticedTime) || noticedTime > Date.now() + 5 * 60 * 1000 || noticedTime < Date.now() - 30 * 24 * 60 * 60 * 1000) {
      return Response.json({ error: "The first-noticed time must be within the past 30 days and cannot be in the future." }, { status: 400 });
    }

    let weather: WeatherSnapshot | null = null;
    try {
      weather = await getWeatherSnapshot(payload.latitude!, payload.longitude!, payload.noticedAt);
    } catch {
      // A temporary weather-provider problem must not prevent the report itself being recorded.
    }
    const [report] = await getDb().insert(odourReports).values({
      latitude: payload.latitude!,
      longitude: payload.longitude!,
      gridEasting: Math.floor(payload.gridEasting! / 150) * 150,
      gridNorthing: Math.floor(payload.gridNorthing! / 150) * 150,
      odourType: payload.odourType.trim().slice(0, 120),
      suspectedSource: payload.suspectedSource?.trim().slice(0, 160) || null,
      intensity: Math.max(0, Math.min(6, Math.round(payload.intensity!))),
      noticedAt: payload.noticedAt,
      stillOccurring: payload.stillOccurring?.trim().slice(0, 80) || null,
      duration: payload.duration?.trim().slice(0, 80) || null,
      impact: payload.impact?.trim().slice(0, 500) || null,
      temperatureC: weather?.temperatureC ?? null,
      humidityPercent: weather?.humidityPercent ?? null,
      pressureHpa: weather?.pressureHpa ?? null,
      windSpeedMph: weather?.windSpeedMph ?? null,
      windDirectionDegrees: weather?.windDirectionDegrees ?? null,
      weatherObservedAt: weather?.observedAt ?? null,
    }).returning();
    const midnight = new Date();
    midnight.setUTCHours(24, 0, 0, 0);
    const maxAge = Math.max(60, Math.floor((midnight.getTime() - Date.now()) / 1000));
    return Response.json({ report }, { status: 201, headers: { "Set-Cookie": `civicair_report_day=${reportDay}; Max-Age=${maxAge}; Path=/; SameSite=Lax; Secure` } });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("no such table")
      ? "Report storage is still being prepared. Please refresh and try again in a moment."
      : "The report could not be saved. Please try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}
