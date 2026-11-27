import { getAuth } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import {
  getRegistrationOtpSecret,
  isValidEmail,
  keyedDigest,
  normalizeEmail,
  RegistrationConfigError,
  verifyRegistrationToken,
} from "@/lib/registrationOtp";

export const runtime = "nodejs";

const REGISTRATION_SESSION_MS = 15 * 60 * 1000;
const CREATION_LEASE_MS = 10 * 60 * 1000;

function validUsername(value) {
  return typeof value === "string" && /^[A-Za-z0-9_]{3,24}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string"
    && value.length >= 8
    && value.length <= 128
    && /[A-Za-z]/.test(value)
    && /\d/.test(value);
}

async function releaseReservation({ challengeRef, usernameRef, challengeId, normalizedUsername }) {
  return adminDB.runTransaction(async (transaction) => {
    const [challengeSnapshot, usernameSnapshot] = await Promise.all([
      transaction.get(challengeRef),
      transaction.get(usernameRef),
    ]);
    const challenge = challengeSnapshot.data();

    if (challenge?.status === "complete") return { complete: true };
    if (usernameSnapshot.data()?.uid === challengeId) transaction.delete(usernameRef);
    if (challengeSnapshot.exists && challenge?.status === "creating") {
      transaction.update(challengeRef, {
        status: "verified",
        username: null,
        normalizedUsername: null,
        creationLeaseUntil: null,
      });
    }
    return { complete: false, normalizedUsername };
  });
}

function isEmailAlreadyExists(error) {
  return error?.code === "auth/email-already-exists";
}

