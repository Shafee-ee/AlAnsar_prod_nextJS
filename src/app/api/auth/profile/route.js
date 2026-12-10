import { FieldValue } from "firebase-admin/firestore";
import { ROLE } from "@/lib/roles";
import { normalizeDisplayName } from "@/lib/profileDisplayName";

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request) {
  // Keep Firebase initialization inside the JSON error boundary.
  let authorization;
  try {
    authorization = await import("@/lib/authorization");
    const { uid, token, authTime, profile } = await authorization.authorizeRequest(request);
    let currentProfile = profile;
    let created = false;
    if (!currentProfile) {
      const { adminDB } = await import("@/lib/firebaseAdmin");
      const userRef = adminDB.collection("users").doc(uid);
      const baseline = {
        displayName: token.name || "",
        email: token.email || "",
        phoneNumber: token.phone_number || "",
        role: ROLE.USER,
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      ({ currentProfile, created } = await adminDB.runTransaction(async (transaction) => {
        const current = (await transaction.get(userRef)).data();
        if (current) {
          authorization.assertActiveSession(current, authTime);
          return { currentProfile: current, created: false };
        }
        await authorization.assertAccountNotDeleted(uid, (ref) => transaction.get(ref));
        transaction.create(userRef, baseline);
        return { currentProfile: baseline, created: true };
      }));
    }

    return Response.json({ profile: {
      uid,
      displayName: typeof currentProfile.displayName === "string" ? currentProfile.displayName : "",
      username: typeof currentProfile.username === "string" ? currentProfile.username : "",
      email: typeof currentProfile.email === "string" ? currentProfile.email : "",
      phoneNumber: typeof currentProfile.phoneNumber === "string" ? currentProfile.phoneNumber : "",
      role: currentProfile.role,
      status: currentProfile.status,
    } }, { status: created ? 201 : 200, headers });
  } catch (error) {
    if (authorization && error instanceof authorization.AuthorizationError) {
      return authorization.authorizationErrorResponse(error);
    }
    console.error("Profile provisioning error", error);
    return Response.json({ error: "Unable to load account" }, { status: 500, headers });
  }
}

export async function PATCH(request) {
  let authorization;
  try {
    authorization = await import("@/lib/authorization");
    const { uid, authTime } = await authorization.authorizeRequest(request);
    const body = await request.json().catch(() => null);
    const fields = body && typeof body === "object" ? Object.keys(body) : [];
    const displayName = fields.length === 1 && fields[0] === "displayName"
      ? normalizeDisplayName(body.displayName)
      : null;
    if (!displayName) {
      return Response.json({ error: "Enter a display name between 1 and 80 characters.", code: "invalid-display-name" }, { status: 400, headers });
    }

    const { adminDB } = await import("@/lib/firebaseAdmin");
    const ref = adminDB.collection("users").doc(uid);
    await adminDB.runTransaction(async (transaction) => {
      const current = (await transaction.get(ref)).data();
      if (!current) throw new authorization.AuthorizationError("Account profile has not been created", 409, "profile-unavailable");
      authorization.assertActiveSession(current, authTime);
      transaction.update(ref, { displayName, updatedAt: FieldValue.serverTimestamp() });
    });
    return Response.json({ displayName }, { headers });
  } catch (error) {
    if (authorization && error instanceof authorization.AuthorizationError) {
      return authorization.authorizationErrorResponse(error);
    }
    console.error("Profile update error", error);
    return Response.json({ error: "Unable to update profile" }, { status: 500, headers });
  }
}
