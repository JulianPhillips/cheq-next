## Setup

### Prereqs
- Node.js 18+ (recommended) and npm

### Install
```bash
npm install
```

### Run
```bash
npm run dev
```

Visit `http://localhost:3000`. The page calls `/api/pipeline` once on load to parse
the CSV, compute detection logic, and render the dashboard.

### Notes on data source
The assignment endpoint (`https://cheq.free.nf/sample-traffic-data.csv`) returns an
HTML challenge page when fetched from server-side code. To keep the pipeline reliable,
the API route reads the downloaded `sample-traffic-data.csv` from the project root and
logs the fallback in `app/api/pipeline/route.ts`.
