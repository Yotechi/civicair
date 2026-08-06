import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const odourReports = sqliteTable("odour_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gridEasting: integer("grid_easting").notNull(),
  gridNorthing: integer("grid_northing").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  odourType: text("odour_type").notNull(),
  suspectedSource: text("suspected_source"),
  intensity: integer("intensity").notNull(),
  noticedAt: text("noticed_at").notNull(),
  stillOccurring: text("still_occurring"),
  duration: text("duration"),
  impact: text("impact"),
  temperatureC: real("temperature_c"),
  humidityPercent: real("humidity_percent"),
  pressureHpa: real("pressure_hpa"),
  windSpeedMph: real("wind_speed_mph"),
  windDirectionDegrees: real("wind_direction_degrees"),
  weatherObservedAt: text("weather_observed_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("idx_odour_reports_created_at").on(table.createdAt)]);
