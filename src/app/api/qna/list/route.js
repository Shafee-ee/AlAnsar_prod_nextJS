import { adminDB } from "@/lib/firebaseAdmin";
import { NextResponse } from "next/server";
import { authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";

export async function GET(request) {
    try {
        await authorizeRequest(request, { requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN] });
        const snapshot = await adminDB.collection("qna_items").orderBy("createdAt", "desc").get();
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        return NextResponse.json({ success: true, items: data });
    } catch (err) {
        if (err?.status) return authorizationErrorResponse(err);
        console.error("LIST ERROR:", err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
