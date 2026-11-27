import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { isAccountWorkflowSubmission } from "@/lib/qnaWorkflow";

export async function POST(req) {
    try {
        await authorizeRequest(req, { requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN] });
        const { id } = await req.json();

        if (!id) {
            return NextResponse.json({ error: "Missing id" }, { status: 400 });
        }

        const submissionRef = adminDB.collection("qna_submissions").doc(id);
        const submission = await submissionRef.get();
        if (submission.exists && isAccountWorkflowSubmission(submission.data())) {
            return NextResponse.json({ error: "Account workflow submissions cannot be deleted through the legacy endpoint" }, { status: 409 });
        }
        await submissionRef.delete();

        return NextResponse.json({ success: true });
    } catch (err) {
        if (err?.status) return authorizationErrorResponse(err);
        console.error(err);
        return NextResponse.json(
            { error: "Delete failed" },
            { status: 500 }
        );
    }
}
