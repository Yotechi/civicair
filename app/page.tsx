"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const GRID_SIZE_METRES = 150;

type WeatherSnapshot = { temperatureC: number | null; humidityPercent: number | null; pressureHpa: number | null; windSpeedMph: number | null; windDirectionDegrees: number | null; observedAt: string | null };
type MapCell = { lat: number; lng: number; count: number; latestReport: string; weather: WeatherSnapshot };
type SelectedWeather = { status: "idle" | "loading" | "ready" | "error"; lat?: number; lng?: number; temperatureC?: number; humidityPercent?: number; pressureHpa?: number; windSpeedMph?: number; windDirectionDegrees?: number; observedAt?: string };
type ApiReport = {
  gridEasting: number;
  gridNorthing: number;
  latitude: number;
  longitude: number;
  noticedAt: string;
  temperatureC: number | null;
  humidityPercent: number | null;
  pressureHpa: number | null;
  windSpeedMph: number | null;
  windDirectionDegrees: number | null;
  weatherObservedAt: string | null;
};

const compassDirection = (degrees: number) => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(degrees / 22.5) % 16];
const localDateTimeValue = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const weatherMarkup = (weather: WeatherSnapshot) => weather.temperatureC == null || weather.humidityPercent == null || weather.pressureHpa == null || weather.windSpeedMph == null || weather.windDirectionDegrees == null
  ? `<div class="snapshot-weather"><b>Weather when reported</b><span>Historical weather is currently unavailable for this report.</span></div>`
  : `<div class="snapshot-weather"><b>Weather when first noticed</b><span>${weather.temperatureC}°C · ${weather.humidityPercent}% humidity</span><span>${Math.round(weather.pressureHpa).toLocaleString()} hPa · wind ${compassDirection(weather.windDirectionDegrees)} ${Math.round(weather.windSpeedMph)} mph</span><small>Nearest hourly record: ${weather.observedAt ?? "time unavailable"}</small></div>`;

function Mark() {
  return <span className="mark" aria-hidden="true"><i /><i /><i /></span>;
}

