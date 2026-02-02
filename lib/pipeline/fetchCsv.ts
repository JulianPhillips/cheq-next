export type TrafficRow = {
  timestamp: string;
  timestampMs: number;
  session_id: string;
  ip_address: string;
  user_agent: string;
  page_url: string;
  time_on_page: number;
  clicks: number;
  form_submitted: boolean;
  referrer: string;
  country: string;
  device_type: string;
};

// Small CSV parser (handles commas + quoted fields) to keep pipeline self-contained.
const parseCsv = (input: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const nextChar = input[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    field += char;
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) {
    rows.push(row);
  }

  return rows;
};

// Normalize booleans/numbers/timestamps for consistent detection logic.
const parseBoolean = (value: string) => {
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
};

const parseNumber = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseTimestamp = (value: string) => {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return 0;
  }
  return parsed;
};

// Fetch + parse CSV into typed rows; used by the API layer.
export const fetchCsv = async (url: string): Promise<TrafficRow[]> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch CSV: ${response.status} ${response.statusText}`);
  }

  const csvText = await response.text();
  const rows = parseCsv(csvText);
  const [headerRow, ...dataRows] = rows;

  if (!headerRow || headerRow.length === 0) {
    throw new Error("CSV header is missing.");
  }

  const headerIndex = new Map<string, number>();
  headerRow.forEach((header, index) => {
    headerIndex.set(header.trim(), index);
  });

  const getValue = (row: string[], key: string) => row[headerIndex.get(key) ?? -1] ?? "";

  return dataRows.map((row) => {
    const timestamp = getValue(row, "timestamp");
    return {
      timestamp,
      timestampMs: parseTimestamp(timestamp),
      session_id: getValue(row, "session_id"),
      ip_address: getValue(row, "ip_address"),
      user_agent: getValue(row, "user_agent"),
      page_url: getValue(row, "page_url"),
      time_on_page: parseNumber(getValue(row, "time_on_page")),
      clicks: parseNumber(getValue(row, "clicks")),
      form_submitted: parseBoolean(getValue(row, "form_submitted")),
      referrer: getValue(row, "referrer"),
      country: getValue(row, "country"),
      device_type: getValue(row, "device_type"),
    };
  });
};
