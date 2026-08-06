# Contributing to CivicAir

Thank you for helping improve CivicAir. Contributions that make reporting more
accessible, privacy-conscious, reliable or useful to UK communities are
particularly welcome.

## Before starting

1. Check existing issues and pull requests to avoid duplicating work.
2. Open an issue before a large change so the approach can be discussed.
3. Never add real resident reports, full postcodes, personal information,
   credentials or private API keys to the repository.

## Making a change

1. Fork the repository and create a focused branch.
2. Install dependencies with `npm install`.
3. Make the smallest complete change that solves the issue.
4. Run `npm run lint` and `npm test`.
5. Explain the behaviour and privacy impact in the pull request.

Database changes must update `db/schema.ts` and include the generated migration
in `drizzle/`. Changes to reporting, mapping, moderation or privacy behaviour
should include an appropriate test.

## Project language

CivicAir presents community observations neutrally. Contributions must not
accuse an organisation or person of causing pollution without authoritative
evidence. Reference points and suspected sources must remain clearly distinct
from verified findings.
