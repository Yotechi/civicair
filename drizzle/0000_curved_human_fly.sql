CREATE TABLE `odour_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`grid_easting` integer NOT NULL,
	`grid_northing` integer NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`odour_type` text NOT NULL,
	`intensity` integer NOT NULL,
	`noticed_at` text NOT NULL,
	`temperature_c` real,
	`humidity_percent` real,
	`pressure_hpa` real,
	`wind_speed_mph` real,
	`wind_direction_degrees` real,
	`weather_observed_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
