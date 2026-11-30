import { SUPPORTED_ROLES, ROLE } from "@/lib/roles";

const SUPPORTED_ROLE_SET = new Set(SUPPORTED_ROLES);

function formatProfile(uid, profile) {
  return {
    uid,
    displayName: profile.displayName || "",
    email: profile.email || "",
    phoneNumber: profile.phoneNumber || "",
    role: profile.role,
    status: profile.status,
  };
}

function isInvalidTokenError(error) {
  return [
    "auth/argument-error",
    "auth/id-token-expired",
    "auth/id-token-revoked",
    "auth/invalid-id-token",
    "auth/invalid-credential",
  ].includes(error?.code);
}

export async function POST(request) {
  try {
    const authorization = request.headers.get("authorization");
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Load Firebase Admin inside the request boundary so configuration or
    // initialization failures are returned as JSON by this handler instead
    // of escaping during module evaluation as a framework HTML error page.
    const [{ getAuth }, { FieldValue }, { adminDB }, { resolveUserRole }] =
      await Promise.all([
        import("firebase-admin/auth"),
        import("firebase-admin/firestore"),
        import("@/lib/firebaseAdmin"),
        import("@/lib/authorization"),
      ]);

    const decodedToken = await getAuth().verifyIdToken(match[1], true);
    const uid = decodedToken.uid;

    const userRef = adminDB.collection("users").doc(uid);
    const userSnapshot = await userRef.get();

    if (userSnapshot.exists) {
      const existingProfile = userSnapshot.data();

      if (
        existingProfile.status !== "active" ||
        !SUPPORTED_ROLE_SET.has(existingProfile.role)
      ) {
        return Response.json(
          { error: "Account is inactive or invalid" },
          {
            status: 403,
          },
        );
      }

      return Response.json({
        message: "User profile already exists",
        profile: formatProfile(uid, {
          ...existingProfile,
          role: await resolveUserRole(uid, decodedToken, existingProfile),
        }),
      });
    }

    const profile = {
      displayName: decodedToken.name || "",
      email: decodedToken.email || "",
      phoneNumber: decodedToken.phone_number || "",
      // Registration only provisions a baseline account. Trusted grants are
      // resolved separately and are never written from registration input.
      role: ROLE.USER,
      status: "active",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    try {
      await userRef.create(profile);
    } catch (error) {
      if (error.code === 6 || error.code === "already-exists") {
        const existingSnapshot = await userRef.get();

        if (!existingSnapshot.exists) {
          throw error;
        }

        const existingProfile = existingSnapshot.data();

        if (
          existingProfile.status !== "active" ||
          !SUPPORTED_ROLE_SET.has(existingProfile.role)
        ) {
          return Response.json(
            { error: "Account is inactive or invalid" },
            { status: 403 },
          );
        }

        return Response.json({
          message: "User profile already exists",
          profile: formatProfile(uid, {
            ...existingProfile,
            role: await resolveUserRole(uid, decodedToken, existingProfile),
          }),
        });
      }

      throw error;
    }

    return Response.json(
      {
        message: "User profile created",
        profile: formatProfile(uid, {
          ...profile,
          role: await resolveUserRole(uid, decodedToken, profile),
        }),
      },
      { status: 201 },
    );
  } catch (error) {
    if (isInvalidTokenError(error)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("Profile provisioning error:", error);

    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