function OpenStreetReportMap({ timeRange, reportVersion, onLocationSelect }: { timeRange: string; reportVersion: number; onLocationSelect: (lat: number, lng: number) => void }) {
  const mapElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;

    async function startMap() {
      const L = await import("leaflet");
      const proj4 = (await import("proj4")).default;
      if (!mapElement.current || cancelled) return;
      map = L.map(mapElement.current, { zoomControl: true, scrollWheelZoom: true }).setView([54.45, -3.15], 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      let selectionMarker: import("leaflet").CircleMarker | undefined;
      map.on("click", event => {
        if (selectionMarker) selectionMarker.setLatLng(event.latlng);
        else selectionMarker = L.circleMarker(event.latlng, { radius: 7, color: "#fff", weight: 3, fillColor: "#2d6b58", fillOpacity: 1 }).addTo(map!);
        onLocationSelect(event.latlng.lat, event.latlng.lng);
      });

      const britishNationalGrid = "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.1502,0.247,0.8421,-20.4894 +units=m +no_defs";
      const toGrid = (lat: number, lng: number) => proj4("EPSG:4326", britishNationalGrid, [lng, lat]);
      const toLatLng = (easting: number, northing: number): [number, number] => {
        const [lng, lat] = proj4(britishNationalGrid, "EPSG:4326", [easting, northing]);
        return [lat, lng];
      };
      const gridLayer = L.layerGroup().addTo(map);
      const drawVisibleGrid = () => {
        gridLayer.clearLayers();
        if (map!.getZoom() < 13) return;
        const bounds = map!.getBounds().pad(.08);
        const corners = [
          toGrid(bounds.getSouth(), bounds.getWest()), toGrid(bounds.getSouth(), bounds.getEast()),
          toGrid(bounds.getNorth(), bounds.getWest()), toGrid(bounds.getNorth(), bounds.getEast()),
        ];
        const minE = Math.floor(Math.min(...corners.map(point => point[0])) / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        const maxE = Math.ceil(Math.max(...corners.map(point => point[0])) / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        const minN = Math.floor(Math.min(...corners.map(point => point[1])) / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        const maxN = Math.ceil(Math.max(...corners.map(point => point[1])) / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        for (let northing = minN; northing <= maxN; northing += GRID_SIZE_METRES) {
          L.polyline([toLatLng(minE, northing), toLatLng(maxE, northing)], { color: "#315c52", weight: .55, opacity: .3, interactive: false }).addTo(gridLayer);
        }
        for (let easting = minE; easting <= maxE; easting += GRID_SIZE_METRES) {
          L.polyline([toLatLng(easting, minN), toLatLng(easting, maxN)], { color: "#315c52", weight: .55, opacity: .3, interactive: false }).addTo(gridLayer);
        }
      };
      drawVisibleGrid();
      map.on("moveend zoomend resize", drawVisibleGrid);

      const accuracyNotice = L.control({ position: "bottomright" });
      accuracyNotice.onAdd = () => {
        const element = L.DomUtil.create("div", "grid-accuracy-note");
        const update = () => {
          const zoom = map!.getZoom();
          element.textContent = zoom < 9
            ? "UK heat overview · zoom in for local detail"
            : zoom < 13
              ? "Local heat areas · zoom in for 150 m privacy cells"
              : "British National Grid · 150 m privacy cells";
        };
        update();
        map!.on("zoomend", update);
        return element;
      };
      accuracyNotice.addTo(map);

      const baseCells: MapCell[] = [];
      const displayMinimum = 3;
      const rangeMilliseconds = timeRange === "24 hours" ? 24 * 60 * 60 * 1000 : timeRange === "7 days" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
      const cutoff = Date.now() - rangeMilliseconds;
      try {
        const liveResponse = await fetch("/api/reports");
        const liveData = liveResponse.ok ? await liveResponse.json() as { reports?: ApiReport[] } : { reports: [] };
        const grouped = new Map<string, ApiReport[]>();
        for (const report of liveData.reports ?? []) {
          const noticedTime = new Date(report.noticedAt).getTime();
          if (!Number.isFinite(noticedTime) || noticedTime < cutoff || noticedTime > Date.now() + 5 * 60 * 1000) continue;
          const groupedEasting = Math.floor(report.gridEasting / GRID_SIZE_METRES) * GRID_SIZE_METRES;
          const groupedNorthing = Math.floor(report.gridNorthing / GRID_SIZE_METRES) * GRID_SIZE_METRES;
          const key = `${groupedEasting}:${groupedNorthing}`;
          grouped.set(key, [...(grouped.get(key) ?? []), report]);
        }
        for (const group of grouped.values()) {
          if (group.length < displayMinimum) continue;
          group.sort((a, b) => new Date(b.noticedAt).getTime() - new Date(a.noticedAt).getTime());
          const latest = group[0];
          baseCells.push({ lat: latest.latitude, lng: latest.longitude, count: group.length, latestReport: new Date(latest.noticedAt).toLocaleString("en-GB"), weather: { temperatureC: latest.temperatureC, humidityPercent: latest.humidityPercent, pressureHpa: latest.pressureHpa, windSpeedMph: latest.windSpeedMph, windDirectionDegrees: latest.windDirectionDegrees, observedAt: latest.weatherObservedAt ? new Date(latest.weatherObservedAt).toLocaleString("en-GB") : null } });
        }
      } catch { /* The map remains usable if live reports cannot be loaded. */ }
      const colourFor = (count: number) => count >= 12 ? "#c9362f" : count >= 8 ? "#e56f32" : count >= 5 ? "#ed9b37" : "#d2bf3b";
      const reportCellLayer = L.layerGroup();
      const heatLayer = L.layerGroup().addTo(map);
      baseCells.forEach(({ lat, lng, count: rawCount, latestReport, weather }) => {
        const count = rawCount;
        if (count < displayMinimum) return;
        const [rawEasting, rawNorthing] = toGrid(lat, lng);
        const easting = Math.floor(rawEasting / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        const northing = Math.floor(rawNorthing / GRID_SIZE_METRES) * GRID_SIZE_METRES;
        const colour = colourFor(count);
        L.polygon([toLatLng(easting, northing), toLatLng(easting + GRID_SIZE_METRES, northing), toLatLng(easting + GRID_SIZE_METRES, northing + GRID_SIZE_METRES), toLatLng(easting, northing + GRID_SIZE_METRES)], { color: "#fff", weight: 1, fillColor: colour, fillOpacity: .78 })
          .bindTooltip(`<strong>${count} reports</strong><br><span>Latest: ${latestReport}</span>${weatherMarkup(weather)}`, { sticky: true, className: "grid-tooltip" })
          .bindPopup(`<strong>${count} odour reports</strong><br><span>Latest report: ${latestReport}</span>${weatherMarkup(weather)}<br><span>150 m privacy grid · ${timeRange}</span><br><small>Community observations do not establish a source.</small>`)
          .addTo(reportCellLayer);
      });

      const drawReportDetail = () => {
        const zoom = map!.getZoom();
        heatLayer.clearLayers();
        if (zoom >= 13) {
          if (!map!.hasLayer(reportCellLayer)) reportCellLayer.addTo(map!);
          return;
        }
        if (map!.hasLayer(reportCellLayer)) map!.removeLayer(reportCellLayer);
        if (!baseCells.length) return;

        if (zoom < 9) {
          const visible = baseCells.filter(cell => cell.count >= displayMinimum);
          const total = visible.reduce((sum, cell) => sum + cell.count, 0);
          const centreLat = visible.reduce((sum, cell) => sum + cell.lat * cell.count, 0) / total;
          const centreLng = visible.reduce((sum, cell) => sum + cell.lng * cell.count, 0) / total;
          const scale = zoom <= 6 ? 1.8 : zoom === 7 ? 1.25 : .75;
          [
            { radius: 15000 * scale, colour: "#f2cf43", opacity: .18 },
            { radius: 8000 * scale, colour: "#ed8737", opacity: .25 },
            { radius: 3300 * scale, colour: "#c9362f", opacity: .36 },
          ].forEach(area => L.circle([centreLat, centreLng], { radius: area.radius, stroke: false, fillColor: area.colour, fillOpacity: area.opacity, interactive: false }).addTo(heatLayer));
          L.circle([centreLat, centreLng], { radius: 3300 * scale, stroke: false, fillColor: "#c9362f", fillOpacity: 0 })
            .bindTooltip(`<strong>${total} reports</strong><br><span>${timeRange} · zoom in for local detail</span>`, { sticky: true, className: "grid-tooltip" })
            .addTo(heatLayer);
          return;
        }

        const radius = zoom < 11 ? 850 : 360;
        baseCells.forEach(({ lat, lng, count: rawCount, latestReport, weather }) => {
          const count = rawCount;
          if (count < displayMinimum) return;
          L.circle([lat, lng], { radius: radius * 1.9, stroke: false, fillColor: "#f2cf43", fillOpacity: .13, interactive: false }).addTo(heatLayer);
          L.circle([lat, lng], { radius, stroke: false, fillColor: colourFor(count), fillOpacity: .34 })
            .bindTooltip(`<strong>${count} reports nearby</strong><br><span>Latest: ${latestReport} · zoom in for 150 m privacy cells</span>${weatherMarkup(weather)}`, { sticky: true, className: "grid-tooltip" })
            .addTo(heatLayer);
        });
      };
      drawReportDetail();
      map.on("zoomend", drawReportDetail);

      const commercialSites: Array<{ company: string; facility: string; coords: [number, number]; nation: string; sourceUrl?: string }> = [
        { company: "Envar Composting Ltd", facility: "Envar Composting Facility", coords: [52.359501, -0.042339] as [number, number], nation: "England" },
        { company: "Transwaste Recycling & Aggregates Ltd", facility: "Jameson Road Landfill", coords: [53.906722, -3.020081] as [number, number], nation: "England" },
        { company: "SUEZ Recycling and Recovery UK", facility: "Whinney Hill Landfill", coords: [53.769082, -2.363712] as [number, number], nation: "England" },
        { company: "Resources Management UK Ltd", facility: "Withyhedge Landfill", coords: [51.845689, -4.961986] as [number, number], nation: "Wales" },
        { company: "Valencia Waste Management Ltd", facility: "Pilsworth South Landfill", coords: [53.579475, -2.265492] as [number, number], nation: "England" },
        { company: "Biffa Waste Services Ltd", facility: "Roxby Landfill", coords: [53.639737, -0.616681] as [number, number], nation: "England" },
        { company: "Acumen Waste Services Ltd", facility: "Escrick Waste Treatment Facility", coords: [53.854833, -1.051057] as [number, number], nation: "England" },
        { company: "Dairy Crest Ltd", facility: "Davidstow Creamery", coords: [50.648612, -4.635385] as [number, number], nation: "England" },
        { company: "Omega Proteins Ltd", facility: "Penrith Rendering Facility", coords: [54.659562, -2.77636] as [number, number], nation: "England" },
        { company: "Walleys Quarry Ltd", facility: "Walleys Quarry Landfill", coords: [53.021416, -2.250797] as [number, number], nation: "England" },
        { company: "Alpha Resource Management Ltd", facility: "Mullaghglass Landfill", coords: [54.510831, -6.133492] as [number, number], nation: "Northern Ireland" },
        { company: "Tarbolton Landfill Ltd", facility: "Tarbolton Landfill", coords: [55.51292, -4.48648] as [number, number], nation: "Scotland" },
        { company: "Hills Waste Solutions Ltd", facility: "Lower Compton Landfill", coords: [51.438036, -1.969055], nation: "England", sourceUrl: "https://www.gov.uk/government/news/environment-agency-to-host-community-drop-in-for-odour-in-calne" },
        { company: "Biffa Waste Services Ltd", facility: "Poplars Landfill and Anaerobic Digestion Facility", coords: [52.6813, -2.00838], nation: "England", sourceUrl: "https://www.gov.uk/government/publications/biffa-waste-services-limited-poplars-anaerobic-digestion-plant-cannock-staffordshire/biffa-waste-services-limited-poplars-anaerobic-digestion-plant-cannock-staffordshire" },
        { company: "Octagon Green Solutions Ltd / Recyclogical Ltd", facility: "Blaydon Quarry Landfill (closed to waste deposits in 2021)", coords: [54.9566, -1.74481], nation: "England", sourceUrl: "https://www.gov.uk/government/news/landfill-companies-that-caused-misery-for-residents-hit-with-fines" },
        { company: "Mineral Processing Ltd", facility: "Ash Pits Quarry, South Elmsall", coords: [53.595697, -1.277905], nation: "England", sourceUrl: "https://www.gov.uk/government/news/site-checks-after-suspension-notice-served" },
        { company: "Windmill Services Ltd", facility: "Simonswood Industrial Estate", coords: [53.499833, -2.862444], nation: "England", sourceUrl: "https://www.gov.uk/government/news/permit-revoked-and-two-waste-sites-shut-down-in-waste-crack-down" },
      ];
      const commercialMarkers = commercialSites.map(site =>
        L.circleMarker(site.coords, { radius: 3, color: "#fff", weight: 1, fillColor: "#111", fillOpacity: 1 })
          .bindTooltip(site.company, { direction: "top", className: "company-tooltip" })
          .bindPopup(`<strong>${site.company}</strong><br><span>${site.facility} · ${site.nation}</span><br><small>Named in public regulator or government material concerning odour reports. This marker does not establish current non-compliance.</small>${site.sourceUrl ? `<br><a href="${site.sourceUrl}" target="_blank" rel="noreferrer">View official source ↗</a>` : ""}`)
          .addTo(map!)
      );
      const resizeCommercialMarkers = () => {
        const zoom = map!.getZoom();
        const radius = zoom <= 6 ? 2.5 : zoom <= 8 ? 3.5 : zoom <= 11 ? 5 : 6;
        const weight = zoom <= 8 ? 1 : 2;
        commercialMarkers.forEach(marker => marker.setStyle({ radius, weight }));
      };
      resizeCommercialMarkers();
      map.on("zoomend", resizeCommercialMarkers);

    }

    startMap();
    return () => { cancelled = true; map?.remove(); };
  }, [timeRange, reportVersion, onLocationSelect]);

  return <div className="openstreet-map" ref={mapElement} aria-label={`Interactive OpenStreetMap showing reports from the last ${timeRange}`} />;
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [timeRange, setTimeRange] = useState("24 hours");
  const [reportVersion, setReportVersion] = useState(0);
  const [selectedWeather, setSelectedWeather] = useState<SelectedWeather>({ status: "idle" });
  const [rateLimited, setRateLimited] = useState(false);
  const [postcode, setPostcode] = useState("");
  const [postcodeCoords, setPostcodeCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [submissionError, setSubmissionError] = useState("");
  const [postcodeStatus, setPostcodeStatus] = useState<{ type: "idle" | "checking" | "valid" | "invalid"; message: string }>({ type: "idle", message: "" });
  const [reportDateLimits] = useState(() => {
    const current = new Date();
    return {
      max: localDateTimeValue(current),
      min: localDateTimeValue(new Date(current.getTime() - 30 * 24 * 60 * 60 * 1000)),
    };
  });

  useEffect(() => {
    const hasReportedToday = document.cookie.split("; ").some(cookie => cookie.startsWith("civicair_report_day="));
    if (!hasReportedToday) return;
    const update = window.setTimeout(() => setRateLimited(true), 0);
    return () => window.clearTimeout(update);
  }, []);

  const loadMapWeather = useCallback(async (lat: number, lng: number) => {
    setSelectedWeather({ status: "loading", lat, lng });
    try {
      const params = new URLSearchParams({ latitude: lat.toFixed(5), longitude: lng.toFixed(5), current: "temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m", wind_speed_unit: "mph", timezone: "auto" });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!response.ok) throw new Error("weather unavailable");
      const data = await response.json();
      const current = data.current;
      setSelectedWeather({ status: "ready", lat, lng, temperatureC: current.temperature_2m, humidityPercent: current.relative_humidity_2m, pressureHpa: current.surface_pressure, windSpeedMph: current.wind_speed_10m, windDirectionDegrees: current.wind_direction_10m, observedAt: current.time });
    } catch {
      setSelectedWeather({ status: "error", lat, lng });
    }
  }, []);

  async function validatePostcode() {
    const cleaned = postcode.trim().toUpperCase();
    if (!/^[A-Z]{1,2}[0-9][0-9A-Z]?\s?[0-9][A-Z]{2}$/.test(cleaned)) {
      setPostcodeStatus({ type: "invalid", message: "Enter a complete UK postcode, for example PE27 4TA." });
      return false;
    }
    setPostcodeStatus({ type: "checking", message: "Checking postcode…" });
    try {
      const response = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(cleaned.replace(/\s/g, ""))}`);
      if (!response.ok) throw new Error("not found");
      const data = await response.json();
      const area = data.result.admin_district || data.result.region || data.result.country;
      setPostcode(data.result.postcode);
      const coords = { latitude: data.result.latitude, longitude: data.result.longitude };
      setPostcodeCoords(coords);
      setPostcodeStatus({ type: "valid", message: `Location found: ${area}. Your 150 m privacy cell is ready.` });
      return coords;
    } catch {
      setPostcodeStatus({ type: "invalid", message: "We could not find that postcode. Check it and try again." });
      return false;
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rateLimited) return;
    let coords = postcodeCoords;
    if (postcodeStatus.type !== "valid" || !coords) {
      const validated = await validatePostcode();
      if (!validated) return;
      coords = validated;
    }
    const formData = new FormData(event.currentTarget);
    setSubmissionError("");
    try {
      const proj4 = (await import("proj4")).default;
      const britishNationalGrid = "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.1502,0.247,0.8421,-20.4894 +units=m +no_defs";
      const [gridEasting, gridNorthing] = proj4("EPSG:4326", britishNationalGrid, [coords.longitude, coords.latitude]);
      const noticedAt = new Date(String(formData.get("noticedAt"))).toISOString();
      const response = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ latitude: coords.latitude, longitude: coords.longitude, gridEasting, gridNorthing, odourType: formData.get("odourType"), suspectedSource: formData.get("suspectedSource"), intensity: Number(formData.get("intensity")), noticedAt, stillOccurring: formData.get("stillOccurring"), duration: formData.get("duration"), impact: formData.get("impact") }) });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        if (response.status === 429) setRateLimited(true);
        throw new Error(result.error || "The report could not be saved.");
      }
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : "We could not save the report. Please try again.");
      return;
    }
    setRateLimited(true);
    setSubmitted(true);
    setReportVersion(version => version + 1);
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#map" aria-label="CivicAir map"><Mark /><span>CivicAir</span></a>
        <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Open navigation">{menuOpen ? "Close" : "Menu"}</button>
        <nav className={menuOpen ? "open" : ""} aria-label="Main navigation">
          <a href="#map" onClick={() => setMenuOpen(false)}>Live map</a>
          <a className="nav-report" href="#report" onClick={() => setMenuOpen(false)}>Report an issue</a>
          <a href="#activity" onClick={() => setMenuOpen(false)}>Local activity</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#privacy" onClick={() => setMenuOpen(false)}>Privacy</a>
        </nav>
      </header>

      <section className="map-section" id="map">
        <div className="map-header">
          <div><h2>UK community odour map</h2><p>Black dots identify documented commercial sites; coloured areas appear when at least three reports fall within the same privacy cell.</p></div>
          <div className="range-picker" aria-label="Map time range">{["24 hours", "7 days", "30 days"].map(range => <button key={range} className={timeRange === range ? "active" : ""} onClick={() => setTimeRange(range)}>{range}</button>)}</div>
        </div>
        <div className="map-layout">
          <div className={`community-map range-${timeRange.replace(" ", "-")}`} role="img" aria-label={`Heat map of community reports in the last ${timeRange}`}>
            <OpenStreetReportMap timeRange={timeRange} reportVersion={reportVersion} onLocationSelect={loadMapWeather} />
            <div className="map-key"><b>Report concentration</b><div className="key-gradient" /><div className="key-labels"><span>Fewer reports</span><span>More reports</span></div><small>Heat areas refine to 150 m privacy cells as you zoom</small></div>
            <div className="facility-key"><i /> Commercial site reference point</div>
            <div className="map-note">Showing privacy-grouped community reports · {timeRange}</div>
          </div>
          <aside className={`weather-panel ${selectedWeather.status === "ready" ? "weather-selected" : "weather-empty"}`} aria-label="Weather for selected map location">
            {selectedWeather.status === "ready" ? <>
              <div className="weather-title"><div><span className="live-dot" /> Selected location</div><small>{selectedWeather.lat?.toFixed(4)}, {selectedWeather.lng?.toFixed(4)}</small></div>
              <div className="temperature"><span>{Math.round(selectedWeather.temperatureC!)}°</span><div><b>Current weather</b><small>Updated {selectedWeather.observedAt?.replace("T", " ")}</small></div></div>
              <div className="wind-card"><div className="compass"><span className="north">N</span><i style={{ transform: `rotate(${selectedWeather.windDirectionDegrees! + 90}deg)` }}>➤</i></div><div><small>Wind direction</small><strong>{compassDirection(selectedWeather.windDirectionDegrees!)}</strong><span>{Math.round(selectedWeather.windSpeedMph!)} mph</span></div></div>
              <div className="weather-grid"><div><span className="weather-symbol">◒</span><small>Humidity</small><strong>{Math.round(selectedWeather.humidityPercent!)}%</strong></div><div><span className="weather-symbol">◉</span><small>Air pressure</small><strong>{Math.round(selectedWeather.pressureHpa!).toLocaleString()} hPa</strong></div></div>
              <div className="weather-context"><b>Weather at the selected point</b><p>Click another place on the map to update these conditions. Hovering a report cell still shows the historical weather saved with that report.</p></div>
            </> : <><span className="weather-empty-icon">{selectedWeather.status === "loading" ? "↻" : selectedWeather.status === "error" ? "!" : "⌖"}</span><span className="kicker">Map weather</span><h3>{selectedWeather.status === "loading" ? "Loading weather…" : selectedWeather.status === "error" ? "Weather unavailable" : "Click anywhere on the map"}</h3><p>{selectedWeather.status === "error" ? "We could not load conditions for that point. Please click it again or choose another location." : "Select any point to see its current temperature, humidity, pressure, wind speed and wind direction."}</p></>}
          </aside>
        </div>
      </section>

      <section className="activity section" id="activity">
        <div className="section-heading"><div><span className="kicker">What people are noticing</span><h2>Recent local activity</h2></div><a href="#report">Add your observation →</a></div>
        <div className="activity-empty"><span>◌</span><h3>Community reporting is live</h3><p>Each report is stored with weather from when the odour was first noticed. A map cell appears after three reports have been received in the same 150 m privacy area.</p><a href="#report">Submit a report →</a></div>
        <p className="disclaimer">These are community observations, not verified measurements or evidence of a specific source.</p>
      </section>

      <section className="how section" id="about">
        <div className="section-heading centered"><div><span className="kicker">Simple by design</span><h2>Notice it. Report it. Understand it.</h2></div></div>
        <div className="steps">
          <article><span className="step-no">01</span><div className="step-icon">◌</div><h3>Notice something</h3><p>An unusual odour, smoke, dust or other local air issue.</p></article>
          <article><span className="step-no">02</span><div className="step-icon">✎</div><h3>Share a quick report</h3><p>Tell us roughly where, when, and what you experienced.</p></article>
          <article><span className="step-no">03</span><div className="step-icon">⌁</div><h3>See the bigger picture</h3><p>Combined reports reveal patterns without exposing individuals.</p></article>
        </div>
      </section>

      <section className="report-section section" id="report">
        <div className="report-intro"><span className="kicker">Report it while it is happening</span><h2>Report an unpleasant smell</h2><p>Tell us where you noticed it, when it started, what it smelt like and how much it affected you. Prompt reports provide the best opportunity to compare patterns with weather and other factors.</p><div className="privacy-note" id="privacy"><span>⌾</span><div><b>Your postcode is not retained</b><p>We use the full postcode to find the correct 150 m grid cell, then discard it. A cell is displayed only after three reports are received in that privacy area.</p></div></div><div className="ea-note"><b>Also report serious or ongoing incidents</b><p>CivicAir does not replace official reporting. In England, report pollution to the Environment Agency online or call its 24-hour incident hotline on 0800 80 70 60.</p><a href="https://www.gov.uk/report-smell" target="_blank" rel="noreferrer">Report to the Environment Agency ↗</a></div></div>
        <form className="report-form" onSubmit={handleSubmit}>
          {submitted ? <div className="success"><span>✓</span><h3>Your report has been recorded</h3><p>Its weather snapshot was stored with it. To reduce duplicates, this device can submit one report per day.</p></div> : rateLimited ? <div className="success limited"><span>⌛</span><h3>Today’s report is already recorded</h3><p>To reduce duplicate and spam reports, this device can submit one report per day. Please return after midnight. For an urgent pollution incident, use the official reporting link.</p><a href="https://www.gov.uk/report-smell" target="_blank" rel="noreferrer">Report to the Environment Agency ↗</a></div> : <>
            <label>What did the odour smell like?<select required name="odourType" defaultValue=""><option value="" disabled>Choose the closest description</option><option>Compost or rotting vegetation</option><option>Rubbish or landfill</option><option>Sewage</option><option>Chemical or solvent</option><option>Smoke or burning</option><option>Farm or manure</option><option>Other</option></select></label>
            <label>Where do you think the odour may be coming from? <span className="optional">Optional</span><input name="suspectedSource" type="text" maxLength={160} placeholder="Site or company name, or the site postcode" /><span className="field-help">This is recorded as your observation, not a confirmed source. Please do not enter a private home address.</span></label>
            <div className="form-row"><label>Odour intensity<select required name="intensity" defaultValue=""><option value="" disabled>Choose intensity</option><option value="0">0 — No odour</option><option value="1">1 — Very faint</option><option value="2">2 — Faint</option><option value="3">3 — Distinct</option><option value="4">4 — Strong</option><option value="5">5 — Very strong</option><option value="6">6 — Extremely strong</option></select></label><label>Full UK postcode<div className="postcode-control"><input required name="postcode" value={postcode} onChange={event => { setPostcode(event.target.value.toUpperCase()); setPostcodeCoords(null); setPostcodeStatus({ type: "idle", message: "" }); }} onBlur={() => postcode && validatePostcode()} autoComplete="postal-code" inputMode="text" maxLength={8} pattern="[A-Za-z]{1,2}[0-9][0-9A-Za-z]?\s?[0-9][A-Za-z]{2}" title="Enter a full UK postcode, for example PE27 4TA" placeholder="e.g. PE27 4TA" /><button type="button" onClick={validatePostcode} disabled={postcodeStatus.type === "checking"}>Check</button></div>{postcodeStatus.message && <span className={`postcode-status ${postcodeStatus.type}`} role="status">{postcodeStatus.type === "valid" ? "✓ " : postcodeStatus.type === "invalid" ? "! " : ""}{postcodeStatus.message}</span>}</label></div>
            <div className="form-row"><label>When did you first notice it?<input required name="noticedAt" type="datetime-local" max={reportDateLimits.max} min={reportDateLimits.min} /></label><label>Is it still occurring?<select required name="stillOccurring" defaultValue=""><option value="" disabled>Choose one</option><option>Yes, it is still occurring</option><option>No, it has stopped</option><option>It comes and goes</option></select></label></div>
            <div className="form-row"><label>How long did it last?<select required name="duration" defaultValue=""><option value="" disabled>Choose duration</option><option>Less than 5 minutes</option><option>5 to 30 minutes</option><option>30 minutes to 2 hours</option><option>More than 2 hours</option><option>Still ongoing</option></select></label><div className="automatic-weather"><b>Weather matched automatically</b><span>Temperature, humidity, pressure, wind speed and direction are matched to the date and time you first noticed the odour—even for past reports.</span></div></div>
            <label>How did it affect you? <span className="optional">Optional</span><textarea name="impact" maxLength={500} rows={3} placeholder="For example: closed windows, stopped using the garden, or left the area…" /></label>
            <button className="submit-button" type="submit">Submit report <span>→</span></button>
            {submissionError && <span className="submission-error" role="alert">{submissionError}</span>}
            <small>Postcodes.io validates the postcode; CivicAir converts it to a 150 m privacy cell and does not retain the postcode. One report per device is accepted each day.</small>
          </>}
        </form>
      </section>

      <footer><a className="brand footer-brand" href="#map"><Mark /><span>CivicAir</span></a><p>Created and maintained by Josh Oliver under Yotechi.</p><div><a href="mailto:support@yotechi.com">Contact</a><a href="#privacy">Privacy</a><a href="https://github.com/Yotechi/civicair" target="_blank" rel="noreferrer">GitHub</a><a href="#map">Back to map ↑</a></div></footer>
    </main>
  );
}
