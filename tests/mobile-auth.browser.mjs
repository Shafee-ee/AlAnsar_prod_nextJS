import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash, createHmac, generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { quranSurahBookmarkId } from "../src/lib/contentIdentifiers.js";

const projectId = "demo-stage24";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
assert.match(
  authHost ?? "",
  /^127\.0\.0\.1:\d+$/,
  "Use the loopback Firebase Auth emulator.",
);
assert.match(
  firestoreHost ?? "",
  /^127\.0\.0\.1:\d+$/,
  "Use the loopback Firestore emulator.",
);
assert.equal(
  process.env.GCLOUD_PROJECT,
  projectId,
  "Run with the isolated Stage 2.4 Firebase project.",
);
assert.ok(
  process.env.MOBILE_AUTH_BUILD_DIR,
  "Point to a production build with demo-stage24 Firebase configuration.",
);
const origin = "http://127.0.0.1:3124";
const secret = "isolated-stage-24-fixture-otp-secret";
const password = "Stage24-test-password1";
const app = initializeApp({ projectId });
const db = getFirestore(app);
const admin = getAuth(app);
const emails = new Map();
const resetEmails = new Map();
const workflowEmails = new Map();
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const settings = { timeout: 45000 };
let browser, mailServer, next;

before(async () => {
  mailServer = createServer(async (request, response) => {
    try {
      assert.equal(request.method, "POST");
      assert.equal(request.url, "/emails");
      let body = "";
      for await (const chunk of request) body += chunk;
      const mail = JSON.parse(body);
      const recipient = [mail.to].flat()[0];
      assert.match(recipient, /@example\.invalid$/);
      const code = mail.html.match(/>(\d{6})<\/p>/)?.[1];
      const link = mail.html
        .match(/href="([^"]+)"/)?.[1]
        ?.replaceAll("&amp;", "&");
      if (code) emails.set(recipient, [...(emails.get(recipient) || []), code]);
      else if (
        [
          "Your question has been answered",
          "Your question was approved",
          "Your question was not accepted",
        ].includes(mail.subject)
      ) {
        workflowEmails.set(recipient, [
          ...(workflowEmails.get(recipient) || []),
          mail.subject,
        ]);
      } else {
        assert.ok(link?.startsWith(origin));
        resetEmails.set(recipient, [
          ...(resetEmails.get(recipient) || []),
          link,
        ]);
      }
      response
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ id: "fixture-email" }));
    } catch {
      response
        .writeHead(400, { "Content-Type": "application/json" })
        .end(JSON.stringify({ message: "Invalid test email" }));
    }
  }).listen(0, "127.0.0.1");
  await once(mailServer, "listening");

  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  next = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3124",
    ],
    {
      cwd: process.env.MOBILE_AUTH_BUILD_DIR,
      stdio: "inherit",
      env: {
        ...process.env,
        RESEND_BASE_URL: `http://127.0.0.1:${mailServer.address().port}`,
        RESEND_API_KEY: "re_fixture_only",
        REGISTRATION_OTP_SECRET: secret,
        FIREBASE_PROJECT_ID: projectId,
        ACCOUNT_DELETION_TEST_ENABLED: "true",
        GOOGLE_APPLICATION_CREDENTIALS_JSON: JSON.stringify({
          project_id: projectId,
          client_email: "fixture@example.invalid",
          private_key: privateKey,
        }),
      },
    },
  );

  let online = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    online = (await fetch(origin + "/app/login").catch(() => null))?.ok;
    if (online) break;
    if (next.exitCode !== null)
      throw new Error("Isolated production server exited.");
    await delay(250);
  }
  assert.ok(online);
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (next && next.exitCode === null) {
    const exit = once(next, "exit");
    next.kill();
    await exit;
  }
  if (mailServer?.listening)
    await new Promise((resolve) => mailServer.close(resolve));
  await db.terminate();
  await deleteApp(app);
});

async function seed(uid, role = "user", status = "active") {
  const email = uid + "@example.invalid";
  await admin.createUser({ uid, email, password, emailVerified: true });
  await db.collection("users").doc(uid).create({ uid, email, role, status });
  return email;
}

async function pageFor(t, width) {
  const page = await browser.newPage({
    viewport: { width, height: 860 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(9000);
  t.after(() => page.close());
  const counts = { signIn: 0 };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      ["identitytoolkit.googleapis.com", "securetoken.googleapis.com"].includes(
        url.hostname,
      )
    ) {
      if (url.pathname.endsWith(":signInWithPassword")) counts.signIn++;
      const data = await fetch(
        `http://${authHost}/${url.hostname}${url.pathname}${url.search}`,
        {
          method: route.request().method(),
          headers: {
            "Content-Type":
              route.request().headers()["content-type"] || "application/json",
          },
          body: route.request().postDataBuffer() ?? undefined,
        },
      );
      return route.fulfill({
        status: data.status,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": origin },
        body: await data.text(),
      });
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/calendar/hijri")
      return route.fulfill({ json: { cities: [] } });
    if (
      url.pathname === "/api/prayer/regional" ||
      url.pathname === "/api/prayer/manual"
    )
      return route.fulfill({ status: 404 });
    return route.continue();
  });
  return { page, counts };
}

async function checkViewport(page, width) {
  assert.equal(
    await page.evaluate(() => document.documentElement.clientWidth),
    width,
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  const controls = await page
    .locator("form :is(button, input):visible")
    .evaluateAll((matches) =>
      matches.map((element) => {
        const { x, y, right, height } = element.getBoundingClientRect();
        return { x, y, right, height };
      }),
    );
  assert.ok(controls.length);
  assert.ok(
    controls.every(
      ({ x, right, height }) => x >= 0 && right <= width && height >= 44,
    ),
    JSON.stringify(controls),
  );
}

async function mobileLogin(page, email, suppliedPassword = password) {
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(suppliedPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function mobileProfile(page, section = "profile") {
  await page.waitForURL((url) => url.pathname === `/app/${section}`);
  const label = {
    submitted: "Submitted questions",
    saved: "Saved content",
    profile: "Profile",
  }[section];
  await page.getByRole("heading", { name: label, exact: true }).waitFor();
  if (section === "profile")
    await page
      .getByRole("button", { name: "Edit profile", exact: true })
      .waitFor();
}

test(
  "dashboard shortcuts match their existing filtered records and keep empty queues actionable",
  {
    timeout: 65000,
  },
  async (t) => {
    const adminEmail = await seed("stage36-shortcuts-admin", "admin");
    const superEmail = await seed("stage36-shortcuts-super", "superadmin");
    const ustaadUid = "stage36-shortcuts-ustaad";
    const ustaadEmail = await seed(ustaadUid, "ustaad");
    const fixtures = [
      ["pending", "pending_review", null, null],
      ["approved-a", "approved", null, null],
      ["approved-b", "approved", null, null],
      ["awaiting", "assigned", null, ustaadUid],
      ["draft", "assigned", "draft", ustaadUid],
      ["revision", "revision_requested", "revision_requested", ustaadUid],
      ["rejected", "rejected", "rejected", ustaadUid],
      ["published", "published", "published", ustaadUid],
    ];
    await Promise.all(
      fixtures.map(([id, status, answer_status, assigneeUid]) =>
        seedPersonalSubmission(`stage36-${id}`, "stage36-owner", {
          status,
          answer_status,
          assigneeUid,
        }),
      ),
    );
    await db.collection("qna_submissions").doc("stage36-undated").create({
      status: "answer_submitted",
      answer_status: "submitted",
      assigneeUid: ustaadUid,
    });

    for (const [email, width] of [
      [adminEmail, 360],
      [superEmail, 430],
    ]) {
      const { page } = await pageFor(t, width);
      await loginForStaffPage(page, email, "/app/staff");
      for (const [label, status, total] of [
        ["To review", "pending_review", 1],
        ["To assign", "approved", 2],
        ["Answers to review", "answer_submitted", 0],
      ]) {
        const shortcut = page.getByRole("link", {
          name: `${label} ${total}`,
          exact: true,
        });
        const box = await shortcut.boundingBox();
        assert.ok(
          box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width,
        );
        const response = page.waitForResponse(
          (res) =>
            new URL(res.url()).searchParams.get("status") === status &&
            res.url().includes(staffWorkflowPath),
        );
        await shortcut.tap();
        const result = await (await response).json();
        assert.equal(result.pagination.totalCount, total);
        assert.equal(result.questions.length, total);
        assert.ok(result.questions.every((q) => q.status === status));
        assert.equal(new URL(page.url()).searchParams.get("status"), status);
        assert.equal(
          await page.getByLabel("Question status").inputValue(),
          status,
        );
        if (!total)
          await page
            .getByText("No questions match this status.", { exact: true })
            .waitFor();
        await page
          .getByRole("link", { name: "Back to staff dashboard", exact: true })
          .tap();
      }
      await page
        .getByRole("link", { name: "Q&A Management", exact: true })
        .tap();
      assert.equal(await page.getByLabel("Question status").inputValue(), "");
      await page
        .getByRole("link", { name: "Back to staff dashboard", exact: true })
        .tap();
      await page
        .getByRole("link", { name: "Moon Sighting", exact: true })
        .tap();
      await page.waitForURL(
        (url) => url.pathname === "/app/staff/moon-sighting",
      );
      await page.close();
    }

    const { page } = await pageFor(t, 390);
    await loginForStaffPage(page, ustaadEmail, "/app/staff");
    for (const [label, bucket, ids] of [
      ["Questions awaiting answers", "awaiting", ["awaiting"]],
      ["Answers in progress", "drafts", ["draft"]],
      ["Questions requiring revision", "revisions", ["rejected", "revision"]],
      ["Answers awaiting administrative review", "review", []],
      ["Completed assignments", "completed", ["published"]],
    ]) {
      const link = page.getByRole("link", {
        name: `${ids.length} ${label}`,
        exact: true,
      });
      const response = page.waitForResponse(
        (res) =>
          new URL(res.url()).searchParams.get("bucket") === bucket &&
          res.url().includes(ustaadApi),
      );
      await link.tap();
      const result = await (await response).json();
      assert.equal(result.pagination.totalCount, ids.length);
      assert.deepEqual(
        result.assignments.map((q) => q.id).sort(),
        ids.map((id) => `stage36-${id}`),
      );
      assert.equal(
        await page.getByLabel("Assignment status").inputValue(),
        bucket,
      );
      if (!ids.length)
        await page
          .getByText("No assignments in this view.", { exact: true })
          .waitFor();
      await page
        .getByRole("link", { name: "Back to staff dashboard", exact: true })
        .tap();
    }
  },
);

test(
  "360px mobile login rejects bad credentials, restores the requested section and signs out",
  settings,
  async (t) => {
    const email = await seed("mobile-login", "admin");
    const { page, counts } = await pageFor(t, 360);
    await page.goto(origin + "/app");
    await page.getByRole("link", { name: "Profile", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/profile",
    );
    await page.getByRole("link", { name: "Back to home", exact: true }).click();
    await assertPill(page, 360, "Home", "en", ["Home", "Profile"]);
    await page.goto(origin + "/app/submitted");
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/submitted",
    );

    await mobileLogin(page, email, "incorrect-password");
    await page
      .getByRole("alert")
      .filter({ hasText: "Email or password is incorrect." })
      .waitFor();
    const pass = page.getByLabel("Password", { exact: true });
    assert.equal(await pass.getAttribute("type"), "password");
    await page.getByRole("button", { name: "Show password" }).click();
    assert.equal(await pass.getAttribute("type"), "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await checkViewport(page, 360);
    await pass.fill(password);
    const authenticate = page.getByRole("button", {
      name: "Sign in",
      exact: true,
    });
    await authenticate.evaluate((button) => {
      button.form.requestSubmit(button);
      button.form.requestSubmit(button);
    });
    await mobileProfile(page, "submitted");
    assert.equal(counts.signIn, 2);
    await page.getByRole("heading", { name: "Submitted questions" }).waitFor();

    let releaseProfile;
    const profileGate = new Promise((resolve) => {
      releaseProfile = resolve;
    });
    const profileRequest = page.waitForRequest("**/api/auth/profile");
    await page.route("**/api/auth/profile", async (route) => {
      await profileGate;
      await route.continue();
    });
    await page.reload();
    try {
      await profileRequest;
      await page.getByText("Checking your session…", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Sign in", exact: true })
          .count(),
        0,
      );
      assert.equal(await page.locator(".app-bottom-nav").count(), 0);
    } finally {
      releaseProfile();
    }
    await mobileProfile(page, "submitted");
    await page.getByRole("link", { name: "Profile", exact: true }).click();
    await mobileProfile(page);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/app/login");
    await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/profile",
    );
    assert.equal(
      await page.getByText("Your session ended.", { exact: false }).count(),
      0,
    );
    assert.equal(
      await page.evaluate(() =>
        sessionStorage.getItem("alansar-mobile-session"),
      ),
      null,
    );
  },
);

test(
  "390px mobile registration uses the actual email-code APIs and creates an active regular profile",
  settings,
  async (t) => {
    const { page } = await pageFor(t, 390);
    const email = "registered-mobile@example.invalid";
    await page.goto(origin + "/app/profile?section=saved");
    await page
      .getByRole("link", { name: "Create an account", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/app/register");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await checkViewport(page, 390);
    const sendResponse = page.waitForResponse(
      "**/api/auth/registration/send-code",
    );
    await page
      .getByRole("button", { name: "Send verification code", exact: true })
      .evaluate((button) => {
        button.form.requestSubmit(button);
        button.form.requestSubmit(button);
      });
    const sent = await sendResponse;
    assert.equal(sent.status(), 202);
    const { challengeId } = await sent.json();
    assert.equal(emails.get(email).length, 1);
    assert.equal(
      await page
        .getByRole("button", { name: /Request another code in \d+s/ })
        .isDisabled(),
      true,
    );

    const otp = page.getByLabel("Verification code", { exact: true });
    assert.equal(await otp.getAttribute("inputmode"), "numeric");
    assert.equal(await otp.getAttribute("autocomplete"), "one-time-code");
    await otp.fill("000000");
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "That code is incorrect." })
      .waitFor();

    await db
      .collection("registration_challenges")
      .doc(challengeId)
      .update({ expiresAt: Date.now() - 1 });
    await otp.fill(emails.get(email)[0]);
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "This code has expired" })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Verify email", exact: true })
        .isDisabled(),
      true,
    );

    const emailDigest = createHmac("sha256", secret)
      .update(`email:${email}`)
      .digest("hex");
    await db
      .collection("registration_rate_limits")
      .doc(`email_${emailDigest}`)
      .update({ lastSentAt: Date.now() - 61_000 });
    await page.clock.install({ time: Date.now() });
    await page.clock.fastForward(61_000);
    const resendResponse = page.waitForResponse(
      "**/api/auth/registration/send-code",
    );
    await page
      .getByRole("button", { name: "Resend code", exact: true })
      .click();
    assert.equal((await resendResponse).status(), 202);
    await otp.fill(emails.get(email).at(-1));
    assert.equal(emails.get(email).length, 2);
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page.getByLabel("Username", { exact: true }).fill("stage24_mobile");
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page
      .getByLabel("Confirm password", { exact: true })
      .fill("Mismatch1");
    await checkViewport(page, 390);
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "The passwords do not match." })
      .waitFor();
    await page.getByLabel("Confirm password", { exact: true }).fill(password);
    await page
      .getByRole("button", { name: "Show confirm password", exact: true })
      .click();
    assert.equal(
      await page
        .getByLabel("Confirm password", { exact: true })
        .getAttribute("type"),
      "text",
    );
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await mobileProfile(page, "saved");

    const user = await admin.getUserByEmail(email);
    const profile = (await db.collection("users").doc(user.uid).get()).data();
    assert.equal(user.emailVerified, true);
    assert.equal(profile.email, email);
    assert.equal(profile.username, "stage24_mobile");
    assert.equal(profile.role, "user");
    assert.equal(profile.status, "active");
    assert.equal(profile.uid, user.uid);
  },
);

test(
  "430px Kannada interface covers login, registration and existing account guidance",
  settings,
  async (t) => {
    const email = await seed("existing-kannada");
    const { page } = await pageFor(t, 430);
    await page.goto(origin + "/app/login?lang=kn");
    await page
      .getByRole("heading", { name: "ಸೈನ್ ಇನ್", exact: true })
      .waitFor();
    await checkViewport(page, 430);
    await page
      .getByRole("link", { name: "ಖಾತೆ ತೆರೆಯಿರಿ", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "ಖಾತೆ ತೆರೆಯಿರಿ", exact: true })
      .waitFor();
    await page.getByLabel("ಇಮೇಲ್ ವಿಳಾಸ", { exact: true }).fill(email);
    await checkViewport(page, 430);
    const existingResponse = page.waitForResponse(
      "**/api/auth/registration/send-code",
    );
    await page
      .getByRole("button", { name: "ಪರಿಶೀಲನಾ ಕೋಡ್ ಕಳುಹಿಸಿ", exact: true })
      .click();
    assert.equal((await existingResponse).status(), 202);
    assert.equal(emails.has(email), false);
    await page.getByLabel("ಪರಿಶೀಲನಾ ಕೋಡ್", { exact: true }).waitFor();
  },
);

test(
  "revoked, disabled, inactive and expired sessions cannot access the mobile profile",
  settings,
  async (t) => {
    for (const [uid, expected] of [
      ["revoked-mobile", "Your session ended."],
      ["disabled-mobile", "This account is disabled."],
      ["inactive-mobile", "This account is inactive."],
      ["expired-mobile", "Your session ended."],
    ]) {
      const email = await seed(uid);
      const { page } = await pageFor(t, 430);
      await page.goto(origin + "/app/login");
      await mobileLogin(page, email);
      await mobileProfile(page);
      if (uid === "revoked-mobile") {
        await delay(1100);
        await admin.revokeRefreshTokens(uid);
      } else if (uid === "disabled-mobile") {
        await admin.updateUser(uid, { disabled: true });
      } else if (uid === "inactive-mobile") {
        await db.collection("users").doc(uid).update({ status: "inactive" });
      } else {
        // Model an expired cached ID token at the profile boundary.
        await page.route("**/api/auth/profile", (route) =>
          route.fulfill({
            status: 401,
            json: { error: "Sign in again to continue", code: "session-ended" },
          }),
        );
      }
      if (uid === "revoked-mobile") {
        await page.reload();
      } else {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      }
      await page.waitForURL((url) => url.pathname === "/app/login");
      await page
        .getByRole("alert")
        .filter({ hasText: expected })
        .waitFor()
        .catch((error) => {
          throw new Error(`Account state ${uid} did not display ${expected}`, {
            cause: error,
          });
        });
      assert.equal(
        await page
          .getByRole("button", { name: "Edit profile", exact: true })
          .count(),
        0,
      );
      if (uid === "disabled-mobile") {
        await mobileLogin(page, email);
        await page.getByRole("alert").filter({ hasText: expected }).waitFor();
      }
      await page.close();
    }
  },
);

test(
  "signed-out question submission preserves its prefilled return destination without searching or submitting",
  settings,
  async (t) => {
    const { page } = await pageFor(t, 390);
    const archiveSearches = [];
    const submissionRequests = [];
    await page.route("**/api/qa-search", async (route) => {
      archiveSearches.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, json: { success: true, noMatch: true, searchReceipt: "isolated-search-receipt" } });
    });
    await page.route("**/api/qna/user-submission", async (route) => {
      submissionRequests.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, json: { success: true, id: "fixture-qna-submission" } });
    });
    const draft = "A mobile question draft preserved through sign in.";
    await page.goto(origin + `/app/qna/submit?question=${encodeURIComponent(draft)}`);
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal(new URL(page.url()).searchParams.get("returnTo"), `/app/qna/submit?question=${encodeURIComponent(draft)}`);
    assert.equal(archiveSearches.length, 0);
    assert.equal(submissionRequests.length, 0);
    assert.equal(page.url().startsWith(origin + "/app/login?"), true);
  },
);

