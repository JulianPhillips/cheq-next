# CHEQ Automated Threat Mitigation Pipeline

Prototype pipeline + dashboard for the CHEQ Customer Success Engineering assignment.
It ingests traffic logs, applies detection rules, simulates remediation, and
visualizes proof-of-value metrics.

## Quick Start (Step by Step)

1. Install dependencies
```bash
npm install
```

2. Start the dev server
```bash
npm run dev
```

3. Open the app
```
http://localhost:3000
```

4. The page automatically calls `/api/pipeline` once on load. That route:
   - Parses the CSV
   - Applies detection rules (velocity, impossible behavior, bot UA, geofence)
   - Scores sessions and assigns verdicts
   - Writes remediation output to `blocked_ips.json`
   - Writes processed output to `processed_sessions.json`

## Read These Files

- `setup.md` for a longer-form run guide
- `customer_email.md` for the one-paragraph customer summary

## Output Files

The following files are generated on each page load and can be deleted safely:

- `blocked_ips.json` (simulated firewall updates)
- `processed_sessions.json` (full processed dataset)

If deleted, they will be regenerated the next time the client loads the app.

## Data Source Note

The assignment endpoint (`https://cheq.free.nf/sample-traffic-data.csv`) returns
an HTML challenge page when fetched from server-side code. To keep the pipeline
reliable, the API route reads the downloaded `sample-traffic-data.csv` from the
project root as a fallback. This is documented inline in `app/api/pipeline/route.ts`.
