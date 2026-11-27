import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";

export async function GET(req) {
  try {
    await authorizeRequest(req, { requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN] });
    const [legacy, workflow] = await Promise.all([
      adminDB.collection("qna_submissions").where("status", "==", "pending").get(),
      adminDB.collection("qna_submissions").where("status", "==", "pending_review").get(),
    ]);
    return NextResponse.json({ count: legacy.size + workflow.size });
  } catch (err) {
    if (err?.status) return authorizationErrorResponse(err);
    console.error("Count fetch error:", err);

    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
