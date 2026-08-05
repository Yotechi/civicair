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
      const proj4 = (await import("proj4")).default;
      if (!mapElement.current || cancelled) return;
      map = L.map(mapElement.current, { zoomControl: true, scrollWheelZoom: false }).setView([54.45, -3.15], 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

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
        const minE = Math.floor(Math.min(...corners.map(point => point[0])) / 50) * 50;
        const maxE = Math.ceil(Math.max(...corners.map(point => point[0])) / 50) * 50;
        const minN = Math.floor(Math.min(...corners.map(point => point[1])) / 50) * 50;
        const maxN = Math.ceil(Math.max(...corners.map(point => point[1])) / 50) * 50;
        for (let northing = minN; northing <= maxN; northing += 50) {
          L.polyline([toLatLng(minE, northing), toLatLng(maxE, northing)], { color: "#315c52", weight: .55, opacity: .3, interactive: false }).addTo(gridLayer);
        }
        for (let easting = minE; easting <= maxE; easting += 50) {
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
              ? "Local heat areas · zoom in for exact 50 m cells"
              : "British National Grid · true 50 m squares";
        };
        update();
        map!.on("zoomend", update);
        return element;
      };
      accuracyNotice.addTo(map);

      const baseCells: Array<[number, number, number, string]> = [
        [52.3302, -0.0318, 8, "Today, 08:42"], [52.3306, -0.0311, 11, "Today, 09:06"], [52.3310, -0.0320, 15, "Today, 09:18"], [52.3311, -0.0312, 9, "Today, 08:57"], [52.3315, -0.0320, 6, "Today, 08:31"], [52.3315, -0.0312, 4, "Yesterday, 21:14"],
        [52.3324, -0.0297, 5, "Today, 07:55"], [52.3324, -0.0290, 3, "Yesterday, 19:42"], [52.3328, -0.0297, 7, "Today, 08:12"], [52.3328, -0.0290, 4, "Yesterday, 22:03"], [52.3341, -0.0270, 3, "Yesterday, 18:36"], [52.3363, -0.0248, 2, "Monday, 16:30"],
      ];
      const factor = timeRange === "30 days" ? 2.1 : timeRange === "7 days" ? 1.45 : 1;
      const colourFor = (count: number) => count >= 12 ? "#c9362f" : count >= 8 ? "#e56f32" : count >= 5 ? "#ed9b37" : "#d2bf3b";
      const reportCellLayer = L.layerGroup();
      const heatLayer = L.layerGroup().addTo(map);
      baseCells.forEach(([lat, lng, rawCount, latestReport]) => {
        const count = Math.round(rawCount * factor);
        if (count < 3) return;
        const [rawEasting, rawNorthing] = toGrid(lat, lng);
        const easting = Math.floor(rawEasting / 50) * 50;
        const northing = Math.floor(rawNorthing / 50) * 50;
        const colour = colourFor(count);
        L.polygon([toLatLng(easting, northing), toLatLng(easting + 50, northing), toLatLng(easting + 50, northing + 50), toLatLng(easting, northing + 50)], { color: "#fff", weight: 1, fillColor: colour, fillOpacity: .78 })
          .bindTooltip(`<strong>${count} reports</strong><br><span>Latest: ${latestReport}</span>`, { sticky: true, className: "grid-tooltip" })
          .bindPopup(`<strong>${count} odour reports</strong><br><span>Latest report: ${latestReport}</span><br><span>50 m privacy grid · ${timeRange}</span><br><small>Community observations do not establish a source.</small>`)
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

        if (zoom < 9) {
          const visible = baseCells.filter(([, , rawCount]) => Math.round(rawCount * factor) >= 3);
          const total = visible.reduce((sum, [, , rawCount]) => sum + Math.round(rawCount * factor), 0);
          const centreLat = visible.reduce((sum, [lat, , rawCount]) => sum + lat * Math.round(rawCount * factor), 0) / total;
          const centreLng = visible.reduce((sum, [, lng, rawCount]) => sum + lng * Math.round(rawCount * factor), 0) / total;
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
        baseCells.forEach(([lat, lng, rawCount, latestReport]) => {
          const count = Math.round(rawCount * factor);
          if (count < 3) return;
          L.circle([lat, lng], { radius: radius * 1.9, stroke: false, fillColor: "#f2cf43", fillOpacity: .13, interactive: false }).addTo(heatLayer);
          L.circle([lat, lng], { radius, stroke: false, fillColor: colourFor(count), fillOpacity: .34 })
            .bindTooltip(`<strong>${count} reports nearby</strong><br><span>Latest: ${latestReport} · zoom in for 50 m cells</span>`, { sticky: true, className: "grid-tooltip" })
            .addTo(heatLayer);
        });
      };
      drawReportDetail();
      map.on("zoomend", drawReportDetail);

      const knownReportedSites = [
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
      ];
      knownReportedSites.forEach(site => {
        L.circleMarker(site.coords, { radius: 6, color: "#fff", weight: 2, fillColor: "#111", fillOpacity: 1 })
          .bindTooltip(site.company, { direction: "top", className: "company-tooltip" })
          .bindPopup(`<strong>${site.company}</strong><br><span>${site.facility} · ${site.nation}</span><br><small>Named in public regulator or government material concerning odour reports. This marker does not establish current non-compliance.</small>`)
          .addTo(map!);
      });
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
  const [rateLimited, setRateLimited] = useState(false);
  const [postcode, setPostcode] = useState("");
  const [postcodeStatus, setPostcodeStatus] = useState<{ type: "idle" | "checking" | "valid" | "invalid"; message: string }>({ type: "idle", message: "" });

  useEffect(() => {
    setRateLimited(document.cookie.split("; ").some(cookie => cookie.startsWith("civicair_report_day=")));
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
      setPostcodeStatus({ type: "valid", message: `Location found: ${area}. Your 50 m privacy cell is ready.` });
      return true;
    } catch {
      setPostcodeStatus({ type: "invalid", message: "We could not find that postcode. Check it and try again." });
      return false;
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rateLimited) return;
    if (postcodeStatus.type !== "valid" && !(await validatePostcode())) return;
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const maxAge = Math.max(60, Math.floor((midnight.getTime() - now.getTime()) / 1000));
    document.cookie = `civicair_report_day=${now.toISOString().slice(0, 10)}; Max-Age=${maxAge}; Path=/; SameSite=Lax; Secure`;
    setRateLimited(true);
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
          <span className="eyebrow"><span className="pulse" /> Community reporting across the UK</span>
          <h1>Help map odour across the <em>United Kingdom.</em></h1>
          <p>Report an unpleasant smell from a waste facility, industrial site or farm. CivicAir records, collates and analyses community reports to help show the nature, scale and pattern of potential odour pollution.</p>
          <div className="hero-actions">
            <a className="primary-button" href="#report">Report an issue <span>→</span></a>
            <a className="text-link" href="#activity">See local activity <span>↓</span></a>
          </div>
          <div className="trust-row"><span>✓ Full postcode converted, not retained</span><span>✓ 50 m privacy grid</span><span>✓ One report per device each day</span></div>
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
          <div><span className="kicker">UK community odour map</span><h2>Known sites and reported patterns</h2><p>Black dots show verified known commercial sites named in public regulator material · this is not yet an exhaustive national register</p></div>
          <div className="range-picker" aria-label="Map time range">{["24 hours", "7 days", "30 days"].map(range => <button key={range} className={timeRange === range ? "active" : ""} onClick={() => setTimeRange(range)}>{range}</button>)}</div>
        </div>
        <div className="map-layout">
          <div className={`community-map range-${timeRange.replace(" ", "-")}`} role="img" aria-label={`Heat map of community reports in the last ${timeRange}`}>
            <OpenStreetReportMap timeRange={timeRange} />
            <div className="map-key"><b>Report concentration</b><div className="key-gradient" /><div className="key-labels"><span>Fewer reports</span><span>More reports</span></div><small>Heat areas refine to 50 m cells as you zoom</small></div>
            <div className="facility-key"><i /> Known reported commercial site</div>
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
        <div className="report-intro"><span className="kicker">Report it while it is happening</span><h2>Report an unpleasant smell</h2><p>Tell us where you noticed it, when it started, what it smelt like and how much it affected you. Prompt reports provide the best opportunity to compare patterns with weather and other factors.</p><div className="privacy-note" id="privacy"><span>⌾</span><div><b>Your postcode is not retained</b><p>We use the full postcode to find the correct 50 m grid cell, then discard it. Public cells only appear after 3 independent reports.</p></div></div><div className="ea-note"><b>Also report serious or ongoing incidents</b><p>CivicAir does not replace official reporting. In England, report pollution to the Environment Agency online or call its 24-hour incident hotline on 0800 80 70 60.</p><a href="https://www.gov.uk/report-smell" target="_blank" rel="noreferrer">Report to the Environment Agency ↗</a></div></div>
        <form className="report-form" onSubmit={handleSubmit}>
          {submitted ? <div className="success"><span>✓</span><h3>Your report has been recorded</h3><p>Thank you. Reports help show the nature and scale of potential odour pollution. This device can submit another report after midnight.</p></div> : rateLimited ? <div className="success limited"><span>⌛</span><h3>Today’s report is already recorded</h3><p>To reduce duplicate and spam reports, this device can submit one report per day. Please return after midnight. For an urgent pollution incident, use the official reporting link.</p><a href="https://www.gov.uk/report-smell" target="_blank" rel="noreferrer">Report to the Environment Agency ↗</a></div> : <>
            <label>What did the odour smell like?<select required defaultValue=""><option value="" disabled>Choose the closest description</option><option>Compost or rotting vegetation</option><option>Rubbish or landfill</option><option>Sewage</option><option>Chemical or solvent</option><option>Smoke or burning</option><option>Farm or manure</option><option>Other</option></select></label>
            <div className="form-row"><label>Odour intensity<select required defaultValue=""><option value="" disabled>Choose intensity</option><option>0 — No odour</option><option>1 — Very faint</option><option>2 — Faint</option><option>3 — Distinct</option><option>4 — Strong</option><option>5 — Very strong</option><option>6 — Extremely strong</option></select></label><label>Full UK postcode<div className="postcode-control"><input required name="postcode" value={postcode} onChange={event => { setPostcode(event.target.value.toUpperCase()); setPostcodeStatus({ type: "idle", message: "" }); }} onBlur={() => postcode && validatePostcode()} autoComplete="postal-code" inputMode="text" maxLength={8} pattern="[A-Za-z]{1,2}[0-9][0-9A-Za-z]?\s?[0-9][A-Za-z]{2}" title="Enter a full UK postcode, for example PE27 4TA" placeholder="e.g. PE27 4TA" /><button type="button" onClick={validatePostcode} disabled={postcodeStatus.type === "checking"}>Check</button></div>{postcodeStatus.message && <span className={`postcode-status ${postcodeStatus.type}`} role="status">{postcodeStatus.type === "valid" ? "✓ " : postcodeStatus.type === "invalid" ? "! " : ""}{postcodeStatus.message}</span>}</label></div>
            <div className="form-row"><label>When did you first notice it?<input required type="datetime-local" /></label><label>Is it still occurring?<select required defaultValue=""><option value="" disabled>Choose one</option><option>Yes, it is still occurring</option><option>No, it has stopped</option><option>It comes and goes</option></select></label></div>
            <div className="form-row"><label>How long did it last?<select required defaultValue=""><option value="" disabled>Choose duration</option><option>Less than 5 minutes</option><option>5 to 30 minutes</option><option>30 minutes to 2 hours</option><option>More than 2 hours</option><option>Still ongoing</option></select></label><label>Weather conditions <span className="optional">Optional</span><input placeholder="e.g. dry, light wind" /></label></div>
            <label>How did it affect you? <span className="optional">Optional</span><textarea rows={3} placeholder="For example: closed windows, stopped using the garden, or left the area…" /></label>
            <button className="submit-button" type="submit">Continue to verify report <span>→</span></button>
            <small>A strictly necessary cookie records that this device has reported today. Postcodes.io validates the postcode; CivicAir converts it to a 50 m grid cell and does not retain the postcode in this prototype. Clearing cookies can bypass this limit, so launch protection will also require secure server-side controls.</small>
          </>}
        </form>
      </section>

      <footer><a className="brand footer-brand" href="#top"><Mark /><span>CivicAir</span></a><p>Open-source community environmental reporting.</p><div><a href="#privacy">Privacy</a><a href="#about">About</a><a href="https://github.com" target="_blank" rel="noreferrer">GitHub</a><a href="#top">Back to top ↑</a></div></footer>
    </main>
  );
}