test(
  "mobile Q&A search stays search-first, preserves query state and localizes the explicit submission path",
  settings,
  async (t) => {
    const { page } = await pageFor(t, 390);
    const searches = [];
    let networkFailures = 0;
    let submissionSearchFailures = 0;
    const submissionRequests = [];
    await page.route("**/api/qna/user-submission", (route) => {
      submissionRequests.push(route.request().postDataJSON());
      return route.fulfill({ status: 500, json: { error: "isolated fixture" } });
    });
    await page.route("**/api/qa-search", (route) => {
      const body = route.request().postDataJSON();
      searches.push(body);
      if (body.query === "network failure" && networkFailures++ === 0)
        return route.fulfill({ status: 503, json: { success: false } });
      if (body.query === "submission search failure" && submissionSearchFailures++ === 0)
        return route.fulfill({ status: 503, json: { success: false } });
      if (body.query === "no match")
        return route.fulfill({ json: { success: true, noMatch: true } });
      return route.fulfill({
        json: {
          success: true,
          mode: "suggestions",
          suggestions: [
            {
              id: "mobile-search-best",
              question: "How can I help my neighbour?",
              answer: "Offer support with kindness.",
              imamName: "Fixture Imam",
            },
            {
              id: "mobile-search-other",
              question: "What is a neighbour’s right?",
              answer: "Treat neighbours with care.",
            },
          ],
        },
      });
    });
    await page.route("**/api/qna/by-id", (route) =>
      route.fulfill({
        json: {
          success: true,
          id: route.request().postDataJSON().id,
          question: "How can I help my neighbour?",
          answer: "Offer support with kindness.",
          language: "en",
          source: {
            imamName: "Fixture Imam",
            sourceTitle: "Fixture archive",
            samputa: null,
            sanchike: null,
          },
        },
      }),
    );
    await page.route("**/api/qna/*/related*", (route) =>
      route.fulfill({ json: { success: true, results: [] } }),
    );

    await page.goto(origin + "/app");
    await page
      .getByPlaceholder("Search questions and answers…")
      .fill("How can I help my neighbour?");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/app/qna" &&
        url.searchParams.get("query") === "How can I help my neighbour?",
    );
    await page
      .getByText("Offer support with kindness.", { exact: true })
      .waitFor();
    assert.equal(searches.at(-1).query, "How can I help my neighbour?");
    assert.equal(
      await page
        .getByText("Didn't find the answer you were looking for?", { exact: true })
        .count(),
      1,
    );
    await page
      .getByRole("button", { name: "Read full answer", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: "How can I help my neighbour?",
        exact: true,
      })
      .waitFor();
    assert.match(
      await page
        .getByRole("button", { name: "Share", exact: true })
        .getAttribute("class"),
      /min-h-11/,
    );
    await page
      .getByRole("button", { name: "Back to results", exact: true })
      .click();
    await page
      .getByText("Offer support with kindness.", { exact: true })
      .waitFor();
    assert.equal(
      new URL(page.url()).searchParams.get("query"),
      "How can I help my neighbour?",
    );

    await page.goto(origin + "/app/qna?query=no%20match");
    await page.getByText("No matching answers", { exact: true }).waitFor();
    await page
      .getByRole("link", { name: "Submit your question", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Ask a question", exact: true })
      .waitFor();
    assert.equal(
      await page.getByPlaceholder("Type your question…").inputValue(),
      "no match",
    );
    await page.getByRole("link", { name: "Back to Q&A", exact: true }).click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/app/qna" &&
        url.searchParams.get("query") === "no match",
    );

    await page.goto(origin + "/app/qna?query=network%20failure");
    await page
      .getByRole("alert")
      .filter({ hasText: "Search is unavailable right now." })
      .waitFor();
    assert.equal(
      await page.getByText("No matching answers", { exact: true }).count(),
      0,
    );
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await page.getByText("Offer support with kindness.", { exact: true }).waitFor();

    const submitterEmail = await seed("stage33-search-first-failure");
    await loginForStaffPage(page, submitterEmail, "/app/qna/submit?question=submission%20search%20failure");
    const submit = page.getByRole("button", { name: "Submit your question", exact: true });
    await submit.click();
    await page.getByRole("alert").filter({ hasText: "We couldn’t complete a verified Q&A archive search." }).waitFor();
    assert.equal(submissionRequests.length, 0);
    await submit.click();
    await page.getByRole("heading", { name: "Similar published answers", exact: true }).waitFor();
    assert.equal(submissionRequests.length, 0);

    await page.locator(".app-masthead select").selectOption("kn");
    await page
      .getByPlaceholder("ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ")
      .fill("ನೆರೆಹೊರೆಯವರಿಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?");
    await page.getByRole("button", { name: "ಹುಡುಕಿ", exact: true }).click();
    await page
      .getByText("ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆಯ ಉತ್ತರ", { exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
  },
);

test(
  "website signup, login, reload restoration and logout keep their established destinations",
  settings,
  async (t) => {
    const email = "registered-website@example.invalid";
    const { page } = await pageFor(t, 430);
    await page.goto(origin + "/signup");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    const sendResponse = page.waitForResponse(
      "**/api/auth/registration/send-code",
    );
    await page
      .getByRole("button", { name: "Send verification code", exact: true })
      .click();
    assert.equal((await sendResponse).status(), 202);
    await page
      .getByLabel("Verification code", { exact: true })
      .fill(emails.get(email)[0]);
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page.getByLabel("Username", { exact: true }).fill("stage24_website");
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password", { exact: true }).fill(password);
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/");
    const user = await admin.getUserByEmail(email);
    assert.equal(
      (await db.collection("users").doc(user.uid).get()).data().role,
      "user",
    );

    const { page: website, counts } = await pageFor(t, 430);
    await website.setViewportSize({ width: 1024, height: 860 });
    await website.goto(origin + "/login");
    await website
      .getByRole("heading", { name: "Admin Login", exact: true })
      .waitFor();
    await website.locator('input[type="email"]').fill(email);
    await website.locator('input[type="password"]').fill(password);
    await website.getByRole("button", { name: "Login", exact: true }).click();
    await website.waitForURL((url) => url.pathname === "/dashboard");
    await website
      .getByRole("heading", { name: "My questions", exact: true })
      .waitFor();
    const signIns = counts.signIn;
    await website.reload();
    await website
      .getByRole("heading", { name: "My questions", exact: true })
      .waitFor();
    assert.equal(counts.signIn, signIns);
    await website
      .getByRole("button", { name: "Open account menu", exact: true })
      .click();
    await website
      .getByRole("menuitem", { name: "Logout", exact: true })
      .click();
    await website.waitForURL((url) => url.pathname === "/login");
    await website.goto(origin + "/dashboard");
    await website.waitForURL((url) => url.pathname === "/login");
  },
);

async function assertPill(page, width, activeLabel, lang = "en", expected) {
  const nav = page.getByRole("navigation", {
    name: lang === "kn" ? "ಮುಖ್ಯ ನ್ಯಾವಿಗೇಶನ್" : "Primary",
    exact: true,
  });
  await nav.waitFor();
  expected ??=
    lang === "kn"
      ? ["ಮುಖಪುಟ", "ಸಲ್ಲಿಸಿದವು", "ಉಳಿಸಿದವು", "ಪ್ರೊಫೈಲ್"]
      : ["Home", "Submitted", "Saved", "Profile"];
  assert.deepEqual(await nav.getByRole("link").allTextContents(), expected);
  assert.equal(await nav.locator("a[aria-current]").textContent(), activeLabel);
  const geom = await nav.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      x: rect.x,
      right: innerWidth - rect.right,
      height: rect.height,
      bottom: innerHeight - rect.bottom,
      background: style.backgroundColor,
      radius: Number.parseFloat(style.borderRadius),
      items: [...element.querySelectorAll("a")].map((link) => {
        const box = link.getBoundingClientRect();
        return { height: box.height, width: box.width };
      }),
    };
  });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  assert.ok(
    geom.x >= 12 && geom.x <= 16 && geom.right >= 12 && geom.right <= 16,
  );
  assert.ok(
    geom.height >= 56 && geom.height <= 60 && geom.radius >= geom.height / 2,
  );
  assert.ok(geom.bottom >= 10);
  assert.equal(geom.background, "rgb(255, 255, 255)");
  assert.equal(geom.items.length, expected.length);
  assert.ok(
    geom.items.every(
      (item) =>
        item.height >= 44 &&
        item.width >= 44 &&
        Math.abs(item.width - geom.items[0].width) < 1,
    ),
  );
}

test(
  "mobile profile edits persist and language and location stay shared with the homepage",
  settings,
  async (t) => {
    const uid = "profile-preferences";
    const email = await seed(uid);
    await db
      .collection("users")
      .doc(uid)
      .update({
        username: "safiya",
        displayName: "",
        email: "legacy-contact@example.invalid",
      });
    const { page } = await pageFor(t, 390);
    await page.goto(origin + "/app/profile");
    await mobileLogin(page, email);
    await mobileProfile(page);
    await page.getByRole("heading", { name: "safiya", exact: true }).waitFor();
    await page.getByText(email, { exact: false }).waitFor();
    assert.equal(
      await page
        .getByText("legacy-contact@example.invalid", { exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page.getByRole("link", { name: /dashboard/i }).count(),
      0,
    );

    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.getByLabel("Display name", { exact: true }).fill("   ");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Enter a display name between 1 and 80 characters." })
      .waitFor();
    await page
      .getByLabel("Display name", { exact: true })
      .fill("  Safiya   Rahman  ");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page
      .getByRole("status")
      .filter({ hasText: "Display name updated." })
      .waitFor();
    await page
      .getByRole("heading", { name: "Safiya Rahman", exact: true })
      .waitFor();
    assert.equal(await page.getByText("SR", { exact: true }).count(), 1);
    assert.equal(
      (await db.collection("users").doc(uid).get()).data().displayName,
      "Safiya Rahman",
    );

    await page
      .getByRole("button", { name: "Change location", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Prayer location" })
      .getByRole("button", { name: "Dubai", exact: true })
      .click();
    await page.getByText("Dubai", { exact: true }).waitFor();
    await page.getByLabel("App language", { exact: true }).selectOption("kn");
    await page
      .getByRole("heading", { name: "ಪ್ರೊಫೈಲ್", exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("alansar-app-language")),
      "kn",
    );
    await page.goto(origin + "/app/profile");
    await page
      .getByRole("heading", { name: "Safiya Rahman", exact: true })
      .waitFor();
    await page.getByText("ದುಬೈ", { exact: true }).waitFor();
    assert.equal(
      await page.getByLabel("ಆ್ಯಪ್ ಭಾಷೆ", { exact: true }).inputValue(),
      "kn",
    );
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("alansar-app-location-v1")).id,
      ),
      "geonames-292223",
    );
    const profile = (await db.collection("users").doc(uid).get()).data();
    assert.equal(profile.language, undefined);
    assert.equal(profile.location, undefined);

    const prayer = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("id") === "geonames-292223" &&
        new URL(request.url()).pathname === "/api/prayer/manual",
    );
    const hijri = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("cityId") ===
          "geonames-292223" &&
        new URL(request.url()).pathname === "/api/calendar/hijri",
    );
    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "ಮುಖಪುಟ", exact: true })
      .click();
    await Promise.all([prayer, hijri]);
    const dateCard = page.getByRole("region", { name: "ಹಿಜ್ರಿ ದಿನಾಂಕಗಳು" });
    assert.equal(
      await dateCard
        .getByRole("button", { name: /ದುಬೈ/ })
        .getAttribute("aria-pressed"),
      "true",
    );
  },
);

test(
  "floating navigation fits both languages at 360, 390 and 430px and keeps account destinations distinct",
  { timeout: 75000 },
  async (t) => {
    const email = await seed("mobile-pills");
    for (const width of [360, 390, 430]) {
      const { page } = await pageFor(t, width);
      await page.goto(origin + "/app/profile");
      await mobileLogin(page, email);
      await mobileProfile(page);
      await assertPill(page, width, "Profile");
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      const signOut = await page
        .getByRole("button", { name: "Sign out", exact: true })
        .boundingBox();
      const nav = await page.locator(".app-bottom-nav").boundingBox();
      assert.ok(
        signOut.y + signOut.height < nav.y,
        "The floating pill covers the last profile control.",
      );
      await page.getByRole("link", { name: "Submitted", exact: true }).click();
      await mobileProfile(page, "submitted");
      await assertPill(page, width, "Submitted");
      assert.equal(
        await page
          .getByRole("button", { name: "Edit profile", exact: true })
          .count(),
        0,
      );

      await page.getByLabel("Language", { exact: true }).selectOption("kn");
      await assertPill(page, width, "ಸಲ್ಲಿಸಿದವು", "kn");
      await page.getByRole("link", { name: "ಉಳಿಸಿದವು", exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/app/saved");
      await page
        .getByRole("heading", { name: "ಉಳಿಸಿದ ವಿಷಯ", exact: true })
        .waitFor();
      await assertPill(page, width, "ಉಳಿಸಿದವು", "kn");
      assert.equal(
        await page
          .getByRole("button", { name: "ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ", exact: true })
          .count(),
        0,
      );
      await page.getByRole("link", { name: "ಪ್ರೊಫೈಲ್", exact: true }).click();
      await page
        .getByRole("button", { name: "ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ", exact: true })
        .waitFor();
      await assertPill(page, width, "ಪ್ರೊಫೈಲ್", "kn");
      await page.close();
    }
  },
);

test(
  "role-specific mobile entries fit English and Kannada at every supported width",
  { timeout: 120000 },
  async (t) => {
    const superUid = "profile-role-superadmin";
    const ownId = "stage35-super-layout";
    await seedPersonalSubmission(ownId, "stage35-layout-owner", {
      status: "assigned",
      assigneeUid: superUid,
      answer_status: "draft",
      question_original_exact: longKannada,
      question_corrected_en: longEnglish,
      question_corrected_kn: longKannada,
      answer_en: editorial.answerEn,
      answer_kn: editorial.answerKn,
    });
    for (const [role, titles] of [
      ["user", { en: "Profile", kn: "ಪ್ರೊಫೈಲ್" }],
      ["ustaad", { en: "Ustaad dashboard", kn: "ಉಸ್ತಾದ್ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್" }],
      ["admin", { en: "Admin dashboard", kn: "ನಿರ್ವಾಹಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್" }],
      [
        "superadmin",
        { en: "Superadmin dashboard", kn: "ಮುಖ್ಯ ನಿರ್ವಾಹಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್" },
      ],
    ]) {
      const email = await seed(`profile-role-${role}`, role);
      for (const width of [360, 390, 430]) {
        const { page } = await pageFor(t, width);
        await page.goto(origin + "/app/staff");
        await page.waitForURL((url) => url.pathname === "/app/login");
        assert.equal(
          new URL(page.url()).searchParams.get("returnTo"),
          "/app/staff",
        );
        await mobileLogin(page, email);
        const expectedPath = role === "user" ? "/app/profile" : "/app/staff";
        await page.waitForURL((url) => url.pathname === expectedPath);
        await page
          .getByRole("heading", { name: titles.en, exact: true })
          .waitFor();
        for (const lang of ["en", "kn"]) {
          const english = lang === "en";
          const profile = english ? "Profile" : "ಪ್ರೊಫೈಲ್";
          await page.locator(".app-masthead select").selectOption(lang);
          await page
            .getByRole("heading", { name: titles[lang], exact: true })
            .waitFor();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            width,
          );
          if (role === "user") {
            await assertPill(page, width, profile, lang);
            assert.equal(await page.locator('a[href="/app/staff"]').count(), 0);
            continue;
          }
          const tab =
            role === "ustaad"
              ? english
                ? "Assignments"
                : "ವಹಿಸಿದವು"
              : english
                ? "Dashboard"
                : "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್";
          const home = english ? "Home" : "ಮುಖಪುಟ";
          await assertPill(page, width, tab, lang, [home, tab, profile]);
          assert.equal(
            await page
              .getByRole("link", {
                name: english ? "Back to Profile" : "ಪ್ರೊಫೈಲ್‌ಗೆ ಹಿಂತಿರುಗಿ",
                exact: true,
              })
              .count(),
            0,
          );
          assert.ok(
            await page.evaluate(
              () =>
                parseFloat(
                  getComputedStyle(document.documentElement)
                    .scrollPaddingBottom,
                ) >= 68,
            ),
          );
          const entries =
            role === "ustaad"
              ? ["/app/staff/assignments?bucket=awaiting"]
              : ["/app/staff/qa", "/app/staff/moon-sighting"];
          for (const href of entries) {
            const entry = page.locator(`a[href="${href}"]`);
            await entry.waitFor();
            const box = await entry.boundingBox();
            assert.ok(
              box &&
                box.height >= 44 &&
                box.x >= 0 &&
                box.x + box.width <= width,
            );
          }
          await page.getByRole("link", { name: profile, exact: true }).tap();
          await page
            .getByRole("heading", { name: profile, exact: true })
            .waitFor();
          assert.equal(
            await page
              .getByRole("link", { name: titles[lang], exact: true })
              .count(),
            0,
          );
          await assertPill(page, width, profile, lang, [home, tab, profile]);
          await page
            .locator(".app-bottom-nav")
            .getByRole("link", { name: tab, exact: true })
            .tap();
          if (role === "ustaad") {
            await page
              .getByRole("heading", {
                name: english ? "Assignments" : "ವಹಿಸಲಾದ ಪ್ರಶ್ನೆಗಳು",
                exact: true,
              })
              .waitFor();
            await page
              .getByRole("link", {
                name: english
                  ? "Back to staff dashboard"
                  : "ಸಿಬ್ಬಂದಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹಿಂತಿರುಗಿ",
                exact: true,
              })
              .tap();
          }
          await page
            .getByRole("heading", { name: titles[lang], exact: true })
            .waitFor();
          if (role === "superadmin") {
            await page.goto(origin + "/app/staff/qa/" + ownId);
            await assertPill(page, width, tab, lang, [home, tab, profile]);
            assert.equal(
              await page
                .getByLabel(english ? "Answer in Kannada" : "ಉತ್ತರ (ಕನ್ನಡ)", {
                  exact: true,
                })
                .inputValue(),
              editorial.answerKn,
            );
            const publish = page.getByRole("button", {
              name: english ? "Publish answer" : "ಉತ್ತರವನ್ನು ಪ್ರಕಟಿಸಿ",
              exact: true,
            });
            const box = await publish.boundingBox();
            assert.ok(
              box &&
                box.height >= 44 &&
                box.x >= 0 &&
                box.x + box.width <= width,
            );
            assert.equal(
              await page.evaluate(() => document.documentElement.scrollWidth),
              width,
            );
            await publish.tap();
            await page
              .getByRole("dialog")
              .getByRole("button", {
                name: english ? "Cancel" : "ರದ್ದುಮಾಡಿ",
                exact: true,
              })
              .tap();
            await page.goto(origin + "/app/staff");
            await page
              .getByRole("heading", { name: titles[lang], exact: true })
              .waitFor();
          }
        }
        await page.close();
      }
    }
  },
);

test(
  "the mobile pill follows profile revalidation, direct personal routes and session expiry",
  settings,
  async (t) => {
    const uid = "stage36-navigation-roles";
    const email = await seed(uid, "admin");
    const { page } = await pageFor(t, 390);
    await page.goto(origin + "/app/profile");
    await mobileLogin(page, email);
    await mobileProfile(page);
    await assertPill(page, 390, "Profile", "en", [
      "Home",
      "Dashboard",
      "Profile",
    ]);

    for (const path of ["/app/saved", "/app/submitted"]) {
      await page.goto(origin + path);
      await page
        .locator(".app-bottom-nav")
        .getByRole("link", { name: "Dashboard", exact: true })
        .waitFor();
      await assertPill(page, 390, "Profile", "en", [
        "Home",
        "Dashboard",
        "Profile",
      ]);
    }

    await db.collection("users").doc(uid).update({ role: "ustaad" });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "Assignments", exact: true })
      .waitFor();
    await assertPill(page, 390, "Profile", "en", [
      "Home",
      "Assignments",
      "Profile",
    ]);

    await db.collection("users").doc(uid).update({ role: "user" });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "Saved", exact: true })
      .waitFor();
    await assertPill(page, 390, "Submitted");

    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "Home", exact: true })
      .tap();
    await page.waitForURL((url) => url.pathname === "/app");
    const second = Math.floor(Date.now() / 1000) + 1;
    await delay(second * 1000 - Date.now() + 30);
    await admin.revokeRefreshTokens(uid);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page
      .locator('.app-bottom-nav a[href="/app/saved"]')
      .waitFor({ state: "detached" });
    await assertPill(page, 390, "Home", "en", ["Home", "Profile"]);
  },
);

