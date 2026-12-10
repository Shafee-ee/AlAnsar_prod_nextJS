import { timingSafeEqual } from "node:crypto";

const headers = { "Cache-Control": "no-store" };

export function notificationSchedulerRoute({ secret, label, run, enabled = () => true }) {
  return async function POST(request) {
    const token = process.env[secret];
    if (!token || !enabled()) return Response.json({ error: `The ${label} scheduler is disabled.` }, { status: 503, headers });

    const expected = Buffer.from(`Bearer ${token}`);
    const supplied = Buffer.from(request.headers.get("authorization") ?? "");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return Response.json({ error: "Unauthorized." }, { status: 401, headers });
    }

    try {
      const report = await run();
      if (report.failures.length) console.error(`${label} scheduling failures`, report.failures);
      return Response.json(report, { headers, status: report.failures.length ? 503 : 200 });
    } catch (error) {
      console.error(`${label} scheduler failed`, error);
      return Response.json({ error: `The ${label} scheduler failed. Retry the request.` }, { status: 503, headers });
    }
  };
}
