import { FieldValue } from "firebase-admin/firestore";
import { ROLE } from "@/lib/roles";
import { normalizeDisplayName } from "@/lib/profileDisplayName";
import { validUsername } from "@/lib/registrationFields";
import { mergePrayerAdjustmentPreferences, validatePrayerAdjustmentPreferences } from "@/lib/prayerAdjustmentPreferences";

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
      profileSetupComplete: token.firebase?.sign_in_provider !== "google.com",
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
      profileSetupComplete: currentProfile.profileSetupComplete !== false,
      prayerAdjustmentPreferences: validatePrayerAdjustmentPreferences(currentProfile.prayerAdjustmentPreferences)
        || { schemaVersion: 1, locations: {} },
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
    const allowed = new Set(["displayName", "username", "profileSetupComplete", "prayerAdjustmentPreferences"]);
    if (!fields.length || fields.some((field) => !allowed.has(field))) return Response.json({ error: "Invalid profile update.", code: "invalid-profile-update" }, { status: 400, headers });
    const displayName = fields.includes("displayName") ? normalizeDisplayName(body.displayName) : undefined;
    const username = fields.includes("username") ? String(body.username || "").trim() : undefined;
    if (fields.includes("displayName") && !displayName) return Response.json({ error: "Enter a display name between 1 and 80 characters.", code: "invalid-display-name" }, { status: 400, headers });
    if (fields.includes("username") && !validUsername(username)) return Response.json({ error: "Use 3–24 letters, numbers, or underscores.", code: "invalid-username" }, { status: 400, headers });
    if (fields.includes("profileSetupComplete") && typeof body.profileSetupComplete !== "boolean") return Response.json({ error: "Invalid profile setup state.", code: "invalid-profile-update" }, { status: 400, headers });
    const prayerAdjustmentPreferences = fields.includes("prayerAdjustmentPreferences")
      ? validatePrayerAdjustmentPreferences(body.prayerAdjustmentPreferences) : undefined;
    if (fields.includes("prayerAdjustmentPreferences") && !prayerAdjustmentPreferences) {
      return Response.json({ error: "Invalid prayer adjustment preferences.", code: "invalid-prayer-adjustments" }, { status: 400, headers });
    }

    const { adminDB } = await import("@/lib/firebaseAdmin");
    const ref = adminDB.collection("users").doc(uid);
    const usernameRef = username === undefined ? null : adminDB.collection("usernames").doc(username.toLowerCase());
    let savedPrayerAdjustmentPreferences;
    await adminDB.runTransaction(async (transaction) => {
      const current = (await transaction.get(ref)).data();
      if (!current) throw new authorization.AuthorizationError("Account profile has not been created", 409, "profile-unavailable");
      authorization.assertActiveSession(current, authTime);
      const previousUsername = current.username && current.username.toLowerCase();
      const existingUsername = usernameRef ? await transaction.get(usernameRef) : null;
      if (existingUsername?.exists && existingUsername.data()?.uid !== uid) {
        throw new authorization.AuthorizationError("That username is already taken.", 409, "username-taken");
      }
      const update = { updatedAt: FieldValue.serverTimestamp() };
      if (displayName !== undefined) update.displayName = displayName;
      if (username !== undefined) update.username = username;
      if (fields.includes("profileSetupComplete")) update.profileSetupComplete = body.profileSetupComplete;
      if (prayerAdjustmentPreferences) {
        savedPrayerAdjustmentPreferences = mergePrayerAdjustmentPreferences(
          current.prayerAdjustmentPreferences, prayerAdjustmentPreferences,
        );
        update.prayerAdjustmentPreferences = savedPrayerAdjustmentPreferences;
      }
      transaction.update(ref, update);
      if (usernameRef && previousUsername !== username.toLowerCase()) {
        if (previousUsername) transaction.delete(adminDB.collection("usernames").doc(previousUsername));
        transaction.set(usernameRef, { uid, username, normalizedUsername: username.toLowerCase(), status: "active", updatedAt: FieldValue.serverTimestamp() });
      }
    });
    return Response.json({
      ...(displayName !== undefined ? { displayName } : {}),
      ...(username !== undefined ? { username } : {}),
      ...(fields.includes("profileSetupComplete") ? { profileSetupComplete: body.profileSetupComplete } : {}),
      ...(savedPrayerAdjustmentPreferences ? { prayerAdjustmentPreferences: savedPrayerAdjustmentPreferences } : {}),
    }, { headers });
  } catch (error) {
    if (authorization && error instanceof authorization.AuthorizationError) {
      return authorization.authorizationErrorResponse(error);
    }
    console.error("Profile update error", error);
    return Response.json({ error: "Unable to update profile" }, { status: 500, headers });
  }
}

export async function GET(request) {
  let authorization;
  try {
    authorization = await import("@/lib/authorization");
    const { uid } = await authorization.authorizeRequest(request);
    const username = new URL(request.url).searchParams.get("username")?.trim() || "";
    if (!validUsername(username)) return Response.json({ available: false, code: "invalid-username" }, { status: 400, headers });
    const { adminDB } = await import("@/lib/firebaseAdmin");
    const snapshot = await adminDB.collection("usernames").doc(username.toLowerCase()).get();
    return Response.json({ available: !snapshot.exists || snapshot.data()?.uid === uid }, { headers });
  } catch (error) {
    if (authorization && error instanceof authorization.AuthorizationError) return authorization.authorizationErrorResponse(error);
    console.error("Username availability check failed", error);
    return Response.json({ error: "Unable to check username availability" }, { status: 500, headers });
  }
}