export async function POST(request) {
  let challengeId;
  let normalizedUsername;
  let usernameRef;
  let challengeRef;
  let email;
  let emailDigest;

  try {
    const body = await request.json();
    const token = verifyRegistrationToken(getRegistrationOtpSecret(), body?.registrationToken);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = body?.password;
    const passwordConfirmation = body?.passwordConfirmation;

    if (!token || !/^[a-f0-9]{48}$/.test(token.challengeId)) {
      return Response.json({ error: "Email verification expired. Verify your email again." }, { status: 401 });
    }
    if (!validUsername(username)) {
      return Response.json({ error: "Use 3–24 letters, numbers, or underscores for your username." }, { status: 400 });
    }
    if (!validPassword(password)) {
      return Response.json({ error: "Password must be at least 8 characters and include a letter and a number." }, { status: 400 });
    }
    if (password !== passwordConfirmation) {
      return Response.json({ error: "The passwords do not match." }, { status: 400 });
    }

    challengeId = token.challengeId;
    email = normalizeEmail(token.email);
    if (!isValidEmail(email)) {
      return Response.json({ error: "Email verification is invalid. Start again." }, { status: 401 });
    }

    const secret = getRegistrationOtpSecret();
    emailDigest = keyedDigest(secret, "email", email);
    normalizedUsername = username.toLowerCase();
    challengeRef = adminDB.collection("registration_challenges").doc(challengeId);
    usernameRef = adminDB.collection("usernames").doc(normalizedUsername);
    const emailPointerRef = adminDB.collection("registration_email_challenges").doc(emailDigest);
    const now = Date.now();

    const reservation = await adminDB.runTransaction(async (transaction) => {
      const [challengeSnapshot, pointerSnapshot, usernameSnapshot] = await Promise.all([
        transaction.get(challengeRef),
        transaction.get(emailPointerRef),
        transaction.get(usernameRef),
      ]);

      if (!challengeSnapshot.exists) return { state: "invalid" };
      const challenge = challengeSnapshot.data();

      if (challenge.email !== email || pointerSnapshot.data()?.challengeId !== challengeId) {
        return { state: "invalid" };
      }
      if (challenge.status === "complete") {
        return challenge.normalizedUsername === normalizedUsername
          ? { state: "complete" }
          : { state: "complete-different-username" };
      }
      if (challenge.registrationExpiresAt <= now || token.expiresAt <= now) {
        return { state: "invalid" };
      }
      if (challenge.status === "creating") {
        if (challenge.normalizedUsername !== normalizedUsername) {
          return { state: "in-progress-different-username" };
        }
        if (challenge.creationLeaseUntil > now) return { state: "in-progress" };
      } else if (challenge.status !== "verified") {
        return { state: "invalid" };
      }

      const usernameData = usernameSnapshot.exists ? usernameSnapshot.data() : null;
      if (usernameData && usernameData.uid !== challengeId) return { state: "username-taken" };

      transaction.set(usernameRef, {
        uid: challengeId,
        username,
        normalizedUsername,
        status: "pending",
        updatedAt: now,
      });
      transaction.update(challengeRef, {
        status: "creating",
        username,
        normalizedUsername,
        creationLeaseUntil: now + CREATION_LEASE_MS,
      });
      return { state: "reserved" };
    });

    if (reservation.state === "complete") {
      return Response.json({ success: true, email, username });
    }
    if (reservation.state === "complete-different-username") {
      return Response.json({ error: "Registration is already complete. Sign in instead." }, { status: 409 });
    }
    if (reservation.state === "username-taken") {
      return Response.json({ error: "That username is already taken. Choose another one." }, { status: 409 });
    }
    if (reservation.state === "in-progress" || reservation.state === "in-progress-different-username") {
      return Response.json({ error: "Registration is already being processed. Please try again shortly." }, { status: 409 });
    }
    if (reservation.state !== "reserved") {
      return Response.json({ error: "Email verification expired. Verify your email again." }, { status: 401 });
    }

    let authUser;
    try {
      authUser = await getAuth().createUser({
        uid: challengeId,
        email,
        emailVerified: true,
        password,
        displayName: username,
      });
    } catch (createError) {
      try {
        const existing = await getAuth().getUser(challengeId);
        if (normalizeEmail(existing.email) === email) {
          authUser = existing;
        }
      } catch {
        // The Firebase account may not have been created, or the email may
        // already belong to a different account.
      }

      if (!authUser) {
        await releaseReservation({ challengeRef, usernameRef, challengeId, normalizedUsername });
        if (isEmailAlreadyExists(createError)) {
          return Response.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
        }
        if (createError?.code === "auth/invalid-password") {
          return Response.json({ error: "Choose a stronger password." }, { status: 400 });
        }
        return Response.json({ error: "Unable to create your account. Please try again." }, { status: 500 });
      }
    }

    try {
      const completion = await adminDB.runTransaction(async (transaction) => {
        const profileRef = adminDB.collection("users").doc(challengeId);
        const [challengeSnapshot, pointerSnapshot, usernameSnapshot, profileSnapshot] = await Promise.all([
          transaction.get(challengeRef),
          transaction.get(emailPointerRef),
          transaction.get(usernameRef),
          transaction.get(profileRef),
        ]);

        if (!challengeSnapshot.exists) return { state: "invalid" };
        const challenge = challengeSnapshot.data();
        if (challenge.status === "complete" && challenge.uid === challengeId) {
          return { state: "complete" };
        }
        if (
          challenge.status !== "creating"
          || challenge.email !== email
          || challenge.normalizedUsername !== normalizedUsername
          || pointerSnapshot.data()?.challengeId !== challengeId
          || usernameSnapshot.data()?.uid !== challengeId
        ) {
          return { state: "invalid" };
        }
        if (profileSnapshot.exists) return { state: "profile-exists" };

        transaction.set(profileRef, {
          uid: challengeId,
          email,
          username,
          role: "user",
          status: "active",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        transaction.update(usernameRef, { status: "active", updatedAt: FieldValue.serverTimestamp() });
        transaction.update(challengeRef, {
          status: "complete",
          uid: challengeId,
          completedAt: FieldValue.serverTimestamp(),
          creationLeaseUntil: null,
        });
        return { state: "complete" };
      });

      if (completion.state !== "complete") {
        await getAuth().deleteUser(challengeId);
        await releaseReservation({ challengeRef, usernameRef, challengeId, normalizedUsername });
        if (completion.state === "profile-exists") {
          return Response.json({ error: "This registration could not be completed. Please contact support." }, { status: 409 });
        }
        return Response.json({ error: "Email verification expired. Verify your email again." }, { status: 401 });
      }
    } catch {
      try {
        const current = await adminDB.collection("registration_challenges").doc(challengeId).get();
        if (current.data()?.status !== "complete") {
          await getAuth().deleteUser(challengeId);
          await releaseReservation({ challengeRef, usernameRef, challengeId, normalizedUsername });
        }
      } catch {
        // Preserve the generic response and avoid logging credential data.
      }
      return Response.json({ error: "Unable to finish account creation. Please retry." }, { status: 500 });
    }

    return Response.json({ success: true, email, username });
  } catch (error) {
    if (error instanceof RegistrationConfigError) {
      return Response.json({ error: "Email verification is not configured." }, { status: 503 });
    }
    return Response.json({ error: "Unable to complete registration." }, { status: 500 });
  }
}
