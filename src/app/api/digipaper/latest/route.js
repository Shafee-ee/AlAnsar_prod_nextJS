import { getLatestDigiPapers } from "@/lib/digiPaper";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json({ issues: await getLatestDigiPapers() }, { headers });
  } catch (error) {
    console.error("Could not load the latest DigiPaper issue", error);
    return Response.json({ error: "DigiPaper is unavailable." }, { status: 503, headers });
  }
}
