export async function GET() {
  try {
    // NOTE: The assignment endpoint returns a HTML challenge page instead of CSV
    // when fetched from server-side code. Use the downloaded file for now.
    // Keep the endpoint URL in docs/write-up as the intended source.
    const filePath = new URL("../../../sample-traffic-data.csv", import.meta.url);
    const text = await (await import("fs/promises")).readFile(filePath, "utf-8");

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

    // Parse and normalize the CSV into typed traffic rows.
    const rows = parseCsv(text);
    const [headerRow, ...dataRows] = rows;
    const headerIndex = new Map<string, number>();
    headerRow.forEach((header, index) => headerIndex.set(header.trim(), index));

    const getValue = (row: string[], key: string) => row[headerIndex.get(key) ?? -1] ?? "";
    const parseNumber = (value: string) => (Number.isFinite(Number(value)) ? Number(value) : 0);
    const parseBoolean = (value: string) => value.trim().toLowerCase() === "true";
    const parseTimestamp = (value: string) => {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    const trafficRows = dataRows.map((row) => ({
      timestamp: getValue(row, "timestamp"),
      timestampMs: parseTimestamp(getValue(row, "timestamp")),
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
    }));

    // Velocity detection: >10 events per IP within 60s window.
    const detectVelocitySessions = (threshold = 10, windowMs = 60_000) => {
      const flagged = new Set<string>();
      const byIp = new Map<string, { timestampMs: number; session_id: string }[]>();
      trafficRows.forEach((row) => {
        const list = byIp.get(row.ip_address) ?? [];
        list.push({ timestampMs: row.timestampMs, session_id: row.session_id });
        byIp.set(row.ip_address, list);
      });

      byIp.forEach((entries) => {
        const sorted = entries
          .filter((entry) => Number.isFinite(entry.timestampMs))
          .sort((a, b) => a.timestampMs - b.timestampMs);

        let left = 0;
        for (let right = 0; right < sorted.length; right += 1) {
          while (sorted[right].timestampMs - sorted[left].timestampMs > windowMs) {
            left += 1;
          }
          const windowSize = right - left + 1;
          if (windowSize > threshold) {
            for (let index = left; index <= right; index += 1) {
              flagged.add(sorted[index].session_id);
            }
          }
        }
      });

      return flagged;
    };

    // Bot UA detection: empty or contains common bot/scraper hints.
    const isBotUserAgent = (userAgent: string) => {
      const normalized = userAgent.trim().toLowerCase();
      if (!normalized) {
        return true;
      }
      return ["bot", "crawl", "spider", "scraper"].some((hint) =>
        normalized.includes(hint)
      );
    };

    // Geofence detection: strict blocklist for China/Russia.
    const isGeofence = (country: string) =>
      ["china", "russia"].includes(country.trim().toLowerCase());

    const velocitySessions = detectVelocitySessions();
    const bySession = new Map<string, { session: string; rows: typeof trafficRows }>();
    trafficRows.forEach((row) => {
      const existing = bySession.get(row.session_id);
      if (existing) {
        existing.rows.push(row);
      } else {
        bySession.set(row.session_id, { session: row.session_id, rows: [row] });
      }
    });

    // Aggregate to session-level and score with rule-based logic for accuracy.
    const processed = Array.from(bySession.values()).map(({ session, rows: sessionRows }) => {
      const representative = sessionRows[0];
      const impossible = sessionRows.some(
        (row) => row.time_on_page === 0 && row.form_submitted
      );
      const formSubmitted = sessionRows.some((row) => row.form_submitted);
      const botUa = isBotUserAgent(representative.user_agent);
      const geofence = isGeofence(representative.country);
      const velocity = velocitySessions.has(session);
      const totalClicks = sessionRows.reduce((sum, row) => sum + row.clicks, 0);
      const lastSeenRow = sessionRows.reduce((latest, row) =>
        row.timestampMs > latest.timestampMs ? row : latest
      );

      // Weighted scoring -> verdicts; keeps logic explicit and explainable.
      let risk_score = 0;
      const reasons: string[] = [];
      if (velocity) {
        risk_score += 40;
        reasons.push("Velocity spike");
      }
      if (impossible) {
        risk_score += 30;
        reasons.push("Impossible behavior");
      }
      if (botUa) {
        risk_score += 20;
        reasons.push("Bot user agent");
      }
      if (geofence) {
        risk_score += 50;
        reasons.push("Blocklisted country");
      }
      if (risk_score > 100) risk_score = 100;

      let verdict: "Valid" | "Suspicious" | "Bot" = "Valid";
      if (risk_score > 80) verdict = "Bot";
      else if (risk_score >= 40) verdict = "Suspicious";

      const isBlocked = verdict === "Bot";
      // ROI: CPC is $5.00, saved spend only for blocked sessions.
      const savedSpend = isBlocked ? totalClicks * 5 : 0;

      return {
        session_id: session,
        ip_address: representative.ip_address,
        user_agent: representative.user_agent,
        country: representative.country,
        device_type: representative.device_type,
        total_clicks: totalClicks,
        form_submitted: formSubmitted,
        last_seen: lastSeenRow.timestamp,
        risk_score,
        verdict,
        reasons,
        is_blocked: isBlocked,
        saved_spend: savedSpend,
      };
    });

    // Remediation action: persist blocked IPs for firewall simulation.
    const blockedIps = Array.from(
      new Set(processed.filter((session) => session.is_blocked).map((s) => s.ip_address))
    );
    const blockedPath = new URL("../../../blocked_ips.json", import.meta.url);
    const processedPath = new URL("../../../processed_sessions.json", import.meta.url);
    await (await import("fs/promises")).writeFile(
      blockedPath,
      JSON.stringify(blockedIps, null, 2),
      "utf-8"
    );
    await (await import("fs/promises")).writeFile(
      processedPath,
      JSON.stringify(processed, null, 2),
      "utf-8"
    );

    console.log("Processed sessions:", processed.length);
    console.log("Sample processed:", processed[3]);
    console.log("Blocked IPs written:", blockedIps.length);

    return Response.json({
      ok: true,
      totalSessions: processed.length,
      processed,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Pipeline fetch failed:", message);

    return Response.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
