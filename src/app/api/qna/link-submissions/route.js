import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { isAccountWorkflowSubmission } from "@/lib/qnaWorkflow";

export async function POST(req) {
    try {
        await authorizeRequest(req, { requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN] });
        const { submissionId, qnaId } = await req.json();

        if (!submissionId || !qnaId) {
            return NextResponse.json(
                { error: "Invalid request" },
                { status: 400 }
            );
        }

        const submissionRef = adminDB.collection("qna_submissions").doc(submissionId);
        const submission = await submissionRef.get();
        if (submission.exists && isAccountWorkflowSubmission(submission.data())) {
            return NextResponse.json({ error: "Account workflow submissions must be published through /api/workflow" }, { status: 409 });
        }
        await submissionRef.update({
                promoted_qna_id: qnaId
            });

        return NextResponse.json({ success: true });

    } catch (err) {
        if (err?.status) return authorizationErrorResponse(err);
        console.error(err);
        return NextResponse.json(
            { error: "Failed to link submission" },
            { status: 500 }
        );
    }
}
