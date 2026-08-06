import { desc } from "drizzle-orm";
import { getDb } from "../../../db";
import { odourReports } from "../../../db/schema";

type ReportInput = {
  latitude?: number;
  longitude?: number;
  gridEasting?: number;
  gridNorthing?: number;
  odourType?: string;
  intensity?: number;
  noticedAt?: string;
};

export async function GET() {
  try {
    const rows = await getDb().select().from(odourReports).orderBy(desc(odourReports.createdAt)).limit(500);
    return Response.json({ reports: rows });
  } catch {
    return Response.json({ reports: [] });
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json() as ReportInput;
    if (![payload.latitude, payload.longitude, payload.gridEasting, payload.gridNorthing, payload.intensity].every(Number.isFinite) || !payload.odourType || !payload.noticedAt) {
      return Response.json({ error: "Missing or invalid report details." }, { status: 400 });
    }

    let weather = null;
    try {
      const weatherResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${payload.latitude}&longitude=${payload.longitude}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m&wind_speed_unit=mph&timezone=UTC`);
      weather = weatherResponse.ok ? (await weatherResponse.json()).current : null;
    } catch {
      // A temporary weather-provider problem must not prevent the report itself being recorded.
    }
    const [report] = await getDb().insert(odourReports).values({
      latitude: payload.latitude!,
      longitude: payload.longitude!,
      gridEasting: Math.floor(payload.gridEasting! / 150) * 150,
      gridNorthing: Math.floor(payload.gridNorthing! / 150) * 150,
      odourType: payload.odourType.trim().slice(0, 120),
      intensity: Math.max(0, Math.min(6, Math.round(payload.intensity!))),
      noticedAt: payload.noticedAt,
      temperatureC: weather?.temperature_2m ?? null,
      humidityPercent: weather?.relative_humidity_2m ?? null,
      pressureHpa: weather?.surface_pressure ?? null,
      windSpeedMph: weather?.wind_speed_10m ?? null,
      windDirectionDegrees: weather?.wind_direction_10m ?? null,
      weatherObservedAt: weather?.time ?? new Date().toISOString(),
    }).returning();
    return Response.json({ report }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("no such table")
      ? "Report storage is still being prepared. Please refresh and try again in a moment."
      : "The report could not be saved. Please try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}
