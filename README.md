# CivicAir

CivicAir is an open-source UK community odour-reporting website. It lets people
submit privacy-conscious observations, explore report concentrations on an
OpenStreetMap map, and compare reports with weather conditions.

The project is created and maintained by [Josh Oliver](https://github.com/Yotechi)
under Yotechi. CivicAir is independent and is not a regulator, monitoring
authority, company-complaint service, or registered charity.

## What CivicAir does

- accepts structured community odour reports;
- converts a full UK postcode into a 150 m privacy grid and does not retain the
  postcode;
- displays a cell after three reports are received in the same privacy area;
- stores a weather snapshot for the time the odour was first noticed;
- shows documented commercial-site reference points without claiming that a
  site caused a report; and
- links people to official Environment Agency reporting for serious or ongoing
  incidents in England.

Community observations do not establish a pollution source or replace official
reporting.

## Technology

- Next.js, React and TypeScript
- vinext and Cloudflare Workers
- Cloudflare D1 with Drizzle ORM
- Leaflet and OpenStreetMap
- Postcodes.io for postcode lookup
- Open-Meteo for current and historical weather

## Local development

You need Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Useful checks:

```bash
npm run lint
npm test
```

The logical D1 binding is declared in `.openai/hosting.json`. Database changes
belong in `db/schema.ts` and must include a generated migration in `drizzle/`.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before
opening a pull request. For security or privacy issues, follow
[SECURITY.md](SECURITY.md) instead of creating a public issue.

## Contact

Email [support@yotechi.com](mailto:support@yotechi.com).

## Licence

Released under the [MIT Licence](LICENSE).