test(
  "profile PATCH is owner-scoped and rejects privileged fields and ineligible sessions",
  settings,
  async () => {
    async function tokenFor(uid) {
      const email = await seed(uid);
      const response = await fetch(
        `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        },
      );
      assert.equal(response.status, 200);
      return (await response.json()).idToken;
    }
    const uid = "profile-api-owner";
    const token = await tokenFor(uid);
    const other = "profile-api-other";
    await seed(other);
    const profileRef = db.collection("users").doc(uid);
    async function patch(payload, idToken) {
      return fetch(origin + "/api/auth/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(idToken && { Authorization: `Bearer ${idToken}` }),
        },
        body: JSON.stringify(payload),
      });
    }
    assert.equal((await patch({ displayName: "Unauthenticated" })).status, 401);
    for (const fields of [
      { uid: other },
      { role: "admin" },
      { status: "inactive" },
      { email: "changed@example.invalid" },
      { sessionsValidAfter: 0 },
    ]) {
      assert.equal(
        (await patch({ displayName: "Denied", ...fields }, token)).status,
        400,
      );
    }
    const result = await patch({ displayName: "  ಫಾತಿಮಾ   ಅಲಿ  " }, token);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await result.json(), { displayName: "ಫಾತಿಮಾ ಅಲಿ" });
    assert.equal((await profileRef.get()).data().role, "user");
    assert.equal(
      (await db.collection("users").doc(other).get()).data().displayName,
      undefined,
    );

    const direct = await fetch(
      `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/users/${uid}?updateMask.fieldPaths=email`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fields: { email: { stringValue: "changed@example.invalid" } },
        }),
      },
    );
    assert.equal(direct.status, 403);

    await profileRef.update({ status: "inactive" });
    assert.equal((await patch({ displayName: "Inactive" }, token)).status, 403);
    await profileRef.update({
      status: "active",
      sessionsValidAfter: Math.floor(Date.now() / 1000) + 2,
    });
    assert.equal((await patch({ displayName: "Stale" }, token)).status, 401);
    const disabled = await tokenFor("profile-api-disabled");
    await admin.updateUser("profile-api-disabled", { disabled: true });
    assert.equal(
      (await patch({ displayName: "Disabled" }, disabled)).status,
      401,
    );
    assert.equal((await profileRef.get()).data().displayName, "ಫಾತಿಮಾ ಅಲಿ");
  },
);

async function signInToken(email) {
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  assert.equal(response.status, 200);
  return (await response.json()).idToken;
}

function personalRequest(path, token, method = "GET", payload) {
  return fetch(origin + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(payload && { "Content-Type": "application/json" }),
    },
    body: payload && JSON.stringify(payload),
  });
}

async function seedPersonalSubmission(id, uid, fields = {}) {
  return db
    .collection("qna_submissions")
    .doc(id)
    .set({
      userId: uid,
      workflowVersion: 2,
      createdAt: new Date("2026-01-04T12:00:00Z"),
      question_original_exact: `Submitted question ${id}`,
      status: "pending_review",
      email: "private@example.invalid",
      assigneeUid: "staff-assignment",
      answer_en: "Unpublished draft",
      revisionComment: "Internal revision note",
      ...fields,
    });
}

async function seedCatalogueQna(id, fields = {}) {
  await db
    .collection("qna_items")
    .doc(id)
    .set({
      question_en: "How can I help my neighbour?",
      question_kn: "ನೆರೆಹೊರೆಯವರಿಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?",
      answer_en: "Offer support with kindness.",
      answer_kn: "ದಯೆಯಿಂದ ನೆರವು ನೀಡಿ.",
      editor_note_en: "Internal catalogue note",
      phone: "private number",
      ...fields,
    });
}

async function seedBookmarkArticle(id, slug, fields = {}) {
  const ref = db.collection("articles").doc(id);
  await ref.set({
    slug,
    status: "published",
    category: "Hadees",
    createdAt: new Date(),
    ...fields,
  });
  await Promise.all([
    ref
      .collection("translations")
      .doc("en")
      .set({ title: "A Hadees on kindness", content: "Public article text." }),
    ref
      .collection("translations")
      .doc("kn")
      .set({ title: "ದಯೆಯ ಕುರಿತು ಹದೀಸ್", content: "ಸಾರ್ವಜನಿಕ ಲೇಖನ." }),
  ]);
  return ref;
}

async function seedBookmarkIssue(id, fields = {}) {
  const ref = db.collection("digipaper_issues").doc(id);
  await ref.set({
    title: "Public DigiPaper",
    status: "published",
    pdfUrl: "https://fixture.invalid/o/issue.pdf",
    ...fields,
  });
  return ref;
}

test(
  "personal workflow ownership holds for all four roles and only linked released answers are visible",
  settings,
  async () => {
    const endpoint = "/api/workflow/submitted";
    const roles = ["user", "ustaad", "admin", "superadmin"];
    const accounts = [];
    for (const role of roles) {
      const uid = `personal-${role}`;
      const token = await signInToken(await seed(uid, role));
      accounts.push({ uid, token });
      await seedPersonalSubmission(`${uid}-entry`, uid, {
        status: "assigned",
        isAnonymous: true,
      });
      await seedPersonalSubmission(
        `${uid}-assignment`,
        "other-question-owner",
        { assigneeUid: uid },
      );
    }
    await seedPersonalSubmission("guest-history", null, {
      email: "personal-user@example.invalid",
    });
    for (const { uid, token } of accounts) {
      const list = await personalRequest(`${endpoint}?uid=someone-else`, token);
      assert.equal(list.status, 200);
      assert.equal(list.headers.get("cache-control"), "private, no-store");
      const { submissions } = await list.json();
      assert.deepEqual(
        submissions.map((item) => item.id),
        [`${uid}-entry`],
      );
      assert.deepEqual(Object.keys(submissions[0]).sort(), [
        "createdAt",
        "id",
        "question",
        "status",
      ]);
      assert.equal(submissions[0].status, "in_progress");
      for (const foreign of [
        `${uid}-assignment`,
        "guest-history",
        accounts.find((a) => a.uid !== uid).uid + "-entry",
      ]) {
        assert.equal(
          (await personalRequest(`${endpoint}?id=${foreign}`, token)).status,
          404,
        );
      }
      const { submission } = await (
        await personalRequest(`${endpoint}?id=${uid}-entry`, token)
      ).json();
      assert.equal(submission.answer, null);
      assert.deepEqual(Object.keys(submission).sort(), [
        "answer",
        "createdAt",
        "id",
        "question",
        "status",
      ]);
    }

    const { uid, token } = accounts[0];
    await seedCatalogueQna("wq_personal-release", {
      submissionId: "personal-release",
    });
    await seedPersonalSubmission("personal-release", uid, {
      status: "answer_submitted",
      publish_state: "publishing",
      publicationId: "wq_personal-release",
      promoted_qna_id: "wq_personal-release",
    });
    const detail = async () =>
      (
        await (
          await personalRequest(
            `${endpoint}?id=personal-release&lang=kn`,
            token,
          )
        ).json()
      ).submission;
    assert.equal((await detail()).answer, null);
    await db
      .collection("qna_submissions")
      .doc("personal-release")
      .update({ status: "published" });
    assert.deepEqual((await detail()).answer, {
      text: "ದಯೆಯಿಂದ ನೆರವು ನೀಡಿ.",
      language: "kn",
    });
    await db
      .collection("qna_items")
      .doc("wq_personal-release")
      .update({ status: "inactive" });
    assert.equal((await detail()).answer, null);

    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        seedPersonalSubmission(`page-${index}`, uid),
      ),
    );
    const first = await (await personalRequest(endpoint, token)).json();
    const second = await (
      await personalRequest(`${endpoint}?cursor=${first.nextCursor}`, token)
    ).json();
    assert.equal(first.submissions.length, 20);
    assert.equal(second.submissions.length, 2);
    assert.equal(second.nextCursor, null);
    assert.equal(
      new Set([...first.submissions, ...second.submissions].map(({ id }) => id))
        .size,
      22,
    );
    assert.equal(
      (await personalRequest(`${endpoint}?cursor=invalid`, token)).status,
      400,
    );
    assert.equal((await personalRequest(endpoint)).status, 401);
  },
);

test(
  "bookmarks are account-scoped, idempotent and resolve live content visibility",
  settings,
  async () => {
    const owner = "bookmark-api-owner";
    const email = await seed(owner);
    const [token, secondSession, outsider] = await Promise.all([
      signInToken(email),
      signInToken(email),
      seed("bookmark-api-superadmin", "superadmin").then(signInToken),
    ]);
    await seedCatalogueQna("bookmark-api-qna");
    await seedCatalogueQna("wq_bookmark-draft", {
      submissionId: "bookmark-draft",
    });
    await seedPersonalSubmission("bookmark-draft", owner, {
      status: "answer_submitted",
      publish_state: "publishing",
    });
    const article = await seedBookmarkArticle(
      "bookmark-api-article",
      "bookmark-api-hadees",
    );
    const issue = await seedBookmarkIssue("bookmark-api-issue");
    await seedBookmarkIssue("bookmark-api-draft", { status: "draft" });

    const list = (actor, query = "") =>
      personalRequest("/api/bookmarks" + query, actor);
    const save = (actor, type, id) =>
      personalRequest("/api/bookmarks", actor, "PUT", { type, id });
    const remove = (actor, type, id) =>
      personalRequest(
        `/api/bookmarks?${new URLSearchParams({ type, id })}`,
        actor,
        "DELETE",
      );
    assert.equal((await list()).status, 401);
    assert.equal(
      (await save(token, "invalid", "bookmark-api-qna")).status,
      400,
    );
    assert.equal((await save(token, "qna", "other/path")).status, 400);
    assert.equal((await save(token, "qna", "wq_bookmark-draft")).status, 404);
    assert.equal(
      (await save(token, "digipaper", "bookmark-api-draft")).status,
      404,
    );
    assert.equal(
      (
        await personalRequest("/api/bookmarks", token, "PUT", {
          type: "qna",
          id: "bookmark-api-qna",
          uid: "other",
        })
      ).status,
      400,
    );
    assert.deepEqual(
      (
        await Promise.all([
          save(token, "qna", "bookmark-api-qna"),
          save(secondSession, "qna", "bookmark-api-qna"),
        ])
      ).map((res) => res.status),
      [200, 200],
    );
    assert.equal(
      (await save(token, "article", "bookmark-api-article")).status,
      200,
    );
    assert.equal(
      (await save(token, "digipaper", "bookmark-api-issue")).status,
      200,
    );
    const collection = db
      .collection("users")
      .doc(owner)
      .collection("bookmarks");
    const stored = await collection.get();
    assert.equal(stored.size, 3);
    assert.deepEqual(Object.keys(stored.docs[0].data()).sort(), [
      "contentId",
      "createdAt",
      "type",
    ]);

    const sessionItems = (await (await list(secondSession, "?lang=kn")).json())
      .items;
    assert.equal(sessionItems.length, 3);
    assert.equal(
      sessionItems.find(({ type }) => type === "article").title,
      "ದಯೆಯ ಕುರಿತು ಹದೀಸ್",
    );
    assert.equal(
      (await (await list(secondSession, "?type=article")).json()).items[0].href,
      "/app/articles/bookmark-api-hadees",
    );
    assert.deepEqual(await (await list(outsider, "?uid=" + owner)).json(), {
      items: [],
      nextCursor: null,
    });
    assert.deepEqual(
      await (await list(outsider, "?type=qna&id=bookmark-api-qna")).json(),
      { saved: false, available: true },
    );
    assert.equal(
      (await remove(outsider, "qna", "bookmark-api-qna")).status,
      200,
    );
    assert.equal((await collection.get()).size, 3);

    const directPath = `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/users/${owner}/bookmarks/${stored.docs[0].id}`;
    for (const [actor, method] of [
      [token, "GET"],
      [outsider, "GET"],
      [token, "DELETE"],
    ]) {
      const direct = await fetch(directPath, {
        method,
        headers: { Authorization: `Bearer ${actor}` },
      });
      assert.equal(direct.status, 403);
    }

    await article.update({ slug: "renamed-bookmark-article" });
    assert.equal(
      (await (await list(token, "?type=article")).json()).items[0].href,
      "/app/articles/renamed-bookmark-article",
    );
    await article
      .collection("translations")
      .doc("en")
      .update({ visibility: false });
    await article
      .collection("translations")
      .doc("kn")
      .update({ visibility: false });
    await db
      .collection("qna_items")
      .doc("bookmark-api-qna")
      .update({ status: "inactive" });
    await issue.delete();
    assert.deepEqual(await (await list(token)).json(), {
      items: [],
      nextCursor: null,
    });
    assert.equal(
      await (
        await personalRequest("/api/qna/by-id", null, "POST", {
          id: "bookmark-api-qna",
          mobile: true,
        })
      )
        .json()
        .then((data) => data.success),
      false,
    );
    assert.equal((await remove(token, "qna", "bookmark-api-qna")).status, 200);
    assert.equal((await remove(token, "qna", "bookmark-api-qna")).status, 200);
    assert.equal((await collection.get()).size, 2);

    const ownerRef = db.collection("users").doc(owner);
    await ownerRef.update({ status: "inactive" });
    assert.equal((await list(token)).status, 403);
    assert.equal(
      (await personalRequest("/api/workflow/submitted", token)).status,
      403,
    );
    await ownerRef.update({
      status: "active",
      sessionsValidAfter: Math.floor(Date.now() / 1000) + 2,
    });
    assert.equal(
      (await save(token, "article", "bookmark-api-article")).status,
      401,
    );
    assert.equal(
      (await remove(token, "article", "bookmark-api-article")).status,
      401,
    );
    assert.equal(
      (await personalRequest("/api/workflow/submitted", token)).status,
      401,
    );
    await admin.updateUser("bookmark-api-superadmin", { disabled: true });
    assert.equal((await list(outsider)).status, 401);
    assert.equal(
      (await personalRequest("/api/workflow/submitted", outsider)).status,
      401,
    );
  },
);

test(
  "whole-Surah bookmarks use distinct IDs, are idempotent and resolve alongside Ayah bookmarks",
  settings,
  async () => {
    const uid = "quran-whole-surah-bookmarks";
    const email = await seed(uid);
    const token = await signInToken(email);
    const surahId = quranSurahBookmarkId(36);
    const ayahId = "quran:036:001";
    const save = (id) => personalRequest("/api/bookmarks", token, "PUT", { type: "quran", id });
    const list = () => personalRequest("/api/bookmarks?type=quran&lang=en", token);
    const remove = (id) => personalRequest(`/api/bookmarks?${new URLSearchParams({ type: "quran", id })}`, token, "DELETE");

    assert.equal((await save(surahId)).status, 200);
    assert.equal((await save(surahId)).status, 200);
    assert.equal((await save(ayahId)).status, 200);
    assert.equal((await save("quran-surah:115")).status, 400);

    const collection = db.collection("users").doc(uid).collection("bookmarks");
    const stored = await collection.get();
    assert.equal(stored.size, 2);
    assert.equal(stored.docs.filter((document) => document.data().contentId === surahId).length, 1);
    assert.ok(stored.docs.some((document) => document.data().contentId === ayahId));

    const items = (await (await list()).json()).items;
    assert.equal(items.length, 2);
    assert.deepEqual(items.find((item) => item.id === surahId), {
      type: "quran", id: surahId, contentKind: "surah", surahNumber: 36,
      title: "Ya-Sin", href: "/app/quran/read?surah=36&ayah=1",
    });
    assert.equal(items.find((item) => item.id === ayahId)?.contentKind, "ayah");
    assert.equal(items.find((item) => item.id === ayahId)?.href, "/app/quran/read?surah=36&ayah=1");
    assert.equal((await remove(surahId)).status, 200);
    assert.deepEqual((await (await list()).json()).items.map((item) => item.id), [ayahId]);
    assert.equal((await collection.get()).size, 1);
  },
);

test(
  "whole-Surah bookmarks use distinct IDs, are idempotent and resolve alongside Ayah bookmarks",
  settings,
  async () => {
    const email = await seed("quran-whole-surah-bookmarks");
    const token = await signInToken(email);
    const surahId = quranSurahBookmarkId(36);
    const ayahId = "quran:036:001";
    const save = (id) => personalRequest("/api/bookmarks", token, "PUT", { type: "quran", id });
    const list = () => personalRequest("/api/bookmarks?type=quran&lang=en", token);
    const remove = (id) => personalRequest(`/api/bookmarks?${new URLSearchParams({ type: "quran", id })}`, token, "DELETE");

    assert.equal((await save(surahId)).status, 200);
    assert.equal((await save(surahId)).status, 200);
    assert.equal((await save(ayahId)).status, 200);
    assert.equal((await save("quran-surah:115")).status, 400);

    const collection = db.collection("users").doc("quran-whole-surah-bookmarks").collection("bookmarks");
    const stored = await collection.get();
    assert.equal(stored.size, 2);
    assert.equal(stored.docs.filter((document) => document.data().contentId === surahId).length, 1);
    assert.equal(stored.docs.some((document) => document.data().contentId === "quran:036:001" && document.data().contentId === surahId), false);

    const items = (await (await list()).json()).items;
    assert.equal(items.length, 2);
    assert.deepEqual(items.find((item) => item.id === surahId), {
      type: "quran", id: surahId, contentKind: "surah", surahNumber: 36,
      title: "Ya-Sin", href: "/app/quran/read?surah=36&ayah=1",
    });
    assert.equal(items.find((item) => item.id === ayahId)?.contentKind, "ayah");
    assert.equal(items.find((item) => item.id === ayahId)?.href, "/app/quran/read?surah=36&ayah=1");
    assert.equal((await remove(surahId)).status, 200);
    const remaining = (await (await list()).json()).items;
    assert.deepEqual(remaining.map((item) => item.id), [ayahId]);
    assert.equal((await collection.get()).size, 1);
  },
);

test(
  "mobile submission details restore sign-in and display an owner-safe released answer",
  settings,
  async (t) => {
    const uid = "mobile-history";
    const email = await seed(uid);
    const id = "mobile-history-released";
    await seedPersonalSubmission(id, uid, {
      question_original_exact: "My question about kindness",
      status: "published",
      promoted_qna_id: "wq_mobile-history-released",
    });
    await seedCatalogueQna("wq_mobile-history-released", { submissionId: id });
    const { page } = await pageFor(t, 360);
    await page.goto(origin + "/app/submitted/" + id);
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/submitted/" + id,
    );
    await mobileLogin(page, email);
    await page.getByRole("heading", { name: "Released answer" }).waitFor();
    await page
      .getByText("My question about kindness", { exact: true })
      .waitFor();
    await page
      .getByText("Offer support with kindness.", { exact: true })
      .waitFor();
    assert.equal(
      await page.getByText("Unpublished draft", { exact: true }).count(),
      0,
    );
    assert.equal(
      await page.getByText("Internal revision note", { exact: true }).count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("link", { name: "Submitted", exact: true })
        .getAttribute("aria-current"),
      "location",
    );
    await page.getByLabel("Language", { exact: true }).selectOption("kn");
    await page.getByText("ದಯೆಯಿಂದ ನೆರವು ನೀಡಿ.", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    await page
      .getByRole("link", {
        name: "ಸಲ್ಲಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
        exact: true,
      })
      .click();
    await page
      .getByRole("link", { name: /My question about kindness/ })
      .waitFor();
    await page
      .getByRole("link", { name: "ಹೊಸ ಪ್ರಶ್ನೆ ಸಲ್ಲಿಸಿ", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/app/qna/submit");
  },
);

test(
  "bookmarks from all three readers persist across browsers and navigate in the selected language",
  { timeout: 75000 },
  async (t) => {
    const email = await seed("mobile-bookmarks");
    await seedCatalogueQna("mobile-saved-qna");
    await seedBookmarkArticle("mobile-saved-article", "mobile-kindness");
    await seedBookmarkIssue("mobile-saved-issue");
    const { page } = await pageFor(t, 390);
    await page.goto(origin + "/app/qna?answer=mobile-saved-qna");
    await page.getByRole("link", { name: "Sign in to save" }).click();
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/qna?answer=mobile-saved-qna",
    );
    await mobileLogin(page, email);
    await page
      .getByRole("heading", { name: "How can I help my neighbour?" })
      .waitFor();

    const saveButton = page.getByRole("button", { name: "Save", exact: true });
    await page.route("**/api/bookmarks?*", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ status: 503, json: { error: "Fixture error" } })
        : route.fallback(),
    );
    await saveButton.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not update the bookmark." })
      .waitFor();
    assert.equal(await saveButton.getAttribute("aria-pressed"), "false");
    await page.unroute("**/api/bookmarks?*");
    await saveButton.click();
    await saveButton.filter({ hasText: "Saved" }).waitFor();
    assert.equal(await saveButton.getAttribute("aria-pressed"), "true");

    await page.goto(origin + "/app/articles/mobile-kindness");
    await page.getByRole("heading", { name: "A Hadees on kindness" }).waitFor();
    await saveButton.click();
    await saveButton.filter({ hasText: "Saved" }).waitFor();
    await page.route("**/pdfjs/web/viewer.html?*", (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>Fixture PDF</p>" }),
    );
    await page.goto(origin + "/app/digipaper/mobile-saved-issue");
    await page.getByRole("heading", { name: "Public DigiPaper" }).waitFor();
    await saveButton.click();
    await saveButton.filter({ hasText: "Saved" }).waitFor();

    const second = (await pageFor(t, 430)).page;
    await second.goto(origin + "/app/saved");
    await mobileLogin(second, email);
    await second
      .getByRole("link", { name: "Public DigiPaper", exact: true })
      .waitFor();
    assert.equal(
      await second
        .getByRole("button", { name: "Remove bookmark", exact: true })
        .count(),
      3,
    );
    await second.getByRole("button", { name: "Articles", exact: true }).click();
    await second
      .getByRole("link", { name: "A Hadees on kindness", exact: true })
      .waitFor();
    assert.equal(
      await second
        .getByRole("link", { name: "Public DigiPaper", exact: true })
        .count(),
      0,
    );
    await second.getByLabel("Language", { exact: true }).selectOption("kn");
    await second
      .getByRole("link", { name: "ದಯೆಯ ಕುರಿತು ಹದೀಸ್", exact: true })
      .click();
    await second
      .getByRole("heading", { name: "ದಯೆಯ ಕುರಿತು ಹದೀಸ್", exact: true })
      .waitFor();
    assert.equal(
      await second.evaluate(() => document.documentElement.lang),
      "kn",
    );
    assert.equal(
      await second.evaluate(() => document.documentElement.scrollWidth),
      430,
    );
    await second.getByRole("link", { name: "ಉಳಿಸಿದವು", exact: true }).click();
    await second
      .getByRole("button", { name: "ಪ್ರಶ್ನೋತ್ತರ", exact: true })
      .click();
    await second
      .getByRole("link", {
        name: "ನೆರೆಹೊರೆಯವರಿಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?",
        exact: true,
      })
      .waitFor();
    await second
      .getByRole("button", { name: "ಉಳಿಸಿದ ಪಟ್ಟಿಯಿಂದ ತೆಗೆದುಹಾಕಿ", exact: true })
      .click();
    await second
      .getByText("ಈ ವಿಭಾಗದಲ್ಲಿ ಉಳಿಸಿದ ವಿಷಯ ಲಭ್ಯವಿಲ್ಲ.", { exact: true })
      .waitFor();
    assert.equal(
      (
        await db
          .collection("users")
          .doc("mobile-bookmarks")
          .collection("bookmarks")
          .get()
      ).size,
      2,
    );
  },
);

async function waitForResetEmail(email) {
  for (let attempt = 0; attempt < 45; attempt++) {
    const links = resetEmails.get(email);
    if (links?.length) return links[0];
    await delay(100);
  }
  throw new Error("Password recovery email was not captured by the fixture.");
}

test(
  "mobile recovery uses a Firebase action code and returns to the original destination",
  settings,
  async (t) => {
    const email = await seed("mobile-password-reset");
    const earlier = await signInToken(email);
    const { page } = await pageFor(t, 360);
    await page.goto(origin + "/app/saved");
    await page
      .getByRole("link", { name: "Forgot password?", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/app/forgot-password");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/app/saved",
    );
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Enter a valid email address." })
      .waitFor();
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await checkViewport(page, 360);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page
      .getByRole("status")
      .filter({ hasText: "If an eligible account exists" })
      .waitFor();
    assert.equal(
      await page.getByRole("button", { name: /Try again in/ }).isDisabled(),
      true,
    );

    const link = await waitForResetEmail(email);
    assert.equal(new URL(link).pathname, "/app/reset-password");
    assert.equal(new URL(link).searchParams.get("returnTo"), "/app/saved");
    assert.ok(new URL(link).hash.startsWith("#code="));
    await page.goto(link);
    await page
      .getByLabel("New password", { exact: true })
      .fill("Reset-fixture-password9");
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill("Mismatch9");
    await page
      .getByRole("button", { name: "Reset password", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "The passwords do not match." })
      .waitFor();
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill("Reset-fixture-password9");
    assert.equal(new URL(page.url()).hash, "");
    await delay(1100);
    await page
      .getByRole("button", { name: "Reset password", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Your password has been reset" })
      .waitFor();
    assert.equal(
      (await personalRequest("/api/bookmarks", earlier)).status,
      401,
    );

    await page
      .getByRole("link", { name: "Back to sign in", exact: true })
      .click();
    await mobileLogin(page, email, "Reset-fixture-password9");
    await page.waitForURL((url) => url.pathname === "/app/saved");
    await page
      .getByRole("heading", { name: "Saved content", exact: true })
      .waitFor();
    await page.goto(link);
    await page
      .getByRole("alert")
      .filter({ hasText: "This reset link is invalid" })
      .waitFor();
  },
);

test(
  "recovery requests are uniform for missing, disabled and throttled accounts",
  settings,
  async () => {
    const email = await seed("uniform-recovery");
    const disabled = await seed("disabled-recovery");
    await admin.updateUser("disabled-recovery", { disabled: true });
    const missing = "unknown-recovery@example.invalid";
    const path = "/api/auth/password-recovery";
    const send = (address, extra = {}) =>
      personalRequest(path, null, "POST", { email: address, ...extra });
    assert.equal((await send("invalid")).status, 400);
    const expected = { accepted: true, retryAfterSeconds: 60 };
    const accepted = await Promise.all([
      send(email, { mobile: true, returnTo: "//evil.invalid/login" }),
      send(email),
      send(disabled),
      send(missing),
    ]);
    for (const response of accepted) {
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), expected);
    }
    const reset = new URL(await waitForResetEmail(email));
    assert.equal(reset.origin, origin);
    if (reset.pathname === "/app/reset-password")
      assert.equal(reset.searchParams.get("returnTo"), "/app/profile");
    await delay(350);
    assert.equal(resetEmails.get(email).length, 1);
    assert.equal(resetEmails.has(disabled), false);
    assert.equal(resetEmails.has(missing), false);
  },
);

test(
  "email and network hourly caps leave the recovery response unchanged",
  settings,
  async () => {
    const address = await seed("email-cap-recovery");
    const network = await seed("network-cap-recovery");
    const digest = (purpose, value) =>
      createHmac("sha256", secret).update(`${purpose}:${value}`).digest("hex");
    const refs = db.collection("password_recovery_limits");
    await refs
      .doc(digest("password-reset-email", address))
      .set({ windowAt: Date.now(), count: 5, lastSentAt: 0 });
    const networkIp = "192.0.2.24";
    await refs
      .doc(digest("password-reset-ip", networkIp))
      .set({ windowAt: Date.now(), count: 20 });
    const blockedByEmail = await personalRequest(
      "/api/auth/password-recovery",
      null,
      "POST",
      { email: address },
    );
    const blockedByIp = await fetch(origin + "/api/auth/password-recovery", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": networkIp,
      },
      body: JSON.stringify({ email: network }),
    });
    for (const response of [blockedByEmail, blockedByIp]) {
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), {
        accepted: true,
        retryAfterSeconds: 60,
      });
    }
    assert.equal(resetEmails.has(address), false);
    assert.equal(resetEmails.has(network), false);
  },
);

test(
  "Account and security screens fit English and Kannada at all supported widths",
  { timeout: 90000 },
  async (t) => {
    const email = await seed("security-layouts");
    for (const width of [360, 390, 430]) {
      const { page } = await pageFor(t, width);
      await loginForStaffPage(page, email, "/app/account-security");
      for (const lang of ["en", "kn"]) {
        const english = lang === "en";
        const profile = english ? "Profile" : "ಪ್ರೊಫೈಲ್";
        const title = english ? "Account & security" : "ಖಾತೆ ಮತ್ತು ಭದ್ರತೆ";
        const back = english
          ? "Back to Account & security"
          : "ಖಾತೆ ಮತ್ತು ಭದ್ರತೆಗೆ ಹಿಂತಿರುಗಿ";
        const deletion = english ? "Delete account" : "ಖಾತೆ ಅಳಿಸಿ";
        await page.locator(".app-masthead select").selectOption(lang);
        await page.getByRole("heading", { name: title, exact: true }).waitFor();
        await assertPill(page, width, profile, lang);

        await page
          .getByRole("link", {
            name: english ? "Manage password" : "ಪಾಸ್‌ವರ್ಡ್ ನಿರ್ವಹಿಸಿ",
            exact: true,
          })
          .tap();
        await page
          .getByRole("heading", {
            name: english ? "Forgot password?" : "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?",
            exact: true,
          })
          .waitFor();
        assert.equal(
          new URL(page.url()).searchParams.get("returnTo"),
          "/app/account-security",
        );
        await checkViewport(page, width);
        await page.getByRole("link", { name: back, exact: true }).tap();
        await page.getByRole("link", { name: deletion, exact: true }).tap();
        await page
          .getByRole("heading", { name: deletion, exact: true })
          .waitFor();
        await checkViewport(page, width);
        await assertPill(page, width, profile, lang);
        await page.getByRole("link", { name: back, exact: true }).tap();
        await page
          .getByRole("link", {
            name: english ? "Back to Profile" : "ಪ್ರೊಫೈಲ್‌ಗೆ ಹಿಂತಿರುಗಿ",
            exact: true,
          })
          .tap();
        await page
          .getByRole("heading", { name: profile, exact: true })
          .waitFor();
        assert.equal(
          await page.getByRole("link", { name: deletion, exact: true }).count(),
          0,
        );
        await page.getByRole("link", { name: title, exact: true }).tap();
        await page.getByRole("heading", { name: title, exact: true }).waitFor();
      }
      await page.close();
    }
  },
);

test(
  "website recovery also works, and Kannada recovery fits 390px and 430px",
  settings,
  async (t) => {
    const email = await seed("website-recovery");
    const { page } = await pageFor(t, 390);
    await page.goto(origin + "/login?lang=kn");
    await page
      .getByRole("link", { name: "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/forgot-password");
    await page.getByLabel("ಇಮೇಲ್ ವಿಳಾಸ", { exact: true }).fill(email);
    await checkViewport(page, 390);
    await page
      .getByRole("button", { name: "ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಕಳುಹಿಸಿ", exact: true })
      .click();
    const link = await waitForResetEmail(email);
    assert.equal(new URL(link).pathname, "/reset-password");
    assert.equal(new URL(link).searchParams.get("lang"), "kn");
    const second = (await pageFor(t, 430)).page;
    await second.goto(link);
    await second
      .getByLabel("ಹೊಸ ಪಾಸ್‌ವರ್ಡ್", { exact: true })
      .fill("Website-reset-password3");
    await second
      .getByLabel("ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢಪಡಿಸಿ", { exact: true })
      .fill("Website-reset-password3");
    await checkViewport(second, 430);
    await second
      .getByRole("button", { name: "ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ", exact: true })
      .click();
    await second
      .getByRole("status")
      .filter({ hasText: "ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಲಾಗಿದೆ" })
      .waitFor();
    await second
      .getByRole("link", { name: "ಸೈನ್ ಇನ್‌ಗೆ ಹಿಂತಿರುಗಿ", exact: true })
      .click();
    await second.waitForURL((url) => url.pathname === "/login");
  },
);

test(
  "mobile deletion requires current credentials and explicit confirmation",
  settings,
  async (t) => {
    const uid = "browser-deletion";
    const email = await seed(uid);
    const token = await signInToken(email);
    const path = "/api/auth/account-deletion";
    assert.equal(
      (await personalRequest(path, null, "POST", { confirm: "DELETE" })).status,
      401,
    );
    assert.equal(
      (
        await personalRequest(path, token, "POST", {
          confirm: "DELETE",
          uid: "other",
        })
      ).status,
      400,
    );
    assert.equal(
      (await personalRequest(path, token, "POST", { confirm: true })).status,
      400,
    );
    const staffEmail = await seed("browser-deletion-staff", "superadmin");
    const staffToken = await signInToken(staffEmail);
    assert.equal(
      (await personalRequest(path, staffToken, "POST", { confirm: "DELETE" }))
        .status,
      403,
    );
    const { page: staff } = await pageFor(t, 390);
    await loginForStaffPage(staff, staffEmail, "/app/account-security");
    await staff
      .getByRole("link", { name: "Delete account", exact: true })
      .tap();
    await staff
      .getByRole("alert")
      .filter({ hasText: "Staff accounts require manual review." })
      .waitFor();
    assert.equal(
      await staff.getByLabel("Current password", { exact: true }).count(),
      0,
    );

    const { page } = await pageFor(t, 360);
    await page.goto(origin + "/app/profile");
    await mobileLogin(page, email);
    await mobileProfile(page);
    await page.getByRole("heading", { name: "Account", exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole("link", { name: "Delete account", exact: true })
        .count(),
      0,
    );
    await page
      .getByRole("link", { name: "Account & security", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Delete account", exact: true })
      .click();
    await page
      .getByText(/Published Q&A and related records are retained/)
      .waitFor();
    const action = page.getByRole("button", {
      name: "Delete account",
      exact: true,
    });
    assert.equal(await action.isDisabled(), true);
    await page
      .getByLabel("Current password", { exact: true })
      .fill("wrong-password");
    await page
      .getByLabel("Type DELETE to confirm", { exact: true })
      .fill("DELETE");
    await checkViewport(page, 360);
    await action.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not start deletion." })
      .waitFor();
    assert.equal((await admin.getUser(uid)).disabled, false);
    await page.getByLabel("Current password", { exact: true }).fill(password);
    await action.click();
    await page
      .getByRole("status")
      .filter({ hasText: "Your account has been deleted." })
      .waitFor();
    assert.equal((await db.collection("users").doc(uid).get()).exists, false);
    assert.equal((await personalRequest("/api/bookmarks", token)).status, 401);
  },
);

test(
  "website workflow projects owner data and protects staff history and replays",
  settings,
  async () => {
    const [ownerEmail, assignedEmail, adminEmail] = await Promise.all([
      seed("audit-owner"),
      seed("audit-ustaad", "ustaad"),
      seed("audit-admin", "admin"),
    ]);
    const [owner, assigned, adminToken] = await Promise.all(
      [ownerEmail, assignedEmail, adminEmail].map(signInToken),
    );
    const questionId = "audit-question";
    const operationId = "audit-admin-operation";
    await Promise.all([
      seedPersonalSubmission(questionId, "audit-owner", {
        assigneeUid: "audit-ustaad",
        status: "assigned",
        answer_status: "draft",
      }),
      seedPersonalSubmission("audit-demoted-assignment", "another-user", {
        assigneeUid: "audit-owner",
      }),
    ]);
    await db
      .collection("qna_submissions")
      .doc(questionId)
      .collection("history")
      .doc(createHash("sha256").update(operationId).digest("hex"))
      .set({
        actorUid: "audit-admin",
        actorRole: "admin",
        event: "assigned",
        createdAt: new Date(),
        details: { assigneeUid: "audit-ustaad", reason: "Internal audit note" },
      });
    const detail = `/api/workflow?questionId=${questionId}`;
    const history = `/api/workflow?history=${questionId}`;
    const ownerResponse = await personalRequest(detail, owner);
    assert.equal(ownerResponse.status, 200);
    const { question } = await ownerResponse.json();
    assert.equal(
      question.question_original_exact,
      `Submitted question ${questionId}`,
    );
    for (const field of [
      "assigneeUid",
      "answer_en",
      "answer_status",
      "revisionComment",
      "email",
    ]) {
      assert.ok(!(field in question), field);
    }
    const list = await personalRequest(
      "/api/workflow?answerStatus=draft",
      owner,
    );
    assert.equal(list.status, 200);
    assert.deepEqual((await list.json()).questions, [question]);
    assert.equal((await personalRequest(history, owner)).status, 403);
    assert.equal(
      (
        await personalRequest(
          "/api/workflow?history=audit-demoted-assignment",
          owner,
        )
      ).status,
      403,
    );
    assert.equal((await personalRequest(history, assigned)).status, 200);
    assert.equal((await personalRequest(history, adminToken)).status, 200);
    assert.equal(
      (
        await personalRequest("/api/workflow", assigned, "POST", {
          questionId,
          operationId,
          action: "assign",
          assigneeUid: "audit-ustaad",
        })
      ).status,
      403,
    );
    const retry = await personalRequest("/api/workflow", adminToken, "POST", {
      questionId,
      operationId,
      action: "assign",
      assigneeUid: "audit-ustaad",
    });
    assert.equal(retry.status, 200);
    assert.equal((await retry.json()).replayed, true);

    const releasedId = `wq_${questionId}`;
    await seedCatalogueQna(releasedId, { submissionId: questionId });
    await db
      .collection("qna_submissions")
      .doc(questionId)
      .update({ status: "published", promoted_qna_id: releasedId });
    assert.equal(
      (await (await personalRequest(detail, owner)).json()).question.answer_en,
      "Offer support with kindness.",
    );
  },
);

test(
  "public discovery, previews and Firebase rules honor current publication visibility",
  settings,
  async () => {
    const [publicId, withdrawnId, reservedId] = [
      "audit-public-qna",
      "audit-withdrawn-qna",
      "wq_audit-reserved",
    ];
    const query = "What are the conditions of the audit fixture?";
    const shared = { keywords: ["Vows"], embedding: [1, 0] };
    await Promise.all([
      seedCatalogueQna(publicId, { ...shared, question_en: query }),
      seedCatalogueQna(withdrawnId, {
        ...shared,
        question_en: "Audit answer that will be withdrawn",
      }),
      seedCatalogueQna(reservedId, {
        ...shared,
        submissionId: "audit-reserved",
        question_en: "Private reserved question",
      }),
      seedPersonalSubmission("audit-reserved", "audit-owner", {
        status: "answer_submitted",
      }),
      seedBookmarkArticle(
        "audit-restricted-article",
        "audit-restricted-article",
        { visibility: "private" },
      ),
      seedBookmarkIssue("audit-restricted-issue", { visibility: "private" }),
      seedBookmarkIssue("audit-public-issue"),
      db
        .collection("calendar_issues")
        .doc("audit-restricted-calendar")
        .set({ status: "published", visibility: "private" }),
    ]);
    const post = (path, body) => personalRequest(path, null, "POST", body);
    const topic = async () =>
      (
        await (
          await post("/api/explore-topics", { topic: "Vows", lang: "en" })
        ).json()
      ).results.map(({ id }) => id);
    const related = async () =>
      (
        await (await personalRequest(`/api/qna/${publicId}/related`)).json()
      ).results.map(({ id }) => id);
    assert.ok((await topic()).includes(withdrawnId));
    assert.ok((await related()).includes(withdrawnId));
    assert.equal(
      (await personalRequest(`/qna/${publicId}?lang=en`)).status,
      200,
    );
    const exact = await post("/api/qa-search", {
      query,
      lang: "en",
      selectedId: publicId,
    });
    assert.equal((await exact.json()).bestMatch.id, publicId);
    await db
      .collection("qna_items")
      .doc(withdrawnId)
      .update({ visibility: "private" });
    for (const ids of [await topic(), await related()]) {
      assert.ok(!ids.includes(withdrawnId));
      assert.ok(!ids.includes(reservedId));
    }
    assert.equal(
      (await personalRequest(`/api/qna/${reservedId}/related`)).status,
      404,
    );
    const page = await personalRequest(`/qna/${reservedId}?lang=en`);
    // Next.js can stream the not-found result after it has sent a 200 status.
    const html = await page.text();
    assert.match(html, /noindex/);
    assert.doesNotMatch(html, /Private reserved question/);
    const preview = await personalRequest(
      `/qna/${reservedId}/opengraph-image/en`,
    );
    const missingPreview = await personalRequest(
      "/qna/audit-missing/opengraph-image/en",
    );
    assert.deepEqual(
      Buffer.from(await preview.arrayBuffer()),
      Buffer.from(await missingPreview.arrayBuffer()),
    );
    const sitemap = await (await personalRequest("/sitemap.xml")).text();
    assert.match(sitemap, new RegExp(publicId));
    for (const id of [
      withdrawnId,
      reservedId,
      "audit-restricted-article",
      "audit-restricted-issue",
    ]) {
      assert.ok(!sitemap.includes(id));
    }
    assert.equal(
      (
        await personalRequest(
          "/api/articles/by-slug?slug=audit-restricted-article&lang=en",
        )
      ).status,
      404,
    );
    for (const endpoint of [
      "/api/articles?lang=en",
      "/api/articles/mobile?lang=en",
      "/api/articles/related?category=Hadees",
    ]) {
      const list = await personalRequest(endpoint);
      assert.equal(list.status, 200);
      assert.ok(
        !(await list.text()).includes("audit-restricted-article"),
        endpoint,
      );
    }
    assert.equal(
      (
        await post("/api/articles/like", {
          articleId: "audit-restricted-article",
          likeId: "fixture",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await post("/api/articles/view", {
          articleId: "audit-restricted-article",
        })
      ).status,
      404,
    );
    assert.equal(
      (await personalRequest("/api/pdf/audit-restricted-issue")).status,
      404,
    );
    const reader = await personalRequest("/digipaper/audit-restricted-issue");
    const readerHtml = await reader.text();
    assert.match(readerHtml, /noindex/);
    assert.doesNotMatch(readerHtml, /file=\/api\/pdf\/audit-restricted-issue/);
    const firestoreBase = `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents`;
    assert.equal(
      (await fetch(firestoreBase + "/digipaper_issues/audit-public-issue"))
        .status,
      200,
    );
    assert.equal(
      (await fetch(firestoreBase + "/digipaper_issues/audit-restricted-issue"))
        .status,
      403,
    );
    assert.equal(
      (
        await fetch(
          firestoreBase + "/calendar_issues/audit-restricted-calendar",
        )
      ).status,
      403,
    );
    assert.equal((await post("/api/qna/csv", {})).status, 401);
    assert.equal(
      (await personalRequest("/api/qna/export-qna-pdf")).status,
      401,
    );
  },
);

const hijriAdminPath = "/api/admin/hijri-calendars";

async function staffCalendarFixture(name, day) {
  const dayMs = 86_400_000;
  // Place the fixture halfway through the current Hijri day.
  const timeZone = name === "Inland" ? "Asia/Kolkata" : "Etc/UTC";
  const offsetMs = timeZone === "Asia/Kolkata" ? 330 * 60_000 : 0;
  const boundary = new Date(Date.now() - dayMs / 2 + offsetMs).toISOString();
  const date = (offset) =>
    new Date(Date.parse(boundary) + offset * dayMs).toISOString().slice(0, 10);
  const id = "stage31-" + name.toLowerCase();
  const authorityName = "Fixture " + name + " Authority";
  await db
    .collection("hijri_calendars")
    .doc(id)
    .create({
      authorityName,
      timeZone,
      revision: 1,
      rollover: { kind: "fixed", time: boundary.slice(11, 16) },
      anchor: {
        civilDate: date(1 - day),
        hijriYear: 1448,
        hijriMonth: 12,
        source: "Stage 3.1 fixture",
      },
    });
  await db
    .collection("hijri_city_calendars")
    .doc(id)
    .create({ name: name + " City", revision: 1, calendarId: id });
  return {
    id,
    authorityName,
    timeZone,
    day29: date(29 - day),
    payload: {
      action: "confirm",
      calendarId: id,
      revision: 1,
      month: "1448-12",
    },
    earlyStart: new Date(date(30 - day)).toLocaleDateString("en-GB", {
      dateStyle: "long",
      timeZone: "UTC",
    }),
  };
}

function authorityCard(page, name) {
  return page
    .locator("section:has(> header)")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
}

async function openStaffCalendar(page, email) {
  await page.goto(origin + "/app/staff");
  await mobileLogin(page, email);
  await page.getByRole("link", { name: "Moon Sighting", exact: true }).tap();
  await page
    .getByRole("heading", { name: "Moon Sighting", exact: true })
    .waitFor();
}

test(
  "mobile staff moon sighting shares calendar authority state, confirmation and history with the website",
  settings,
  async (t) => {
    const [coastal, inland, early, day30, completed] = await Promise.all([
      staffCalendarFixture("Coastal", 29),
      staffCalendarFixture("Inland", 29),
      staffCalendarFixture("Early", 28),
      staffCalendarFixture("Day30", 30),
      staffCalendarFixture("Completed", 31),
    ]);
    const adminEmail = await seed("stage31-calendar-admin", "admin");
    const superEmail = await seed("stage31-calendar-superadmin", "superadmin");
    const [adminToken, superToken] = await Promise.all([
      signInToken(adminEmail),
      signInToken(superEmail),
    ]);
    const overview = async () => {
      const response = await personalRequest(hijriAdminPath, adminToken);
      assert.equal(response.status, 200);
      return (await response.json()).authorities;
    };
    const state = await overview();
    const forCalendar = (calendar) =>
      state.find(({ calendar: record }) => calendar.id === record.id).current;
    assert.equal(forCalendar(day30).hijriDay, 30);
    assert.equal(forCalendar(day30).month.decisionStatus, "defaulted");
    assert.equal(forCalendar(inland).reminders.day29.civilDate, inland.day29);
    assert.equal(forCalendar(completed).hijriDay, 1);
    assert.equal(forCalendar(completed).hijriMonth, 1);
    assert.equal(forCalendar(completed).hijriYear, 1449);
    assert.equal(
      (await personalRequest(hijriAdminPath, adminToken, "POST", early.payload))
        .status,
      409,
    );

    for (const width of [360, 390, 430]) {
      const { page } = await pageFor(t, width);
      await openStaffCalendar(page, width === 390 ? superEmail : adminEmail);
      const coastalCard = authorityCard(page, coastal.authorityName);
      for (const language of ["en", "kn"]) {
        const english = language === "en";
        await page.locator(".app-masthead select").selectOption(language);
        const toggle = coastalCard.getByRole("switch", {
          name: english ? "Confirm moon sighting" : "ಚಂದ್ರದರ್ಶನ ದೃಢೀಕರಿಸಿ",
        });
        await coastalCard
          .getByText(english ? "29 Dhul Hijjah 1448" : "29 ದುಲ್ ಹಿಜ್ಜಾ 1448", {
            exact: true,
          })
          .waitFor();
        await coastalCard
          .getByText(english ? "Muharram 1449" : "ಮುಹರ್ರಂ 1449", {
            exact: true,
          })
          .waitFor();
        await coastalCard
          .getByText(
            english ? "Cities · Coastal City" : "ನಗರಗಳು · Coastal City",
            { exact: true },
          )
          .waitFor();
        await coastalCard
          .getByText(
            english
              ? "Confirmation is open on day 29."
              : "29ನೇ ದಿನದ ದೃಢೀಕರಣದ ಅವಧಿ ತೆರೆದಿದೆ.",
            { exact: true },
          )
          .waitFor();
        await coastalCard
          .getByText(
            english
              ? "If no sighting is confirmed, the month automatically completes 30 days."
              : "ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗದಿದ್ದರೆ ತಿಂಗಳು ಸ್ವಯಂಚಾಲಿತವಾಗಿ 30 ದಿನಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸುತ್ತದೆ.",
            { exact: true },
          )
          .waitFor();
        const earlyCard = authorityCard(page, early.authorityName);
        assert.ok(await earlyCard.getByRole("switch").isDisabled());
        await earlyCard
          .getByText(
            english
              ? "Day 29 confirmation opens ·"
              : "29ನೇ ದಿನದ ದೃಢೀಕರಣ ಆರಂಭ ·",
            { exact: true },
          )
          .waitFor();
        await earlyCard
          .getByText(
            english
              ? "Start date if confirmed ·"
              : "ದೃಢೀಕರಿಸಿದರೆ ಆರಂಭವಾಗುವ ದಿನಾಂಕ ·",
            { exact: true },
          )
          .waitFor();
        await earlyCard
          .getByText(
            english
              ? "Start date without a sighting ·"
              : "ಚಂದ್ರದರ್ಶನವಿಲ್ಲದಿದ್ದರೆ ಆರಂಭವಾಗುವ ದಿನಾಂಕ ·",
            { exact: true },
          )
          .waitFor();
        assert.ok(
          await authorityCard(page, day30.authorityName)
            .getByRole("switch")
            .isDisabled(),
        );
        assert.equal(
          await page
            .getByRole("button", {
              name: /Calendar setup|Edit authority|Withdraw confirmation/,
            })
            .count(),
          0,
        );
        assert.equal(
          await page
            .locator(".app-bottom-nav [aria-current=location]")
            .getAttribute("href"),
          "/app/staff",
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
        );
        for (const control of [
          toggle,
          coastalCard.getByRole("button"),
          page.getByRole("link", {
            name: english
              ? "Back to staff dashboard"
              : "ಸಿಬ್ಬಂದಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹಿಂತಿರುಗಿ",
            exact: true,
          }),
        ]) {
          const box = await control.boundingBox();
          assert.ok(
            box &&
              box.height >= 44 &&
              box.width >= 44 &&
              box.x >= 0 &&
              box.x + box.width <= width,
          );
        }
        await toggle.tap();
        const dialog = page.getByRole("dialog", {
          name: english
            ? "Confirm moon sighting?"
            : "ಚಂದ್ರದರ್ಶನ ದೃಢೀಕರಿಸುವುದೇ?",
        });
        await dialog.waitFor();
        const box = await dialog.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width);
        await dialog
          .getByRole("button", { name: english ? "Cancel" : "ರದ್ದುಮಾಡಿ" })
          .tap();
      }
      await page
        .getByRole("link", { name: "ಸಿಬ್ಬಂದಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹಿಂತಿರುಗಿ" })
        .tap();
      await page
        .locator(".app-bottom-nav")
        .getByRole("link", { name: "ಪ್ರೊಫೈಲ್", exact: true })
        .tap();
      await page.waitForURL((url) => url.pathname === "/app/profile");
      await page.close();
    }

    const { page: mobile } = await pageFor(t, 390);
    await openStaffCalendar(mobile, adminEmail);
    const coastalCard = authorityCard(mobile, coastal.authorityName);
    await coastalCard.getByRole("switch").tap();
    const saveResponse = mobile.waitForResponse(
      (response) =>
        response.url().endsWith(hijriAdminPath) &&
        response.request().method() === "POST",
    );
    await mobile
      .getByRole("button", { name: "Save sighting", exact: true })
      .tap();
    assert.equal((await saveResponse).status(), 200);
    await coastalCard.getByRole("switch", { checked: true }).waitFor();
    assert.ok(await coastalCard.getByRole("switch").isDisabled());
    await coastalCard.getByText(coastal.earlyStart, { exact: true }).waitFor();
    assert.ok(
      await authorityCard(mobile, inland.authorityName)
        .getByRole("switch")
        .isEnabled(),
    );
    await coastalCard
      .getByRole("button", { name: "Confirmation history" })
      .tap();
    await coastalCard
      .getByText("Sighting confirmed · 1448-12", { exact: true })
      .waitFor();
    await mobile.locator(".app-masthead select").selectOption("kn");
    await coastalCard
      .getByText("ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗಿದೆ · 1448-12", { exact: true })
      .waitFor();
    await mobile.locator(".app-masthead select").selectOption("en");

    // Start two real requests for the second authority. Its audit and notification IDs are month-scoped.
    const confirmations = await Promise.all([
      personalRequest(hijriAdminPath, superToken, "POST", inland.payload),
      personalRequest(hijriAdminPath, superToken, "POST", inland.payload),
    ]);
    assert.deepEqual(
      confirmations.map(({ status }) => status).sort(),
      [200, 409],
    );
    for (const { id, day29, timeZone } of [coastal, inland]) {
      const authority = db.collection("hijri_calendars").doc(id);
      const sightings = await authority.collection("sightings").get();
      assert.equal(sightings.size, 1);
      const sighting = sightings.docs[0].data();
      assert.equal(sighting.day29Date, day29);
      const history = await authority.collection("history").get();
      assert.equal(history.size, 1);
      const eventId = `${id}:1448-12:confirmed`;
      assert.equal(history.docs[0].id, eventId);
      const notifications = await db
        .collection("notification_events")
        .where("subject.id", "==", `${id}:1448-12`)
        .get();
      assert.deepEqual(
        notifications.docs.map((doc) => doc.id),
        [eventId],
      );
      const event = notifications.docs[0].data();
      assert.equal(event.type, "hijri.sighting.confirmed");
      assert.equal(event.schemaVersion, 1);
      assert.equal(event.status, "pending");
      assert.equal(event.actorUid, sighting.confirmedBy);
      assert.deepEqual(event.audience, {
        roles: ["admin", "superadmin"],
        excludeUids: [sighting.confirmedBy],
      });
      assert.equal(event.scheduledAt, sighting.confirmedAt);
      assert.equal(event.payload.day29CivilDate, day29);
      assert.equal(event.payload.timeZone, timeZone);
    }
    assert.equal(
      (
        await db
          .collection("hijri_calendars")
          .doc(day30.id)
          .collection("sightings")
          .get()
      ).size,
      0,
    );

    // The same Firebase browser session can open the website manager.
    await mobile.goto(origin + "/admin/calendar");
    const websiteCard = authorityCard(mobile, coastal.authorityName);
    await websiteCard.getByRole("switch", { checked: true }).waitFor();
    await websiteCard.getByText(new RegExp(coastal.earlyStart)).waitFor();
    await websiteCard
      .getByRole("button", { name: "Confirmation history" })
      .click();
    await mobile
      .getByText("Sighting confirmed · 1448-12", { exact: true })
      .waitFor();
  },
);

test(
  "mobile calendar clears in-memory controls when calendar permission is lost",
  settings,
  async (t) => {
    const fixture = await staffCalendarFixture("Access", 29);
    for (const role of ["user", "ustaad"]) {
      const token = await signInToken(
        await seed("stage31-calendar-denied-" + role, role),
      );
      assert.equal((await personalRequest(hijriAdminPath, token)).status, 403);
      assert.equal(
        (
          await personalRequest(
            hijriAdminPath + "?history=" + fixture.id,
            token,
          )
        ).status,
        403,
      );
      assert.equal(
        (await personalRequest(hijriAdminPath, token, "POST", fixture.payload))
          .status,
        403,
      );
    }

    for (const change of ["revoked", "inactive", "demoted"]) {
      const uid = "stage31-calendar-" + change;
      const email = await seed(uid, "admin");
      const token = await signInToken(email);
      const { page } = await pageFor(t, 390);
      await openStaffCalendar(page, email);
      const card = authorityCard(page, fixture.authorityName);
      await card.getByRole("switch").waitFor();

      if (change === "revoked") {
        // Firebase cutoff comparisons use whole seconds and both tokens must predate revocation.
        const since = Math.floor(Date.now() / 1000);
        await delay((since + 1) * 1000 - Date.now() + 30);
        await admin.revokeRefreshTokens(uid);
      } else {
        await db
          .collection("users")
          .doc(uid)
          .update(
            change === "inactive" ? { status: "inactive" } : { role: "ustaad" },
          );
      }
      const expected = change === "revoked" ? 401 : 403;
      assert.equal(
        (await personalRequest(hijriAdminPath, token)).status,
        expected,
      );
      assert.equal(
        (await personalRequest(hijriAdminPath, token, "POST", fixture.payload))
          .status,
        expected,
      );
      await card.getByRole("button", { name: "Confirmation history" }).tap();
      await card.waitFor({ state: "detached" });
      if (change === "demoted")
        await page
          .getByText("This section requires an active administrator account.")
          .waitFor();
      else await page.waitForURL((url) => url.pathname === "/app/login");
      assert.equal(await page.getByRole("switch").count(), 0);
      await page.close();
    }
    assert.equal(
      (
        await db
          .collection("hijri_calendars")
          .doc(fixture.id)
          .collection("sightings")
          .get()
      ).size,
      0,
    );
  },
);

test(
  "mobile calendar shows loading, retry and empty states",
  settings,
  async (t) => {
    const email = await seed("stage31-calendar-states", "superadmin");
    const { page } = await pageFor(t, 360);
    let answer;
    const initial = new Promise((resolve) => {
      answer = resolve;
    });
    t.after(answer);
    await page.route(
      "**" + hijriAdminPath,
      async (route) => {
        await initial;
        await route.fulfill({ status: 503, json: { error: "Fixture outage" } });
      },
      { times: 1 },
    );
    await openStaffCalendar(page, email);
    await page
      .getByText("Loading calendar authorities…", { exact: true })
      .waitFor();
    answer();
    await page
      .getByRole("alert")
      .filter({ hasText: "Unable to load the calendar. Try again." })
      .waitFor();
    await page.route("**" + hijriAdminPath, (route) =>
      route.fulfill({
        json: { authorities: [], cities: [], canConfigure: true },
      }),
    );
    await page.getByRole("button", { name: "Try again", exact: true }).tap();
    await page
      .getByText("No verified calendar authorities are configured.", {
        exact: true,
      })
      .waitFor();
  },
);

const staffQaPath = "/app/staff/qa";
const staffWorkflowPath = "/api/workflow?view=staff";
const longEnglish =
  "How should a family support their neighbours with patience and kindness every day? "
    .repeat(12)
    .trim();
const longKannada =
  "ಕುಟುಂಬದವರು ತಮ್ಮ ನೆರೆಹೊರೆಯವರಿಗೆ ತಾಳ್ಮೆಯಿಂದ ಮತ್ತು ದಯೆಯಿಂದ ಪ್ರತಿದಿನ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು? "
    .repeat(12)
    .trim();
const editorial = {
  questionCorrectedEn: longEnglish,
  questionCorrectedKn: longKannada,
  answerEn: "Offer help with kindness. ".repeat(36).trim(),
  answerKn: "ದಯೆಯಿಂದ ಸಹಾಯ ಮಾಡಿ. ".repeat(36).trim(),
  answerLanguage: "kn",
};

const workflowPost = (token, body, staff = true) =>
  personalRequest(
    staff ? staffWorkflowPath : "/api/workflow",
    token,
    "POST",
    body,
  );
const workflowDetail = async (token, id) => {
  const response = await personalRequest(
    staffWorkflowPath + "&questionId=" + id,
    token,
  );
  assert.equal(response.status, 200);
  return response.json();
};

async function loginForStaffPage(page, email, path) {
  await page.goto(origin + path);
  await page.waitForURL((url) => url.pathname === "/app/login");
  assert.equal(new URL(page.url()).searchParams.get("returnTo"), path);
  await mobileLogin(page, email);
  await page.waitForURL((url) => url.pathname === path.split("?")[0]);
}

async function confirmWorkflow(page, label, statusText) {
  await page.getByRole("button", { name: label, exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: label });
  await dialog.getByRole("button", { name: "Confirm", exact: true }).tap();
  await dialog.waitFor({ state: "hidden" });
  await page.getByText("Workflow updated.", { exact: true }).waitFor();
  await page.getByText(statusText, { exact: true }).first().waitFor();
}

test(
  "CF-010 recovers approved unassigned questions with guarded transitions, history and owner tracking",
  { timeout: 100000 },
  async (t) => {
    const adminUid = "cf010-recovery-admin";
    const superUid = "cf010-recovery-super";
    const ustaadUid = "cf010-recovery-ustaad";
    const ownerUid = "cf010-recovery-owner";
    const [adminEmail, superEmail, ustaadEmail, ownerEmail] = await Promise.all([
      seed(adminUid, "admin"), seed(superUid, "superadmin"), seed(ustaadUid, "ustaad"), seed(ownerUid, "user"),
    ]);
    const [adminToken, superToken, ustaadToken, ownerToken] = await Promise.all(
      [adminEmail, superEmail, ustaadEmail, ownerEmail].map(signInToken),
    );
    const returnId = "cf010-return-existing-approved";
    const returnQuestion = "CF-010 existing approved question for recovery";
    await seedPersonalSubmission(returnId, ownerUid, {
      status: "approved", answer_status: null, assigneeUid: null,
      question_original_exact: returnQuestion, question_corrected_en: "Corrected English stays intact.",
      question_corrected_kn: "ತಿದ್ದಿದ ಕನ್ನಡ ಪಠ್ಯ ಉಳಿಯಬೇಕು.", reviewedAt: new Date(), rejectionReason: "stale note",
    });
    const detail = await workflowDetail(adminToken, returnId);
    assert.equal(detail.question.accountWorkflow, true);
    const version = detail.question.version;
    const returnAction = { action: "return-to-review", questionId: returnId, expectedVersion: version, operationId: "cf010-return-operation" };
    assert.equal((await workflowPost(null, returnAction)).status, 401);
    assert.equal((await workflowPost(ustaadToken, returnAction)).status, 403);
    assert.equal((await workflowPost(ownerToken, returnAction)).status, 403);
    assert.equal((await workflowPost(adminToken, { ...returnAction, expectedVersion: "stale-version" })).status, 409);

    const pageContext = await pageFor(t, 360);
    const { page } = pageContext;
    await loginForStaffPage(page, adminEmail, `${staffQaPath}/${returnId}`);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.getByRole("button", { name: "Return to review", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      for (const label of ["Return to review", "Reject question"]) {
        const box = await page.getByRole("button", { name: label, exact: true }).boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.height >= 44, `${label} at ${width}px: ${JSON.stringify(box)}`);
      }
      await page.screenshot({ path: `/tmp/cf010-moderation-en-${width}.png`, fullPage: true });
    }
    await page.getByLabel("Rejection reason", { exact: true }).fill("Cancel this confirmation fixture.");
    await page.getByRole("button", { name: "Reject question", exact: true }).click();
    const mobileDialog = page.getByRole("dialog", { name: "Reject question" });
    await mobileDialog.waitFor();
    await mobileDialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await mobileDialog.waitFor({ state: "hidden" });
    assert.equal((await db.collection("qna_submissions").doc(returnId).get()).data().status, "approved");
    await page.getByRole("button", { name: "Language: English", exact: true }).click();
    await page.getByRole("option", { name: "ಕನ್ನಡ", exact: true }).click();
    await page.getByRole("button", { name: "ಪರಿಶೀಲನೆಗೆ ಹಿಂತಿರುಗಿಸಿ", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.screenshot({ path: "/tmp/cf010-moderation-kn-390.png", fullPage: true });
    await page.getByRole("button", { name: "ಭಾಷೆ: ಕನ್ನಡ", exact: true }).click();
    await page.getByRole("option", { name: "English", exact: true }).click();
    const beforeEvents = (await db.collection("notification_events").where("subject.id", "==", returnId).get()).size;
    const returnRequest = page.waitForRequest((request) => request.url().includes(staffWorkflowPath)
      && request.method() === "POST" && request.postDataJSON()?.action === "return-to-review");
    await page.getByRole("button", { name: "Return to review", exact: true }).click();
    const returnPayload = (await returnRequest).postDataJSON();
    await page.getByText("Workflow updated.", { exact: true }).waitFor();
    let recovered = (await db.collection("qna_submissions").doc(returnId).get()).data();
    assert.equal(recovered.status, "pending_review");
    assert.equal(recovered.reviewedAt, undefined);
    assert.equal(recovered.rejectionReason, undefined);
    assert.equal(recovered.question_original_exact, returnQuestion);
    assert.equal(recovered.question_corrected_en, "Corrected English stays intact.");
    assert.equal(recovered.question_corrected_kn, "ತಿದ್ದಿದ ಕನ್ನಡ ಪಠ್ಯ ಉಳಿಯಬೇಕು.");
    assert.equal(recovered.answer_en, "Unpublished draft");
    const returnHistory = await db.collection("qna_submissions").doc(returnId).collection("history").get();
    assert.equal(returnHistory.docs.filter((doc) => doc.data().event === "returned_to_review").length, 1);
    assert.equal(returnHistory.docs.find((doc) => doc.data().event === "returned_to_review").data().actorUid, adminUid);
    assert.equal((await db.collection("notification_events").where("subject.id", "==", returnId).get()).size, beforeEvents);
    assert.equal((await db.collection("qna_submissions").doc(returnId).get()).id, returnId);
    let tracked = await personalRequest(`/api/workflow/submitted?id=${returnId}`, ownerToken);
    assert.equal((await tracked.json()).submission.status, "received");
    const replay = await workflowPost(adminToken, returnPayload);
    assert.equal(replay.status, 200);
    assert.equal((await db.collection("qna_submissions").doc(returnId).collection("history").get()).docs.filter((doc) => doc.data().event === "returned_to_review").length, 1);

    const rejectId = "cf010-reject-approved-question";
    const rejectQuestion = "CF-010 approved question to reject";
    await seedPersonalSubmission(rejectId, ownerUid, {
      status: "approved", answer_status: null, assigneeUid: null,
      question_original_exact: rejectQuestion, question_corrected_en: "Corrected English is preserved.",
      question_corrected_kn: "ತಿದ್ದಿದ ಕನ್ನಡ ಪಠ್ಯ ಉಳಿಯುತ್ತದೆ.",
    });
    const rejectDetail = await workflowDetail(superToken, rejectId);
    const rejectAction = { action: "reject-question", questionId: rejectId, expectedVersion: rejectDetail.question.version, operationId: "cf010-reject-operation" };
    assert.equal((await workflowPost(superToken, rejectAction)).status, 400);
    assert.equal((await workflowPost(ustaadToken, { ...rejectAction, reason: "Unauthorized." })).status, 403);
    assert.equal((await workflowPost(ownerToken, { ...rejectAction, reason: "Unauthorized." })).status, 403);
    const rejectQuestionResponse = await page.getByRole("button", { name: "Language: English", exact: true }).count();
    assert.equal(rejectQuestionResponse, 1);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(origin + "/admin/workflow");
    await page.getByRole("heading", { name: "Admin dashboard", exact: true }).waitFor();
    await page.getByRole("button", { name: "Approved / unassigned", exact: true }).click();
    const rejectCard = page.locator("article").filter({ hasText: rejectQuestion });
    await rejectCard.getByRole("button", { name: "Open", exact: true }).click();
    await page.getByLabel("Rejection reason", { exact: true }).fill("Approved in error; close this question.");
    await page.getByRole("button", { name: "Reject question", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Reject question" });
    await dialog.waitFor();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal((await db.collection("qna_submissions").doc(rejectId).get()).data().status, "approved");
    await page.getByRole("button", { name: "Reject question", exact: true }).click();
    const rejectionRequest = page.waitForRequest((request) => request.url().includes("/api/workflow")
      && request.method() === "POST" && request.postDataJSON()?.action === "reject-question");
    await page.getByRole("dialog", { name: "Reject question" }).getByRole("button", { name: "Reject question", exact: true }).click();
    const rejectionPayload = (await rejectionRequest).postDataJSON();
    await page.getByText("Saved successfully.", { exact: true }).waitFor();
    let rejected = (await db.collection("qna_submissions").doc(rejectId).get()).data();
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.rejectionReason, "Approved in error; close this question.");
    assert.equal(rejected.question_original_exact, rejectQuestion);
    assert.equal(rejected.question_corrected_en, "Corrected English is preserved.");
    assert.equal(rejected.question_corrected_kn, "ತಿದ್ದಿದ ಕನ್ನಡ ಪಠ್ಯ ಉಳಿಯುತ್ತದೆ.");
    const rejectHistory = await db.collection("qna_submissions").doc(rejectId).collection("history").get();
    assert.equal(rejectHistory.docs.filter((doc) => doc.data().event === "rejected").length, 1);
    assert.equal(rejectHistory.docs.find((doc) => doc.data().event === "rejected").data().actorUid, adminUid);
    let rejectionEvents = (await db.collection("notification_events").where("subject.id", "==", rejectId).get()).docs.map((doc) => doc.data());
    assert.equal(rejectionEvents.filter((event) => event.type === "qna.owner-update" && event.payload.variant === "rejected").length, 1);
    tracked = await personalRequest(`/api/workflow/submitted?id=${rejectId}`, ownerToken);
    assert.equal((await tracked.json()).submission.status, "closed");
    assert.equal((await workflowPost(adminToken, rejectionPayload)).status, 200);
    rejectionEvents = (await db.collection("notification_events").where("subject.id", "==", rejectId).get()).docs.map((doc) => doc.data());
    assert.equal(rejectionEvents.filter((event) => event.type === "qna.owner-update" && event.payload.variant === "rejected").length, 1);

    const anonymousId = "cf010-anonymous-rejection-email";
    await seedPersonalSubmission(anonymousId, null, { status: "approved", answer_status: null, assigneeUid: null,
      isAnonymous: true, email: "cf010-anonymous@example.invalid", deliveryPreference: "email" });
    const anonymousVersion = (await workflowDetail(adminToken, anonymousId)).question.version;
    assert.equal((await workflowPost(superToken, { action: "reject-question", questionId: anonymousId,
      expectedVersion: anonymousVersion, operationId: "cf010-anon-reject", reason: "Not suitable for publication." })).status, 200);
    assert.deepEqual(workflowEmails.get("cf010-anonymous@example.invalid"), ["Your question was not accepted"]);

    const legacyId = "cf010-legacy-approved-unassigned";
    await db.collection("qna_submissions").doc(legacyId).set({ status: "approved", question_original: "Legacy approved question", createdAt: new Date() });
    assert.equal((await workflowPost(adminToken, { action: "return-to-review", questionId: legacyId, operationId: "cf010-legacy-return" })).status, 409);
    const assignedId = "cf010-already-assigned";
    await seedPersonalSubmission(assignedId, ownerUid, { status: "approved", assigneeUid: ustaadUid });
    const assignedVersion = (await workflowDetail(adminToken, assignedId)).question.version;
    assert.equal((await workflowPost(adminToken, { action: "return-to-review", questionId: assignedId, expectedVersion: assignedVersion, operationId: "cf010-assigned-return" })).status, 409);
    const pendingId = "cf010-nonapproved-pending";
    await seedPersonalSubmission(pendingId, ownerUid, { status: "pending_review", assigneeUid: null });
    const pendingVersion = (await workflowDetail(adminToken, pendingId)).question.version;
    assert.equal((await workflowPost(adminToken, { action: "return-to-review", questionId: pendingId, expectedVersion: pendingVersion, operationId: "cf010-pending-return" })).status, 409);
    for (const action of ["return-to-review", "reject-question"]) {
      const raceId = `cf010-race-${action}`;
      await seedPersonalSubmission(raceId, ownerUid, { status: "approved", answer_status: null, assigneeUid: null });
      const raceVersion = (await workflowDetail(adminToken, raceId)).question.version;
      const recovery = workflowPost(adminToken, { action, questionId: raceId, expectedVersion: raceVersion,
        operationId: `cf010-race-${action}-recover`, ...(action === "reject-question" && { reason: "Concurrent recovery test." }) });
      const assignment = workflowPost(adminToken, { action: "assign", questionId: raceId, expectedVersion: raceVersion,
        operationId: `cf010-race-${action}-assign`, assigneeUid: ustaadUid });
      const results = await Promise.all([recovery, assignment]);
      assert.deepEqual(results.map((response) => response.status).sort(), [200, 409]);
      const raced = (await db.collection("qna_submissions").doc(raceId).get()).data();
      assert.ok(raced.status === "assigned" || raced.status === "pending_review" || raced.status === "rejected");
      assert.equal(Boolean(raced.assigneeUid), raced.status === "assigned");
      const entries = (await db.collection("qna_submissions").doc(raceId).collection("history").get()).docs;
      assert.equal(entries.length, 1);
    }
  },
);

test(
  "mobile Q&A queues restore page and scroll and fit long English and Kannada content",
  { timeout: 65000 },
  async (t) => {
    const email = await seed("stage32-layout", "admin");
    const now = Date.now();
    await Promise.all(
      Array.from({ length: 15 }, (_, index) =>
        seedPersonalSubmission(`stage32-layout-${index}`, "layout-owner", {
          status: "answer_submitted",
          answer_status: "submitted",
          question_original_exact: index % 2 ? longKannada : longEnglish,
          question_corrected_en: longEnglish,
          question_corrected_kn: longKannada,
          answer_en: editorial.answerEn,
          answer_kn: editorial.answerKn,
          createdAt: new Date(now - index * 1000),
          email: "private-layout@example.invalid",
          phone: "+919999999999",
        }),
      ),
    );
    for (const width of [360, 390, 430]) {
      const { page } = await pageFor(t, width);
      await loginForStaffPage(page, email, "/app/staff");
      await page
        .getByRole("link", { name: "Q&A Management", exact: true })
        .tap();
      await page.getByText("Answers to review", { exact: true }).waitFor();
      await page.getByLabel("Question status").selectOption("answer_submitted");
      await page.getByRole("link", { name: "Next", exact: true }).tap();
      await page.getByText("Page 2 of 2", { exact: true }).waitFor();
      assert.equal(
        await page.getByText("private-layout@example.invalid").count(),
        0,
      );
      assert.equal(await page.getByText("+919999999999").count(), 0);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      const fixtureRow = width === 390 ? 13 : 14;
      const item = page.locator(
        `a[href^="/app/staff/qa/stage32-layout-${fixtureRow}?"]`,
      );
      await item.scrollIntoViewIfNeeded();
      const y = await page.evaluate(() => scrollY);
      await item.tap();
      for (const language of ["en", "kn"]) {
        await page.locator(".app-masthead select").selectOption(language);
        const english = language === "en";
        const source = page
          .locator("section > h2 + p")
          .filter({ hasText: fixtureRow === 13 ? longKannada : longEnglish });
        await source.waitFor();
        assert.equal(
          await page
            .getByLabel(english ? "Answer in Kannada" : "ಉತ್ತರ (ಕನ್ನಡ)", {
              exact: true,
            })
            .inputValue(),
          editorial.answerKn,
        );
        assert.equal(
          await page
            .getByLabel(english ? "Answer in English" : "ಉತ್ತರ (ಇಂಗ್ಲಿಷ್)", {
              exact: true,
            })
            .inputValue(),
          editorial.answerEn,
        );
        const publish = page.getByRole("button", {
          name: english ? "Approve and publish" : "ಅನುಮೋದಿಸಿ ಪ್ರಕಟಿಸಿ",
          exact: true,
        });
        const box = await publish.boundingBox();
        assert.ok(
          box &&
            box.height >= 44 &&
            box.width >= 44 &&
            box.x + box.width <= width,
        );
        await publish.tap();
        await page
          .getByRole("dialog")
          .getByRole("button", {
            name: english ? "Cancel" : "ರದ್ದುಮಾಡಿ",
            exact: true,
          })
          .tap();
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
        );
        assert.equal(
          await page
            .locator(".app-bottom-nav [aria-current=location]")
            .getAttribute("href"),
          "/app/staff",
        );
        assert.ok(
          await page.evaluate(
            () =>
              parseFloat(
                getComputedStyle(document.documentElement).scrollPaddingBottom,
              ) >= 68,
          ),
        );
      }
      await page
        .getByRole("link", { name: "ಪ್ರಶ್ನೋತ್ತರ ನಿರ್ವಹಣೆಗೆ ಹಿಂತಿರುಗಿ" })
        .tap();
      await page.getByText("ಪುಟ 2 / 2", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("ಪ್ರಶ್ನೆಯ ಸ್ಥಿತಿ").inputValue(),
        "answer_submitted",
      );
      assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 80);
      await page.close();
    }
  },
);

test(
  "mobile Q&A actions share the website transaction, ownership, audit and notification records",
  {
    timeout: 65000,
    skip: process.env.STAGE32_WORKFLOW_FIXTURES !== "true",
  },
  async (t) => {
    const uids = ["admin", "superadmin", "first", "second", "owner"];
    const [adminEmail, superEmail, firstEmail, secondEmail, ownerEmail] =
      await Promise.all(
        uids.map((name) =>
          seed(
            "stage32-flow-" + name,
            ["first", "second"].includes(name)
              ? "ustaad"
              : name === "owner"
                ? "user"
                : name,
          ),
        ),
      );
    const [adminToken, superToken, first, second, owner] = await Promise.all(
      [adminEmail, superEmail, firstEmail, secondEmail, ownerEmail].map(
        signInToken,
      ),
    );
    const firstUid = "stage32-flow-first";
    const secondUid = "stage32-flow-second";
    await db
      .collection("users")
      .doc(firstUid)
      .update({ displayName: "First Fixture Ustaad" });
    await db
      .collection("users")
      .doc(secondUid)
      .update({ displayName: "Second Fixture Ustaad" });

    const intakeQuestion = `Stage 32 fixture submission. ${longKannada}`;
    const archiveSearch = await fetch(origin + "/api/qa-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: intakeQuestion, lang: "kn" }),
    });
    assert.equal(archiveSearch.status, 200);
    const { searchReceipt } = await archiveSearch.json();
    assert.equal(typeof searchReceipt, "string");
    const intake = await personalRequest(
      "/api/qna/user-submission",
      owner,
      "POST",
      {
        question: intakeQuestion,
        lang: "kn",
        searchReceipt,
        answersInsufficient: true,
        name: "Fixture Owner",
        requestId: "stage32-workflow-intake-request",
        deliveryPreference: "email",
      },
    );
    assert.equal(intake.status, 200);
    const { id } = await intake.json();
    assert.equal(
      (await workflowDetail(adminToken, id)).question.status,
      "pending_review",
    );
    const ref = db.collection("qna_submissions").doc(id);
    const historyRef = ref.collection("history");
    const { page } = await pageFor(t, 390);
    await loginForStaffPage(
      page,
      adminEmail,
      `${staffQaPath}/${id}?status=pending_review`,
    );
    await page
      .getByRole("heading", { name: "Question review", exact: true })
      .waitFor();
    const correctedEn = page.getByLabel("Corrected question in English", {
      exact: true,
    });
    await correctedEn.fill("");
    await page
      .getByRole("button", { name: "Approve question", exact: true })
      .tap();
    await page
      .getByRole("alert")
      .filter({ hasText: "Enter both corrected question versions." })
      .waitFor();
    await correctedEn.fill(longEnglish);
    await confirmWorkflow(page, "Approve question", "Approved");
    await page.getByLabel("Choose a contributor").selectOption(firstUid);
    await confirmWorkflow(page, "Assign question", "Assigned");
    assert.equal((await ref.get()).data().assigneeUid, firstUid);

    const website = await personalRequest(
      "/api/workflow?questionId=" + id,
      first,
    );
    assert.equal(website.status, 200);
    assert.equal((await website.json()).question.assigneeUid, firstUid);
    const active = await workflowDetail(superToken, id);
    const reassign = {
      action: "assign",
      questionId: id,
      assigneeUid: secondUid,
      expectedVersion: active.question.version,
      operationId: "stage32-shared-reassign",
    };
    const repeats = await Promise.all([
      workflowPost(superToken, reassign, false),
      workflowPost(superToken, reassign, false),
    ]);
    assert.deepEqual(
      repeats.map((response) => response.status),
      [200, 200],
    );
    assert.equal(
      (
        await workflowPost(
          first,
          { action: "submit-answer", questionId: id, ...editorial },
          false,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await workflowPost(
          second,
          { action: "publish", questionId: id, ...editorial },
          false,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await workflowPost(
          second,
          { action: "submit-answer", questionId: id, ...editorial },
          false,
        )
      ).status,
      200,
    );

    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page
      .getByText("Assigned Ustaad · Second Fixture Ustaad", { exact: true })
      .waitFor();
    await page
      .getByLabel("Reason or revision instructions")
      .fill("Please strengthen the explanation in both languages.");
    await confirmWorkflow(page, "Request revision", "Revision requested");
    const releasedId = `wq_${id}`;
    const before = await personalRequest("/api/qna/by-id", null, "POST", {
      id: releasedId,
      mobile: true,
    });
    assert.equal((await before.json()).success, false);
    assert.equal(
      (
        await workflowPost(
          second,
          { action: "submit-answer", questionId: id, ...editorial },
          false,
        )
      ).status,
      200,
    );

    const snapshot = await workflowDetail(superToken, id);
    const common = {
      questionId: id,
      expectedVersion: snapshot.question.version,
    };
    const edit = {
      ...common,
      action: "edit-submission",
      ...editorial,
      operationId: "stage32-edit-a",
    };
    const competingEdits = await Promise.all([
      workflowPost(superToken, edit),
      workflowPost(adminToken, {
        ...edit,
        operationId: "stage32-edit-b",
        answerEn: editorial.answerEn + " Revised.",
      }),
    ]);
    assert.deepEqual(
      competingEdits.map((response) => response.status).sort(),
      [200, 409],
    );

    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page
      .getByRole("button", { name: "Approve and publish", exact: true })
      .waitFor();
    await page
      .getByLabel("Answer in English", { exact: true })
      .fill("FIXTURE_EMBEDDING_FAILURE");
    assert.equal(
      await page.getByLabel("Answer in English", { exact: true }).inputValue(),
      "FIXTURE_EMBEDDING_FAILURE",
    );
    await page
      .getByRole("button", { name: "Approve and publish", exact: true })
      .tap();
    await page
      .getByRole("dialog", { name: "Approve and publish" })
      .getByRole("button", { name: "Confirm", exact: true })
      .tap();
    await page
      .getByRole("alert")
      .filter({ hasText: "Unable to complete the action." })
      .waitFor();
    assert.equal((await ref.get()).data().status, "answer_submitted");
    assert.equal(
      (await db.collection("qna_items").doc(releasedId).get()).exists,
      false,
    );

    await page
      .getByLabel("Answer in English", { exact: true })
      .fill(editorial.answerEn);
    const sent = page.waitForRequest(
      (request) =>
        request.url().includes(staffWorkflowPath) &&
        request.method() === "POST",
    );
    await confirmWorkflow(page, "Approve and publish", "Published");
    const publish = (await sent).postDataJSON();
    assert.equal((await workflowPost(adminToken, publish)).status, 200);
    assert.equal((await workflowPost(superToken, publish)).status, 403);
    assert.equal((await ref.get()).data().promoted_qna_id, releasedId);
    const released = await personalRequest("/api/qna/by-id", null, "POST", {
      id: releasedId,
      mobile: true,
      lang: "kn",
    });
    assert.equal((await released.json()).success, true);
    const search = await personalRequest("/api/qa-search", null, "POST", {
      query: longEnglish,
      selectedId: releasedId,
      lang: "en",
    });
    assert.equal((await search.json()).bestMatch.id, releasedId);
    const submitted = await personalRequest(
      "/api/workflow/submitted?id=" + id + "&lang=kn",
      owner,
    );
    assert.equal(submitted.status, 200);
    const personal = (await submitted.json()).submission;
    assert.equal(personal.status, "answered");
    assert.equal(personal.answer.text, editorial.answerKn);
    assert.equal(
      (await personalRequest("/api/workflow/submitted?id=" + id, first)).status,
      404,
    );
    await page.goto(origin + "/admin/workflow");
    const websiteCard = page
      .locator("article")
      .filter({ has: page.getByText(intakeQuestion, { exact: true }) });
    await websiteCard.getByText("Published", { exact: true }).waitFor();
    const events = (await historyRef.get()).docs.map((doc) => doc.data().event);
    for (const event of [
      "reassigned",
      "revision_requested",
      "approved_for_publication",
      "published",
    ]) {
      assert.equal(events.filter((value) => value === event).length, 1, event);
    }
    const notices = (
      await db
        .collection("notification_events")
        .where("subject.id", "==", id)
        .get()
    ).docs.map((doc) => doc.data());
    assert.deepEqual(
      notices
        .filter(({ type }) => type === "qna.answer-published")
        .map(({ audience }) => audience.uid)
        .sort(),
      ["stage32-flow-owner", secondUid].sort(),
    );
    assert.equal(
      notices.filter(
        ({ type, payload }) =>
          type === "qna.assignment" &&
          payload.variant === "reassigned" &&
          payload.expectedAssigneeUid === secondUid,
      ).length,
      1,
    );
    assert.deepEqual(workflowEmails.get(ownerEmail), [
      "Your question has been answered",
    ]);

    await seedPersonalSubmission(
      "stage32-reject-question",
      "stage32-flow-owner",
    );
    await page.goto(origin + staffQaPath + "/stage32-reject-question");
    await page.getByLabel("Rejection reason").fill("Fixture rejection reason.");
    await confirmWorkflow(page, "Reject question", "Question rejected");
    await seedPersonalSubmission(
      "stage32-reject-answer",
      "stage32-flow-owner",
      {
        status: "answer_submitted",
        answer_status: "submitted",
        assigneeUid: secondUid,
      },
    );
    await page.goto(origin + staffQaPath + "/stage32-reject-answer");
    await page
      .getByLabel("Reason or revision instructions")
      .fill("Fixture answer rejection reason.");
    await confirmWorkflow(page, "Reject answer", "Answer rejected");
    assert.ok(
      await page
        .getByRole("button", { name: "Reassign question", exact: true })
        .isDisabled(),
    );
    await page.getByLabel("Choose a contributor").selectOption(firstUid);
    await confirmWorkflow(page, "Reassign question", "Assigned");
    assert.equal(
      (await workflowDetail(superToken, "stage32-reject-answer")).question
        .assigneeUid,
      firstUid,
    );

    const concurrentId = "stage32-concurrent-publication";
    await seedPersonalSubmission(concurrentId, "stage32-flow-owner", {
      status: "answer_submitted",
      answer_status: "submitted",
      assigneeUid: secondUid,
    });
    const concurrent = await workflowDetail(adminToken, concurrentId);
    const shared = {
      action: "publish",
      questionId: concurrentId,
      expectedVersion: concurrent.question.version,
      ...editorial,
    };
    const published = await Promise.all([
      workflowPost(adminToken, {
        ...shared,
        operationId: "stage32-publish-one",
      }),
      workflowPost(superToken, {
        ...shared,
        operationId: "stage32-publish-two",
      }),
    ]);
    assert.deepEqual(
      published.map((response) => response.status).sort(),
      [200, 409],
    );
    const publishHistory = (
      await db
        .collection("qna_submissions")
        .doc(concurrentId)
        .collection("history")
        .get()
    ).docs;
    assert.equal(
      publishHistory.filter((doc) => doc.data().event === "published").length,
      1,
    );
    assert.equal(
      publishHistory.filter(
        (doc) => doc.data().event === "approved_for_publication",
      ).length,
      1,
    );

    const directId = "stage32-direct-superadmin-website";
    await seedPersonalSubmission(directId, "stage32-flow-owner", {
      status: "assigned",
      assigneeUid: "stage32-flow-superadmin",
    });
    const direct = {
      action: "submit-answer",
      questionId: directId,
      operationId: "stage32-direct-publish",
      ...editorial,
    };
    const firstDirect = await workflowPost(superToken, direct, false);
    assert.equal(firstDirect.status, 200);
    assert.equal((await firstDirect.json()).qnaId, `wq_${directId}`);
    assert.equal((await workflowPost(superToken, direct, false)).status, 200);
  },
);

test(
  "mobile Q&A endpoints and open screens deny ineligible roles and stale sessions",
  settings,
  async (t) => {
    const id = "stage32-guarded-question";
    await seedPersonalSubmission(id, "stage32-guard-owner");
    const url = staffQaPath + "/" + id;
    for (const role of ["user", "ustaad"]) {
      const email = await seed("stage32-guard-" + role, role);
      const token = await signInToken(email);
      for (const query of [
        "summary=true",
        `questionId=${id}`,
        `history=${id}`,
        "status=pending_review",
      ]) {
        assert.equal(
          (await personalRequest(staffWorkflowPath + "&" + query, token))
            .status,
          403,
        );
      }
      assert.equal(
        (
          await workflowPost(token, {
            action: "reject-question",
            questionId: id,
            reason: "Denied",
          })
        ).status,
        403,
      );
      const { page } = await pageFor(t, 360);
      await page.goto(origin + url);
      await mobileLogin(page, email);
      if (role === "user") await mobileProfile(page);
      else
        await page
          .getByText("This section requires an active administrator account.")
          .waitFor();
      await page.close();
    }
    for (const state of ["revoked", "inactive", "demoted"]) {
      const uid = "stage32-guard-" + state;
      const email = await seed(uid, "admin");
      const token = await signInToken(email);
      const { page } = await pageFor(t, 390);
      await loginForStaffPage(page, email, url);
      await page
        .getByRole("button", { name: "Approve question", exact: true })
        .waitFor();
      if (state === "revoked") {
        const since = Math.floor(Date.now() / 1000);
        await delay((since + 1) * 1000 - Date.now() + 30);
        await admin.revokeRefreshTokens(uid);
      } else {
        await db
          .collection("users")
          .doc(uid)
          .update(
            state === "inactive" ? { status: "inactive" } : { role: "ustaad" },
          );
      }
      const expected = state === "revoked" ? 401 : 403;
      assert.equal(
        (
          await workflowPost(token, {
            action: "reject-question",
            questionId: id,
            reason: "Denied",
          })
        ).status,
        expected,
      );
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page
        .getByRole("button", { name: "Approve question", exact: true })
        .waitFor({ state: "detached" });
      if (state === "demoted")
        await page
          .getByText("This section requires an active administrator account.")
          .waitFor();
      else
        await page.waitForURL(
          (destination) => destination.pathname === "/app/login",
        );
      await page.close();
    }
    const ref = db.collection("qna_submissions").doc(id);
    assert.equal((await ref.get()).data().status, "pending_review");
    assert.equal((await ref.collection("history").get()).size, 0);
  },
);

const ustaadPath = "/app/staff/assignments";
const ustaadApi = "/api/workflow?view=ustaad";

const ustaadPost = (token, payload) =>
  personalRequest(ustaadApi, token, "POST", payload);
const ustaadDetailPath = (id) => `${ustaadApi}&questionId=${id}`;

async function ustaadDetail(token, id) {
  const response = await personalRequest(ustaadDetailPath(id), token);
  assert.equal(response.status, 200);
  return (await response.json()).assignment;
}

async function submitMobileAnswer(page) {
  await page
    .getByRole("button", { name: "Submit for review", exact: true })
    .tap();
  const dialog = page.getByRole("dialog", {
    name: "Submit this answer for review?",
  });
  await dialog
    .getByRole("button", { name: "Submit for review", exact: true })
    .tap();
}

test(
  "mobile Ustaad dashboard counts and pages current assignments in English and Kannada",
  { timeout: 65000 },
  async (t) => {
    const uid = "stage33-ustaad-layout";
    const email = await seed(uid, "ustaad");
    const token = await signInToken(email);
    const now = Date.now();
    await Promise.all(
      Array.from({ length: 14 }, (_, index) =>
        seedPersonalSubmission(
          `stage33-layout-${index}`,
          "stage33-layout-owner",
          {
            status: "assigned",
            assigneeUid: uid,
            question_original_exact: index % 2 ? longKannada : longEnglish,
            question_corrected_en: longEnglish,
            question_corrected_kn: longKannada,
            answer_en: `${editorial.answerEn}\n\nEnglish second paragraph.`,
            answer_kn: `${editorial.answerKn}\n\nಕನ್ನಡದ ಇನ್ನೊಂದು ಪ್ಯಾರಾ.`,
            assignedAt: new Date(now - index * 1000),
            createdAt: new Date(now - index * 1000),
            revisionComment: "",
            ...(index % 2 ? { answer_status: null } : {}),
          },
        ),
      ),
    );
    for (const [id, status, answer_status] of [
      ["draft", "assigned", "draft"],
      ["revision", "revision_requested", "revision_requested"],
      ["rejected-answer", "rejected", "rejected"],
      ["review", "answer_submitted", "submitted"],
      ["completed", "published", "published"],
    ]) {
      await seedPersonalSubmission(`stage33-${id}`, "stage33-layout-owner", {
        assigneeUid: uid,
        status,
        answer_status,
        assignedAt: new Date(now),
      });
    }

    const summary = await personalRequest(ustaadApi + "&summary=true", token);
    assert.deepEqual((await summary.json()).counts, {
      awaiting: 14,
      drafts: 1,
      revisions: 2,
      review: 1,
      completed: 1,
    });
    const revisions = await personalRequest(
      ustaadApi + "&bucket=revisions",
      token,
    );
    assert.equal(revisions.status, 200);
    const revisionRows = (await revisions.json()).assignments;
    assert.deepEqual(revisionRows.map(({ id }) => id).sort(), [
      "stage33-rejected-answer",
      "stage33-revision",
    ]);
    assert.ok(
      revisionRows.every(
        (row) => row.hasRevision && !row.email && !row.answerEn,
      ),
    );

    for (const width of [360, 390, 430]) {
      const { page } = await pageFor(t, width);
      await loginForStaffPage(page, email, "/app/staff");
      await page
        .getByRole("link", {
          name: "14 Questions awaiting answers",
          exact: true,
        })
        .tap();
      await page.getByRole("link", { name: "Next", exact: true }).tap();
      await page.getByText("Page 2 of 2", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByText("private@example.invalid", { exact: true })
          .count(),
        0,
      );
      const index = width === 390 ? 13 : 12;
      const row = page.locator(
        `a[href^="/app/staff/assignments/stage33-layout-${index}?"]`,
      );
      await row.scrollIntoViewIfNeeded();
      const y = await page.evaluate(() => scrollY);
      await row.tap();
      for (const language of ["en", "kn"]) {
        await page.locator(".app-masthead select").selectOption(language);
        const english = language === "en";
        assert.equal(
          await page
            .getByLabel(english ? "Answer in Kannada" : "ಉತ್ತರ (ಕನ್ನಡ)", {
              exact: true,
            })
            .inputValue(),
          `${editorial.answerKn}\n\nಕನ್ನಡದ ಇನ್ನೊಂದು ಪ್ಯಾರಾ.`,
        );
        assert.equal(
          await page
            .getByLabel(english ? "Answer in English" : "ಉತ್ತರ (ಇಂಗ್ಲಿಷ್)", {
              exact: true,
            })
            .inputValue(),
          `${editorial.answerEn}\n\nEnglish second paragraph.`,
        );
        assert.ok(
          await page
            .getByLabel(english ? "Answer in English" : "ಉತ್ತರ (ಇಂಗ್ಲಿಷ್)")
            .evaluate(
              (el) => Number.parseFloat(getComputedStyle(el).fontSize) >= 16,
            ),
        );
        const submit = page.getByRole("button", {
          name: english ? "Submit for review" : "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಿ",
          exact: true,
        });
        const box = await submit.boundingBox();
        assert.ok(
          box &&
            box.height >= 44 &&
            box.width >= 44 &&
            box.x + box.width <= width,
        );
        await submit.tap();
        await page
          .getByRole("dialog")
          .getByRole("button", {
            name: english ? "Cancel" : "ರದ್ದುಮಾಡಿ",
            exact: true,
          })
          .tap();
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
        );
        assert.equal(
          await page
            .locator(".app-bottom-nav [aria-current=location]")
            .getAttribute("href"),
          "/app/staff/assignments?bucket=awaiting&page=2",
        );
        assert.ok(
          await page.evaluate(
            () =>
              parseFloat(
                getComputedStyle(document.documentElement).scrollPaddingBottom,
              ) >= 68,
          ),
        );
      }
      if (width === 390)
        await page
          .locator(".app-bottom-nav")
          .getByRole("link", { name: "ವಹಿಸಿದವು", exact: true })
          .tap();
      else
        await page
          .getByRole("link", {
            name: "ವಹಿಸಲಾದ ಪ್ರಶ್ನೆಗಳ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ",
            exact: true,
          })
          .tap();
      await page.getByText("ಪುಟ 2 / 2", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("ವಹಿಸಿದ ಪ್ರಶ್ನೆಯ ಸ್ಥಿತಿ").inputValue(),
        "awaiting",
      );
      assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 80);
      await page.close();
    }
  },
);

test(
  "mobile Ustaad drafts recover across navigation, website edits, failed submission and administrative revision",
  {
    timeout: 110000,
    skip: process.env.STAGE32_WORKFLOW_FIXTURES !== "true",
  },
  async (t) => {
    const uid = "stage33-flow-ustaad";
    const [email, actorEmail, ownerEmail] = await Promise.all([
      seed(uid, "ustaad"),
      seed("stage33-flow-admin", "admin"),
      seed("stage33-flow-owner"),
    ]);
    const [ustaad, owner] = await Promise.all(
      [email, ownerEmail].map(signInToken),
    );
    const original = `Stage 35 end-to-end fixture. ${longKannada}`;
    const { page: submitter } = await pageFor(t, 360);
    await loginForStaffPage(submitter, ownerEmail, "/app/submitted");
    await submitter.locator('a[href="/app/qna/submit"]').click();
    await submitter
      .getByRole("heading", { name: "Ask a question", exact: true })
      .waitFor();
    await submitter
      .getByPlaceholder("Type your question... to submit")
      .fill(original);
    await submitter.getByPlaceholder("Your name").fill("Fixture Submitter");
    await submitter.getByPlaceholder("Your email").fill(ownerEmail);
    const submit = submitter.getByRole("button", {
      name: "Submit your question",
      exact: true,
    });
    assert.ok(
      await submit.isEnabled(),
      "The signed-in fixture has a valid name, email and question.",
    );
    const searchResponse = submitter.waitForResponse("**/api/qa-search");
    await submit.click();
    assert.equal((await searchResponse).status(), 200);
    const noMatches = submitter.getByRole("status").filter({ hasText: "No relevant published answers were found." });
    let submitAction = submitter.getByRole("button", { name: /Submit anyway/i });
    try {
      await noMatches.waitFor({ timeout: 3000 });
      submitAction = submit;
    } catch { /* A relevant answer is displayed with a discreet submit-anyway action. */ }
    const [intake] = await Promise.all([
      submitter.waitForResponse("**/api/qna/user-submission"),
      submitAction.click(),
    ]);
    assert.equal(intake.status(), 200);
    const { id } = await intake.json();
    const retryIntake = await personalRequest(
      "/api/qna/user-submission",
      owner,
      "POST",
      intake.request().postDataJSON(),
    );
    assert.deepEqual(await retryIntake.json(), {
      success: true,
      id,
      duplicate: true,
    });
    const { page: moderator } = await pageFor(t, 390);
    await loginForStaffPage(moderator, actorEmail, `${staffQaPath}/${id}`);
    await moderator
      .getByLabel("Corrected question in English", { exact: true })
      .fill(editorial.questionCorrectedEn);
    await moderator
      .getByLabel("Corrected question in Kannada", { exact: true })
      .fill(editorial.questionCorrectedKn);
    await confirmWorkflow(moderator, "Approve question", "Approved");
    await moderator.getByLabel("Choose a contributor").selectOption(uid);
    await confirmWorkflow(moderator, "Assign question", "Assigned");

    const { page: website } = await pageFor(t, 430);
    await website.setViewportSize({ width: 1024, height: 860 });
    await website.goto(origin + "/login");
    await website.locator('input[type="email"]').fill(email);
    await website.locator('input[type="password"]').fill(password);
    await website.getByRole("button", { name: "Login", exact: true }).click();
    await website.waitForURL((url) => url.pathname === "/ustaad");
    const websiteQuestion = website
      .locator("article")
      .filter({ has: website.getByText(original, { exact: true }) });
    await websiteQuestion
      .getByRole("button", { name: "Open", exact: true })
      .click();
    const websiteEditor = website
      .locator("div.fixed")
      .filter({
        has: website.getByRole("heading", { name: "Question workflow" }),
      });
    const fromWebsite = "First English line.\n\nSecond English line.";
    await websiteEditor.locator("textarea").nth(2).fill(fromWebsite);
    await websiteEditor
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await website.getByText("Saved successfully.", { exact: true }).waitFor();

    const path = `${ustaadPath}/${id}?bucket=drafts`;
    const { page } = await pageFor(t, 390);
    await loginForStaffPage(page, email, path);
    const en = page.getByLabel("Answer in English", { exact: true });
    const kn = page.getByLabel("Answer in Kannada", { exact: true });
    assert.equal(await en.inputValue(), fromWebsite);
    assert.equal(await kn.inputValue(), "");
    await page
      .getByRole("region", { name: "Workflow history", exact: true })
      .getByText("Answer draft saved", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Submit for review", exact: true })
      .tap();
    await page
      .getByRole("alert")
      .filter({
        hasText:
          "Enter both corrected question versions and both answer versions",
      })
      .waitFor();
    await page
      .getByLabel("Original answer language", { exact: true })
      .selectOption("en");
    await page.route(
      "**/api/translate",
      (route) =>
        route.fulfill({
          status: 502,
          json: { error: "Fixture translation unavailable" },
        }),
      { times: 1 },
    );
    await page
      .getByRole("button", { name: "Translate answer", exact: true })
      .tap();
    await page
      .getByRole("alert")
      .filter({ hasText: "Translation failed." })
      .waitFor();
    assert.equal(await en.inputValue(), fromWebsite);
    assert.equal(await kn.inputValue(), "");

    const fromMobile = `${editorial.answerKn}\n\nಇನ್ನೊಂದು ಪ್ಯಾರಾ.`;
    await kn.fill(fromMobile);
    await page.route(
      "**/api/workflow?view=ustaad&",
      (route) =>
        route.fulfill({ status: 503, json: { error: "Fixture save outage" } }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Save draft", exact: true }).tap();
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not save the draft." })
      .waitFor();
    assert.equal(await kn.inputValue(), fromMobile);
    assert.equal((await ustaadDetail(ustaad, id)).answerKn, "");
    let confirmedLeave = false;
    page.once("dialog", async (dialog) => {
      assert.equal(dialog.message(), "Leave with unsaved answer changes?");
      confirmedLeave = true;
      await dialog.dismiss();
    });
    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "Assignments", exact: true })
      .tap();
    assert.equal(confirmedLeave, true);
    assert.equal(new URL(page.url()).pathname, `${ustaadPath}/${id}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .locator(".app-bottom-nav")
      .getByRole("link", { name: "Assignments", exact: true })
      .tap();
    await page
      .getByRole("link", { name: "Open assignment", exact: true })
      .tap();
    assert.equal(await kn.inputValue(), fromMobile);
    await page.getByRole("button", { name: "Save draft", exact: true }).tap();
    await page.getByText("Draft saved.", { exact: true }).waitFor();
    await website.reload();
    await websiteQuestion
      .getByRole("button", { name: "Open", exact: true })
      .click();
    assert.equal(
      await websiteEditor.locator("textarea").nth(3).inputValue(),
      fromMobile,
    );

    const unsaved = "My mobile edit.\n\nKeep both paragraphs.";
    await en.fill(unsaved);
    const savedVersion = await ustaadDetail(ustaad, id);
    const concurrent = await workflowPost(
      ustaad,
      {
        action: "save-answer",
        questionId: id,
        expectedVersion: savedVersion.version,
        ...editorial,
        answerEn: "Newer website edit.",
        answerKn: fromMobile,
      },
      false,
    );
    assert.equal(concurrent.status, 200);
    await page.getByRole("button", { name: "Save draft", exact: true }).tap();
    await page
      .getByRole("alert")
      .filter({ hasText: "The assignment changed while you were editing." })
      .waitFor();
    assert.equal(await en.inputValue(), unsaved);
    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page.getByText("Newer website edit.", { exact: true }).waitFor();
    await page
      .getByText(unsaved.replaceAll("\n\n", " "), { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Use my unsaved copy", exact: true })
      .tap();
    assert.equal(await en.inputValue(), unsaved);

    let firstSubmission;
    await page.route(
      "**/api/workflow?view=ustaad&",
      async (route) => {
        firstSubmission = route.request().postDataJSON();
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        await route.abort();
      },
      { times: 1 },
    );
    await submitMobileAnswer(page);
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not confirm submission." })
      .waitFor();
    assert.equal(await en.inputValue(), unsaved);
    const retried = page.waitForRequest(
      (request) =>
        request.url().endsWith("view=ustaad&") && request.method() === "POST",
    );
    await submitMobileAnswer(page);
    assert.equal(
      (await retried).postDataJSON().operationId,
      firstSubmission.operationId,
    );
    await page
      .getByText("Answer submitted for review.", { exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Save draft", exact: true })
        .count(),
      0,
    );
    const releasedId = `wq_${id}`;
    assert.equal(
      (
        await (
          await personalRequest("/api/qna/by-id", null, "POST", {
            id: releasedId,
            mobile: true,
          })
        ).json()
      ).success,
      false,
    );
    assert.equal(
      (
        await (
          await personalRequest("/api/workflow/submitted?id=" + id, owner)
        ).json()
      ).submission.answer,
      null,
    );

    const reason = "Please add the missing context in both languages.";
    await moderator.getByRole("button", { name: "Refresh", exact: true }).tap();
    await moderator.getByLabel("Reason or revision instructions").fill(reason);
    await confirmWorkflow(moderator, "Request revision", "Revision requested");
    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page
      .getByRole("heading", { name: "Revision instructions", exact: true })
      .waitFor();
    await page.locator("aside").getByText(reason, { exact: true }).waitFor();
    await en.fill(editorial.answerEn);
    await kn.fill(editorial.answerKn);
    await page.getByRole("button", { name: "Save draft", exact: true }).tap();
    await page.getByText("Draft saved.", { exact: true }).waitFor();
    await page
      .getByRole("heading", { name: "Revision instructions", exact: true })
      .waitFor();
    await page.locator("aside").getByText(reason, { exact: true }).waitFor();
    await submitMobileAnswer(page);
    await page
      .getByText("Answer submitted for review.", { exact: true })
      .waitFor();
    assert.equal(
      (await ustaadPost(ustaad, { action: "publish", questionId: id })).status,
      403,
    );
    assert.equal(
      (await workflowPost(ustaad, { action: "publish", questionId: id }, false))
        .status,
      409,
    );
    await moderator.getByRole("button", { name: "Refresh", exact: true }).tap();
    await confirmWorkflow(moderator, "Approve and publish", "Published");
    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page
      .getByText("This assignment is complete.", { exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Submit for review", exact: true })
        .count(),
      0,
    );
    assert.equal(
      (
        await (
          await personalRequest("/api/qna/by-id", null, "POST", {
            id: releasedId,
            mobile: true,
            lang: "kn",
          })
        ).json()
      ).answer,
      editorial.answerKn,
    );
    const personal = (
      await (
        await personalRequest(
          "/api/workflow/submitted?id=" + id + "&lang=kn",
          owner,
        )
      ).json()
    ).submission;
    assert.equal(personal.status, "answered");
    assert.equal(personal.answer.text, editorial.answerKn);
    await submitter.goto(origin + "/app/submitted");
    await submitter.locator(`a[href="/app/submitted/${id}"]`).tap();
    await submitter
      .getByRole("heading", { name: "Released answer", exact: true })
      .waitFor();
    await submitter.getByText(editorial.answerEn, { exact: true }).waitFor();
    await submitter.locator(".app-masthead select").selectOption("kn");
    await submitter.getByText(editorial.answerKn, { exact: true }).waitFor();
    const notices = (
      await db
        .collection("notification_events")
        .where("subject.id", "==", id)
        .get()
    ).docs.map((doc) => doc.data());
    assert.equal(
      notices.filter(
        ({ type, payload }) =>
          type === "qna.review" && payload.variant === "question_submitted",
      ).length,
      1,
    );
    assert.equal(
      notices.filter(
        ({ type, payload }) =>
          type === "qna.review" && payload.variant === "answer_submitted",
      ).length,
      2,
    );
    const events = (
      await db.collection("qna_submissions").doc(id).collection("history").get()
    ).docs.map((doc) => doc.data());
    assert.equal(
      events.filter(({ event }) => event === "answer_submitted").length,
      2,
    );
    assert.equal(events.filter(({ event }) => event === "published").length, 1);
  },
);

test(
  "mobile Ustaad reassignment and stale sessions protect saved work and the tab copy",
  { timeout: 65000 },
  async (t) => {
    const [adminEmail, otherEmail] = await Promise.all([
      seed("stage33-guard-admin", "admin"),
      seed("stage33-guard-other", "ustaad"),
    ]);
    const [actor, other] = await Promise.all(
      [adminEmail, otherEmail].map(signInToken),
    );
    assert.equal(
      (await personalRequest(ustaadApi + "&summary=true", actor)).status,
      403,
    );
    for (const state of ["reassigned", "revoked", "inactive", "demoted"]) {
      const uid = `stage33-guard-${state}`;
      const id = `stage33-assignment-${state}`;
      const path = `${ustaadPath}/${id}`;
      const email = await seed(uid, "ustaad");
      const token = await signInToken(email);
      await seedPersonalSubmission(id, "stage33-guard-owner", {
        assigneeUid: uid,
        assignedAt: new Date(),
        status: "assigned",
        answer_status: "draft",
        answer_en: "Previously saved",
      });
      assert.equal(
        (await personalRequest(ustaadDetailPath(id), other)).status,
        403,
      );
      assert.equal(
        (await personalRequest(ustaadApi + "&history=" + id, other)).status,
        403,
      );
      assert.equal(
        (
          await ustaadPost(other, {
            questionId: id,
            action: "save-answer",
            answerEn: "Unauthorized",
          })
        ).status,
        403,
      );
      const { page } = await pageFor(t, 390);
      await loginForStaffPage(page, email, path);
      const editor = page.getByLabel("Answer in English", { exact: true });
      await editor.fill("Private unsaved edits");
      if (state === "reassigned") {
        assert.equal(
          (
            await workflowPost(actor, {
              action: "assign",
              questionId: id,
              assigneeUid: "stage33-guard-other",
            })
          ).status,
          200,
        );
      } else if (state === "revoked") {
        const second = Math.floor(Date.now() / 1000);
        await delay((second + 1) * 1000 - Date.now() + 30);
        await admin.revokeRefreshTokens(uid);
      } else {
        await db
          .collection("users")
          .doc(uid)
          .update(
            state === "inactive" ? { status: "inactive" } : { role: "user" },
          );
      }
      const expected = state === "revoked" ? 401 : 403;
      assert.equal(
        (await personalRequest(ustaadDetailPath(id), token)).status,
        expected,
      );
      assert.equal(
        (await personalRequest(ustaadApi + "&history=" + id, token)).status,
        expected,
      );
      assert.equal(
        (
          await ustaadPost(token, {
            questionId: id,
            action: "save-answer",
            answerEn: "Must not write",
          })
        ).status,
        expected,
      );
      await page.getByRole("button", { name: "Save draft", exact: true }).tap();
      await editor.waitFor({ state: "detached" });
      assert.equal(
        (await db.collection("qna_submissions").doc(id).get()).data().answer_en,
        "Previously saved",
      );
      if (state === "reassigned") {
        await page
          .getByRole("alert")
          .filter({ hasText: "no longer assigned to you" })
          .waitFor();
        assert.equal(
          (await ustaadDetail(other, id)).answerEn,
          "Previously saved",
        );
      }
      if (state === "revoked") {
        await page.waitForURL((url) => url.pathname === "/app/login");
        await mobileLogin(page, email);
        await page.waitForURL((url) => url.pathname === path);
        assert.equal(await editor.inputValue(), "Private unsaved edits");
        await page
          .getByRole("button", { name: "Save draft", exact: true })
          .tap();
        await page.getByText("Draft saved.", { exact: true }).waitFor();
      }
      await page.close();
    }
  },
);

test(
  "mobile Superadmin uses the shared dashboard and publishes a self-assigned bilingual answer",
  {
    timeout: 65000,
    skip: process.env.STAGE32_WORKFLOW_FIXTURES !== "true",
  },
  async (t) => {
    const uid = "stage34-mobile-super";
    const ownerUid = "stage34-mobile-owner";
    const id = "stage34-mobile-answer";
    const email = await seed(uid, "superadmin");
    const [token, owner] = await Promise.all([
      signInToken(email),
      seed(ownerUid).then(signInToken),
    ]);
    await seedPersonalSubmission(id, ownerUid, {
      assigneeUid: null,
      answer_en: "",
      deliveryPreference: "none",
      createdAt: new Date(),
    });
    const { page } = await pageFor(t, 360);
    await loginForStaffPage(page, email, "/app/staff");
    await page
      .getByRole("heading", { name: "Superadmin dashboard", exact: true })
      .waitFor();
    await page
      .getByRole("link", { name: "Moon Sighting", exact: true })
      .waitFor();
    await page
      .getByText("Advanced administration is available on the website.")
      .waitFor();
    await page.locator(".app-masthead select").selectOption("kn");
    await page
      .getByRole("heading", {
        name: "ಮುಖ್ಯ ನಿರ್ವಾಹಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
        exact: true,
      })
      .waitFor();
    await page
      .getByText("ಹೆಚ್ಚುವರಿ ಆಡಳಿತ ಕಾರ್ಯಗಳು ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಲಭ್ಯವಿವೆ.")
      .waitFor();
    await page.locator(".app-masthead select").selectOption("en");
    await page.getByRole("link", { name: "Q&A Management", exact: true }).tap();
    await page.locator(`a[href^="${staffQaPath}/${id}"]`).tap();
    await page
      .getByLabel("Corrected question in English", { exact: true })
      .fill(editorial.questionCorrectedEn);
    await page
      .getByLabel("Corrected question in Kannada", { exact: true })
      .fill(editorial.questionCorrectedKn);
    await confirmWorkflow(page, "Approve question", "Approved");
    const picker = page.getByLabel("Choose a contributor");
    assert.equal(
      await picker.locator(`option[value="${uid}"]`).textContent(),
      "You",
    );
    await picker.selectOption(uid);
    await confirmWorkflow(page, "Assign question", "Assigned");
    await page.getByText("Assigned to you", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Publish answer", exact: true })
      .tap();
    await page
      .getByRole("alert")
      .filter({
        hasText:
          "Enter both corrected question versions and both answer versions",
      })
      .waitFor();

    await page
      .getByLabel("Answer in English", { exact: true })
      .fill(editorial.answerEn);
    await page
      .getByLabel("Answer in Kannada", { exact: true })
      .fill(editorial.answerKn);
    await page
      .getByLabel("Original answer language", { exact: true })
      .selectOption("kn");
    await page.getByRole("button", { name: "Save draft", exact: true }).tap();
    await page.getByText("Draft saved.", { exact: true }).waitFor();
    const ref = db.collection("qna_submissions").doc(id);
    assert.equal((await ref.get()).data().answer_status, "draft");
    assert.equal(
      (await db.collection("qna_items").doc(`wq_${id}`).get()).exists,
      false,
    );
    const publicAnswer = () =>
      personalRequest("/api/qna/by-id", null, "POST", { id: `wq_${id}` }).then(
        (response) => response.json(),
      );
    assert.equal((await publicAnswer()).success, false);
    await page.locator(".app-masthead select").selectOption("kn");
    const publishKn = page.getByRole("button", {
      name: "ಉತ್ತರವನ್ನು ಪ್ರಕಟಿಸಿ",
      exact: true,
    });
    const box = await publishKn.boundingBox();
    assert.ok(box && box.height >= 44 && box.x + box.width <= 360);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    await publishKn.tap();
    await page
      .getByRole("dialog", { name: "ಈ ಉತ್ತರವನ್ನು ಪ್ರಕಟಿಸುವುದೇ?" })
      .getByRole("button", { name: "ರದ್ದುಮಾಡಿ" })
      .tap();
    const { question } = await workflowDetail(token, id);
    assert.equal(question.status, "assigned");
    await page.locator(".app-masthead select").selectOption("en");
    const attempts = [];
    await page.route(
      (url) =>
        url.pathname === "/api/workflow" &&
        url.searchParams.get("view") === "staff",
      async (route) => {
        const request = route.request();
        if (
          request.method() !== "POST" ||
          request.postDataJSON().action !== "submit-answer"
        )
          return route.continue();
        attempts.push(request.postDataJSON().operationId);
        if (attempts.length > 1) return route.continue();
        const committed = await route.fetch();
        assert.equal(committed.status(), 200);
        return route.fulfill({
          status: 503,
          json: { error: "Fixture lost the publication response" },
        });
      },
    );
    const confirmPublication = async () => {
      await page
        .getByRole("button", { name: "Publish answer", exact: true })
        .tap();
      await page
        .getByRole("dialog", { name: "Publish this answer?" })
        .getByRole("button", { name: "Publish answer" })
        .tap();
    };
    await confirmPublication();
    await page
      .getByRole("alert")
      .filter({ hasText: "Unable to complete the action." })
      .waitFor();
    await confirmPublication();
    await page.getByRole("link", { name: "View published answer" }).waitFor();
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0], attempts[1]);
    await page
      .getByText("Superadmin submitted answer for publication", { exact: true })
      .waitFor();
    const audits = (await ref.collection("history").get()).docs.map((doc) =>
      doc.data(),
    );
    assert.deepEqual(audits.map(({ event }) => event).sort(), [
      "answer_draft_saved",
      "approved",
      "assigned",
      "published",
      "superadmin_answer_submitted_for_direct_publish",
    ]);
    assert.ok(
      audits.every(
        ({ actorUid, actorRole }) =>
          actorUid === uid && actorRole === "superadmin",
      ),
    );
    assert.equal((await ref.get()).data().promoted_qna_id, `wq_${id}`);
    assert.equal((await publicAnswer()).success, true);
    const ownerView = await personalRequest(
      `/api/workflow?questionId=${id}`,
      owner,
    );
    assert.equal(
      (await ownerView.json()).question.answer_kn,
      editorial.answerKn,
    );
    assert.equal(
      (await db.collection("qna_items").doc(`wq_${id}`).get()).data()
        .lang_original,
      "kn",
    );
  },
);

test(
  "Superadmin mobile publication is assignment-scoped, rejects stale edits and protects concurrent retries",
  {
    timeout: 65000,
    skip: process.env.STAGE32_WORKFLOW_FIXTURES !== "true",
  },
  async (t) => {
    const uid = "stage34-race-super";
    const id = "stage34-race-answer";
    const ownerUid = "stage34-race-owner";
    const [email, otherEmail, adminEmail, ustaadEmail, ownerEmail] =
      await Promise.all([
        seed(uid, "superadmin"),
        seed("stage34-race-other", "superadmin"),
        seed("stage34-race-admin", "admin"),
        seed("stage34-race-ustaad", "ustaad"),
        seed(ownerUid),
      ]);
    const [actor, other, adminActor, ustaad, owner] = await Promise.all(
      [email, otherEmail, adminEmail, ustaadEmail, ownerEmail].map(signInToken),
    );
    const ref = db.collection("qna_submissions").doc(id);
    await seedPersonalSubmission(id, ownerUid, {
      status: "approved",
      assigneeUid: null,
      deliveryPreference: "none",
    });
    const assign = { action: "assign", questionId: id, assigneeUid: uid };
    assert.equal(
      (
        await workflowPost(adminActor, {
          ...assign,
          assigneeUid: "stage34-race-admin",
        })
      ).status,
      400,
    );
    assert.equal((await workflowPost(other, assign)).status, 400);
    assert.equal((await workflowPost(actor, assign)).status, 200);
    const answer = { action: "submit-answer", questionId: id, ...editorial };
    for (const unauthorized of [other, adminActor, ustaad, owner]) {
      assert.equal((await workflowPost(unauthorized, answer)).status, 403);
    }
    assert.equal((await ustaadPost(actor, answer)).status, 403);
    assert.equal(
      (await workflowPost(actor, { ...answer, answerKn: " " })).status,
      400,
    );
    for (const action of [
      "create-ustaad",
      "account-role",
      "account-status",
      "account-retry-session",
    ]) {
      assert.equal((await workflowPost(actor, { action })).status, 400);
    }
    const failure = "FIXTURE_EMBEDDING_FAILURE";
    const [first, second] = [1, 2].map((index) => ({
      ...answer,
      operationId: `stage34-failed-${index}`,
      answerEn: `${failure} ${index}`,
    }));
    assert.equal((await workflowPost(actor, first)).status, 500);
    assert.equal((await workflowPost(actor, second)).status, 500);
    assert.equal((await workflowPost(actor, first)).status, 409);
    assert.equal((await ref.get()).data().answer_en, second.answerEn);
    assert.equal(
      (await db.collection("qna_items").doc(`wq_${id}`).get()).exists,
      false,
    );
    const {
      question: { version },
    } = await workflowDetail(actor, id);
    const entries = [1, 2].map((index) => ({
      ...answer,
      expectedVersion: version,
      operationId: `stage34-winner-${index}`,
      answerEn: `Public version ${index}`,
    }));
    const results = await Promise.all(
      entries.map((entry) => workflowPost(actor, entry)),
    );
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    const winner =
      entries[results.findIndex((result) => result.status === 200)];
    assert.equal((await workflowPost(actor, winner)).status, 200);
    assert.equal((await workflowPost(actor, second)).status, 409);
    const catalogue = await db
      .collection("qna_items")
      .where("submissionId", "==", id)
      .get();
    assert.equal(catalogue.size, 1);
    assert.equal(catalogue.docs[0].data().answer_en, winner.answerEn);
    const audits = (await ref.collection("history").get()).docs.map((doc) =>
      doc.data(),
    );
    assert.deepEqual(
      audits
        .filter(({ event }) => event === "published")
        .map(({ eventId }) => eventId),
      [`${winner.operationId}:publish`],
    );
    assert.equal(
      audits.filter(
        ({ event, eventId }) =>
          event === "superadmin_answer_submitted_for_direct_publish" &&
          eventId === winner.operationId,
      ).length,
      1,
    );
    const notices = await db
      .collection("notification_events")
      .where("subject.id", "==", id)
      .get();
    assert.deepEqual(
      notices.docs
        .map((doc) => doc.data())
        .filter(({ type }) => type === "qna.answer-published")
        .map(({ audience }) => audience.uid)
        .sort(),
      [ownerUid, uid],
    );

    const staleId = "stage34-stale-super";
    const staleRef = db.collection("qna_submissions").doc(staleId);
    await seedPersonalSubmission(staleId, ownerUid, {
      status: "revision_requested",
      assigneeUid: uid,
      deliveryPreference: "none",
    });
    const { page } = await pageFor(t, 390);
    await loginForStaffPage(page, email, `${staffQaPath}/${staleId}`);
    await page
      .getByRole("button", { name: "Save answer edits", exact: true })
      .waitFor();
    await page
      .getByLabel("Answer in English", { exact: true })
      .fill("Private tab edit");
    const stale = {
      ...answer,
      questionId: staleId,
      expectedVersion: (await workflowDetail(actor, staleId)).question.version,
    };
    assert.equal(
      (
        await workflowPost(adminActor, {
          ...stale,
          action: "assign",
          assigneeUid: "stage34-race-ustaad",
        })
      ).status,
      200,
    );
    assert.equal((await workflowPost(actor, stale)).status, 403);
    assert.notEqual(
      (await staleRef.get()).data().answer_en,
      "Private tab edit",
    );
    await page.getByRole("button", { name: "Refresh", exact: true }).tap();
    await page
      .getByRole("button", { name: "Publish answer", exact: true })
      .waitFor({ state: "detached" });
    await page.getByLabel("Choose a contributor").selectOption(uid);
    await confirmWorkflow(page, "Reassign question", "Assigned");
    await page.getByText("Private tab edit", { exact: true }).waitFor();
    const secondBoundary = Math.floor(Date.now() / 1000) + 1;
    await delay(secondBoundary * 1000 - Date.now() + 30);
    await admin.revokeRefreshTokens(uid);
    assert.equal(
      (await workflowPost(actor, { ...answer, questionId: staleId })).status,
      401,
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForURL((url) => url.pathname === "/app/login");
    assert.equal((await staleRef.collection("history").get()).size, 2);
  },
);

test(
  "each mobile staff module enforces its role at the route and API",
  { timeout: 65000 },
  async (t) => {
    const id = "stage35-permissions-question";
    const uid = (role) => `stage35-permissions-${role}`;
    await seedPersonalSubmission(id, uid("user"), {
      status: "assigned",
      assigneeUid: uid("ustaad"),
    });
    const calendar = await staffCalendarFixture("Permissions", 29);
    const modules = [
      {
        paths: ["/app/staff/qa", `/app/staff/qa/${id}`],
        endpoint: staffWorkflowPath + "&questionId=" + id,
        roles: ["admin", "superadmin"],
        denied: "This section requires an active administrator account.",
      },
      {
        paths: ["/app/staff/assignments", `/app/staff/assignments/${id}`],
        endpoint: ustaadDetailPath(id),
        roles: ["ustaad"],
        denied: "This section requires an active Ustaad account.",
      },
      {
        paths: ["/app/staff/moon-sighting"],
        endpoint: hijriAdminPath + "?history=" + calendar.id,
        roles: ["admin", "superadmin"],
        denied: "This section requires an active administrator account.",
      },
    ];
    for (const { endpoint } of modules)
      assert.equal((await personalRequest(endpoint)).status, 401);

    for (const role of ["user", "ustaad", "admin", "superadmin"]) {
      const email = await seed(uid(role), role);
      const token = await signInToken(email);
      const { page } = await pageFor(t, 390);
      await page.goto(origin + "/app/profile");
      await mobileLogin(page, email);
      await mobileProfile(page);
      for (const { paths, endpoint, roles, denied } of modules) {
        const allowed = roles.includes(role);
        assert.equal(
          (await personalRequest(endpoint, token)).status,
          allowed ? 200 : 403,
        );
        if (allowed) continue;
        for (const path of paths) {
          await page.goto(origin + path);
          if (role === "user") await mobileProfile(page);
          else await page.getByText(denied, { exact: true }).waitFor();
        }
      }
      if (role === "admin") {
        const denied = await personalRequest(hijriAdminPath, token, "POST", {
          action: "configure",
          calendarId: calendar.id,
        });
        assert.equal(denied.status, 403);
      }
      await page.close();
    }
  },
);

test(
  "mobile notification inbox filters, counts, opens safe destinations and stores localized preferences",
  { timeout: 90000 },
  async (t) => {
    const email = await seed("stage42-mobile-owner");
    const uid = "stage42-mobile-owner";
    const notices = db.collection("notifications");
    await Promise.all([
      notices
        .doc("stage42-mobile-account")
        .set({
          recipientUid: uid,
          type: "account.update",
          read: false,
          createdAt: new Date(),
        }),
      notices.doc("stage42-mobile-qna").set({
        recipientUid: uid,
        type: "question_approved",
        read: false,
        createdAt: new Date(Date.now() - 86400000),
        title: "Fixture private preview",
        body: "private@example.invalid",
        destination: "https://example.invalid",
      }),
      notices
        .doc("stage42-mobile-staff")
        .set({
          recipientUid: uid,
          type: "question_pending",
          read: false,
          createdAt: new Date(),
        }),
    ]);
    const { page } = await pageFor(t, 360);
    await page.goto(origin + "/app");
    assert.equal(
      await page.locator('header a[href="/app/notifications"]').count(),
      0,
    );
    await loginForStaffPage(page, email, "/app/notifications?filter=unread");
    await page.reload({ waitUntil: "domcontentloaded" });
    const bell = page.locator('header a[href="/app/notifications"]');
    await page.getByRole("link", { name: "Notifications, 2 unread" }).waitFor();
    assert.equal(await bell.getAttribute("aria-current"), "page");
    await page
      .getByRole("heading", { name: "Notifications", exact: true })
      .waitFor();
    await page
      .getByRole("heading", { name: "Yesterday", exact: true })
      .waitFor();
    const unreadRow = page.getByText("Question approved", { exact: true }).locator("xpath=ancestor::li");
    assert.equal(await unreadRow.locator("svg.lucide-chevron-right").count(), 0);
    const unreadDot = unreadRow.locator('span[class~="size-2.5"]');
    const unreadDotStyle = await unreadDot.evaluate((node) => {
      const bounds = node.getBoundingClientRect();
      return { color: getComputedStyle(node).backgroundColor, width: bounds.width, height: bounds.height,
        slot: node.parentElement.getBoundingClientRect().toJSON() };
    });
    assert.equal(unreadDotStyle.width, 10);
    assert.equal(unreadDotStyle.height, 10);
    assert.match((await unreadRow.getAttribute("class")) || "", /bg-\[var\(--mobile-brand-tint\)\]/);
    assert.equal(await page.getByText("Fixture private preview").count(), 0);
    assert.equal(
      await page.getByText("New question", { exact: true }).count(),
      0,
    );
    await page
      .getByRole("button", { name: "Mark Question approved as read" })
      .click();
    await page.getByRole("link", { name: "Notifications, 1 unread" }).waitFor();
    await page.getByRole("link", { name: "All", exact: true }).click();
    await page.getByText("Question approved", { exact: true }).waitFor();
    const readRow = page.getByText("Question approved", { exact: true }).locator("xpath=ancestor::li");
    assert.equal(await readRow.locator("svg.lucide-chevron-right").count(), 0);
    assert.match((await readRow.getAttribute("class")) || "", /bg-white/);
    await readRow.getByText("Read", { exact: true }).waitFor();
    const readDotStyle = await readRow.locator('span[class~="size-2.5"]').evaluate((node) => {
      const bounds = node.getBoundingClientRect();
      return { color: getComputedStyle(node).backgroundColor, width: bounds.width, height: bounds.height,
        slot: node.parentElement.getBoundingClientRect().toJSON() };
    });
    assert.equal(readDotStyle.width, 10);
    assert.equal(readDotStyle.height, 10);
    assert.notEqual(readDotStyle.color, unreadDotStyle.color);
    assert.equal(Math.round(readDotStyle.slot.right), Math.round(unreadDotStyle.slot.right));
    for (const width of [320, 360, 390]) for (const locale of ["en", "kn"]) for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 860 });
      await page.evaluate((value) => localStorage.setItem("alansar-app-appearance", value), theme);
      await page.locator("header select").selectOption(locale);
      await page.reload();
      await page.getByRole("heading", { name: locale === "kn" ? "ಅಧಿಸೂಚನೆಗಳು" : "Notifications", exact: true }).waitFor();
      await page.locator("li").first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await page.locator("li svg.lucide-chevron-right").count(), 0);
      const states = await page.locator("li").evaluateAll((rows) => rows.map((row) => {
        const dot = row.querySelector('span[class~="size-2.5"]');
        return { color: getComputedStyle(dot).backgroundColor, indicator: dot.parentElement.getBoundingClientRect().toJSON() };
      }));
      assert.equal(states.length, 2);
      assert.notEqual(states[0].color, states[1].color);
      assert.equal(Math.round(states[0].indicator.right), Math.round(states[1].indicator.right));
      await page.screenshot({ path: `/tmp/cf009-notifications-${locale}-${theme}-${width}.png`, fullPage: true });
    }
    await page.evaluate(() => localStorage.setItem("alansar-app-appearance", "light"));
    await page.locator("header select").selectOption("en");
    await page.reload();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await page.getByRole("link", { name: "Notifications, 0 unread" }).waitFor();
    await page
      .getByRole("button", { name: /Account update/ })
      .filter({ hasText: "Sign in to view your account." })
      .click();
    await mobileProfile(page);
    await page.getByRole("link", { name: "Notification preferences" }).click();
    const qna = page.getByRole("switch", { name: "Q&A updates" });
    await qna.waitFor();
    assert.equal(await qna.getAttribute("aria-checked"), "true");
    assert.equal(
      await page
        .getByRole("switch", { name: "Staff moon-sighting notices" })
        .count(),
      0,
    );
    await qna.click();
    await page.locator('[role="switch"][aria-checked="false"]').waitFor();
    await page.reload();
    await page.locator('[role="switch"][aria-checked="false"]').waitFor();
    await bell.click();
    await page.getByText("Account update", { exact: true }).waitFor();
    assert.equal(
      await page.getByText("Question approved", { exact: true }).count(),
      0,
    );
    await page.getByRole("link", { name: "Unread", exact: true }).click();
    await page.getByText("No unread notifications.", { exact: true }).waitFor();

    for (const [width, locale] of [
      [360, "en"],
      [390, "kn"],
      [430, "kn"],
    ]) {
      await page.setViewportSize({ width, height: 860 });
      await page.locator("header select").selectOption(locale);
      await page.reload();
      await page
        .getByRole("heading", {
          name: locale === "kn" ? "ಅಧಿಸೂಚನೆಗಳು" : "Notifications",
          exact: true,
        })
        .waitFor();
      await page
        .getByText(
          locale === "kn" ? "ಓದದ ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ." : "No unread notifications.",
          { exact: true },
        )
        .waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      const action = page.getByRole("link", {
        name: locale === "kn" ? "ಎಲ್ಲಾ" : "All",
        exact: true,
      });
      assert.ok((await action.boundingBox()).height >= 44);
    }
  },
);
