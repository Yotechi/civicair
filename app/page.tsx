"use client";

import { useEffect, useRef, useState } from "react";

const reports = [
  { time: "Today, 08:42", area: "Needingworth · PE27 4", type: "Compost-like odour", level: "Strong", tone: "amber" },
  { time: "Yesterday, 19:15", area: "Holywell · PE27 4", type: "Earthy odour", level: "Moderate", tone: "blue" },
  { time: "Mon, 16:30", area: "Needingworth · PE27 4", type: "Compost-like odour", level: "Faint", tone: "green" },
];

function Mark() {
  return <span className="mark" aria-hidden="true"><i /><i /><i /></span>;
}

function OpenStreetReportMap({ timeRange }: { timeRange: string }) {
  const mapElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;

    async function startMap() {
      const L = await import("leaflet");
      if (!mapElement.current || cancelled) return;
      map = L.map(mapElement.current, { zoomControl: true, scrollWheelZoom: false }).setView([52.347, -0.034], 13);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      const latStep = 50 / 111320;
      const lngStep = 50 / (111320 * Math.cos(52.34 * Math.PI / 180));
      const gridOrigin: [number, number] = [52.3234, -0.0498];
      const gridLayer = L.layerGroup().addTo(map);
      const drawVisibleGrid = () => {
        gridLayer.clearLayers();
        const bounds = map!.getBounds().pad(.08);
        const southRow = Math.floor((bounds.getSouth() - gridOrigin[0]) / latStep);
        const northRow = Math.ceil((bounds.getNorth() - gridOrigin[0]) / latStep);
        const westCol = Math.floor((bounds.getWest() - gridOrigin[1]) / lngStep);
        const eastCol = Math.ceil((bounds.getEast() - gridOrigin[1]) / lngStep);
        const lineCount = (northRow - southRow) + (eastCol - westCol);
        const interval = Math.max(1, Math.ceil(lineCount / 260));
        for (let row = southRow; row <= northRow; row += interval) {
          const lat = gridOrigin[0] + row * latStep;
          L.polyline([[lat, bounds.getWest()], [lat, bounds.getEast()]], { color: "#315c52", weight: .45, opacity: .26, interactive: false }).addTo(gridLayer);
        }
        for (let col = westCol; col <= eastCol; col += interval) {
          const lng = gridOrigin[1] + col * lngStep;
          L.polyline([[bounds.getSouth(), lng], [bounds.getNorth(), lng]], { color: "#315c52", weight: .45, opacity: .26, interactive: false }).addTo(gridLayer);
        }
      };
      drawVisibleGrid();
      map.on("moveend zoomend resize", drawVisibleGrid);

      const baseCells = [
        [16, 18, 8], [16, 19, 11], [17, 18, 15], [17, 19, 9], [18, 18, 6], [18, 19, 4],
        [20, 21, 5], [20, 22, 3], [21, 21, 7], [21, 22, 4], [24, 25, 3], [29, 28, 2],
      ];
      const factor = timeRange === "30 days" ? 2.1 : timeRange === "7 days" ? 1.45 : 1;
      const colourFor = (count: number) => count >= 12 ? "#c9362f" : count >= 8 ? "#e56f32" : count >= 5 ? "#ed9b37" : "#d2bf3b";
      baseCells.forEach(([row, col, rawCount]) => {
        const count = Math.round(rawCount * factor);
        if (count < 3) return;
        const south = gridOrigin[0] + row * latStep;
        const west = gridOrigin[1] + col * lngStep;
        const colour = colourFor(count);
        L.rectangle([[south, west], [south + latStep, west + lngStep]], { color: "#fff", weight: 1, fillColor: colour, fillOpacity: .78 })
          .bindTooltip(`${count} reports`, { sticky: true, className: "grid-tooltip" })
          .bindPopup(`<strong>${count} odour reports</strong><br><span>50 m privacy grid · ${timeRange}</span><br><small>Community observations do not establish a source.</small>`)
          .addTo(map!);
      });

      const envar: [number, number] = [52.3634, -0.0405];
      L.circleMarker(envar, { radius: 8, color: "#fff", weight: 2, fillColor: "#16312e", fillOpacity: 1 })
        .bindTooltip("Envar composting facility", { permanent: true, direction: "right", className: "facility-label" })
        .bindPopup("<strong>Envar composting facility</strong><br><span>Official location: The Heath, Woodhurst, PE28 3BS</span><br><small>Map position is approximate.</small>")
        .addTo(map);
    }

    startMap();
    return () => { cancelled = true; map?.remove(); };
  }, [timeRange]);

  return <div className="openstreet-map" ref={mapElement} aria-label={`Interactive OpenStreetMap showing reports from the last ${timeRange}`} />;
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [timeRange, setTimeRange] = useState("24 hours");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="CivicAir home"><Mark /><span>CivicAir</span></a>
        <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Open navigation">{menuOpen ? "Close" : "Menu"}</button>
        <nav className={menuOpen ? "open" : ""} aria-label="Main navigation">
          <a href="#map" onClick={() => setMenuOpen(false)}>Live map</a>
          <a href="#activity" onClick={() => setMenuOpen(false)}>Local activity</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#privacy" onClick={() => setMenuOpen(false)}>Privacy</a>
          <a className="nav-report" href="#report" onClick={() => setMenuOpen(false)}>Report an issue</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <span className="eyebrow"><span className="pulse" /> Live in Needingworth</span>
          <h1>Track odour across our <em>local area.</em></h1>
          <p>Share when and where you notice compost-like odour. CivicAir brings community reports together around Needingworth and the Envar facility area to reveal patterns and support constructive action.</p>
          <div className="hero-actions">
            <a className="primary-button" href="#report">Report an issue <span>→</span></a>
            <a className="text-link" href="#activity">See local activity <span>↓</span></a>
          </div>
          <div className="trust-row"><span>✓ No exact addresses published</span><span>✓ 50 m privacy grid</span><span>✓ Independent and neutral</span></div>
        </div>
        <div className="air-visual" aria-label="Current local air report overview">
          <div className="mini-map-grid" />
          <div className="mini-place place-a">Holywell</div><div className="mini-place place-b">Needingworth</div>
          <div className="mini-hotspot hot-a" /><div className="mini-hotspot hot-b" /><div className="mini-hotspot hot-c" />
          <div className="map-label label-one"><b>3 reports</b><span>this morning</span></div>
          <div className="map-label label-two"><b>12 reports</b><span>this week</span></div>
          <div className="visual-caption"><span className="mini-mark"><Mark /></span><div><b>Live community map</b><small>Colours warm as report numbers increase</small></div></div>
        </div>
      </section>

      <section className="map-section" id="map">
        <div className="map-header">
          <div><span className="kicker">Community odour map</span><h2>Reports around the Envar area</h2><p>50 m grid cells · cells appear publicly after 3 independent reports · individual locations are never shown</p></div>
          <div className="range-picker" aria-label="Map time range">{["24 hours", "7 days", "30 days"].map(range => <button key={range} className={timeRange === range ? "active" : ""} onClick={() => setTimeRange(range)}>{range}</button>)}</div>
        </div>
        <div className="map-layout">
          <div className={`community-map range-${timeRange.replace(" ", "-")}`} role="img" aria-label={`Heat map of community reports in the last ${timeRange}`}>
            <OpenStreetReportMap timeRange={timeRange} />
            <div className="map-key"><b>Reports per 50 m cell</b><div className="key-gradient" /><div className="key-labels"><span>3 reports</span><span>Most reports</span></div></div>
            <div className="map-note">Showing verified and moderated reports · {timeRange}</div>
            <a className="google-link" href="https://www.openstreetmap.org/#map=13/52.3306/-0.0315" target="_blank" rel="noreferrer">View larger map ↗</a>
          </div>
          <aside className="weather-panel" aria-label="Current local weather">
            <div className="weather-title"><div><span className="live-dot" /> Current conditions</div><small>Needingworth · 09:10</small></div>
            <div className="temperature"><span>16°</span><div><b>Cloudy</b><small>Feels like 15°</small></div></div>
            <div className="wind-card"><div className="compass"><span className="north">N</span><i>➤</i></div><div><small>Wind direction</small><strong>WSW</strong><span>11 mph · gusts 18 mph</span></div></div>
            <div className="weather-grid">
              <div><span className="weather-symbol">◒</span><small>Humidity</small><strong>78%</strong></div>
              <div><span className="weather-symbol">◉</span><small>Air pressure</small><strong>1,014 hPa</strong></div>
              <div><span className="weather-symbol">◌</span><small>Visibility</small><strong>10 km</strong></div>
              <div><span className="weather-symbol">☂</span><small>Rain chance</small><strong>35%</strong></div>
            </div>
            <div className="weather-context"><b>Why weather matters</b><p>Wind can help show how reported odours move across the area. It does not prove where an issue came from.</p></div>
            <small className="prototype-data">Weather shown is sample data for this prototype.</small>
          </aside>
        </div>
      </section>

      <section className="stats" aria-label="Community statistics">
        <div><strong>47</strong><span>reports this month</span></div>
        <div><strong>26</strong><span>verified contributors</span></div>
        <div><strong>4</strong><span>local areas covered</span></div>
        <p>Community-reported observations<br />Last updated today at 09:10</p>
      </section>

      <section className="activity section" id="activity">
        <div className="section-heading"><div><span className="kicker">What people are noticing</span><h2>Recent local activity</h2></div><a href="#report">Add your observation →</a></div>
        <div className="report-grid">
          {reports.map((report) => <article className="report-card" key={report.time}>
            <div className="card-top"><span className={`severity ${report.tone}`} /> <span>{report.time}</span><b>{report.level}</b></div>
            <h3>{report.type}</h3><p><span className="pin-dot">●</span> {report.area}</p>
          </article>)}
        </div>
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
        <div className="report-intro"><span className="kicker">Takes about one minute</span><h2>What did you notice?</h2><p>Your report helps build a clearer picture. We only show an approximate area publicly and never ask for your street address.</p><div className="privacy-note" id="privacy"><span>⌾</span><div><b>Privacy by design</b><p>Locations are reduced to a broad grid area before storage. Your contact details are never public.</p></div></div></div>
        <form className="report-form" onSubmit={handleSubmit}>
          {submitted ? <div className="success"><span>✓</span><h3>Thank you for reporting</h3><p>Your observation has been added to this prototype. In the live service, we’ll email you a private verification link.</p><button type="button" onClick={() => setSubmitted(false)}>Add another report</button></div> : <>
            <label>What best describes it?<select required defaultValue=""><option value="" disabled>Choose an issue</option><option>Compost-like odour</option><option>Sewage-like odour</option><option>Smoke or burning</option><option>Dust or particles</option><option>Other</option></select></label>
            <div className="form-row"><label>How strong was it?<select required defaultValue=""><option value="" disabled>Choose strength</option><option>Faint</option><option>Moderate</option><option>Strong</option><option>Overpowering</option></select></label><label>Approximate area<input required placeholder="e.g. PE27 4" /></label></div>
            <label>Anything else? <span className="optional">Optional</span><textarea rows={3} placeholder="Describe what you noticed, or how long it lasted…" /></label>
            <button className="submit-button" type="submit">Continue to verify report <span>→</span></button>
            <small>By continuing, you agree that this observation may be shown anonymously in aggregated community data.</small>
          </>}
        </form>
      </section>

      <footer><a className="brand footer-brand" href="#top"><Mark /><span>CivicAir</span></a><p>Open-source community environmental reporting.</p><div><a href="#privacy">Privacy</a><a href="#about">About</a><a href="https://github.com" target="_blank" rel="noreferrer">GitHub</a><a href="#top">Back to top ↑</a></div></footer>
    </main>
  );
}
