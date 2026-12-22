import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createQnaSearchReceipt } from "../src/lib/qnaSearchReceipt.js";

process.env.REGISTRATION_OTP_SECRET = Buffer.alloc(32, 61).toString("hex");
class FixtureAuthorizationError extends Error {}
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "@/lib/firebaseAdmin") return { url: "data:text/javascript,export const adminDB={};", shortCircuit: true };
  if (specifier === "firebase-admin/firestore") return { url: "data:text/javascript,export const FieldValue={serverTimestamp:()=>0};", shortCircuit: true };
  if (specifier === "@/lib/geminiTranslate") return { url: "data:text/javascript,export const geminiTranslate=async(value)=>value;", shortCircuit: true };
  if (specifier === "@/lib/authorization") return { url: `data:text/javascript,export class AuthorizationError extends Error{};export async function authorizeRequest(req){if(req.headers.get("authorization")!=="Bearer fixture-token")throw new AuthorizationError();return {uid:"fixture-user",profile:{email:"fixture@example.invalid"},authTime:Date.now(),roles:["user"]}};export function authorizationErrorResponse(){return Response.json({error:"Unauthorized"},{status:401})};export function assertActiveSession(){};export function assertAccountNotDeleted(){}`, shortCircuit: true };
  if (specifier === "@/lib/qnaNotificationEvents") return { url: "data:text/javascript,export const qnaNotification=()=>({});export const createQnaNotification=()=>{};", shortCircuit: true };
  if (specifier === "@/lib/contentVisibility") return { url: "data:text/javascript,export const hasPublicContentVisibility=()=>true;", shortCircuit: true };
  if (specifier === "next/server") return next("next/server.js", context);
  if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return next(specifier, context);
} });

const route = await import("../src/app/api/qna/user-submission/route.js");
const question = "Fixture question for submission confirmation?";
const receipt = createQnaSearchReceipt(question);
const request = (body, authorized = true) => new Request("http://localhost/api/qna/user-submission", {
  method: "POST",
  headers: { "Content-Type": "application/json", ...(authorized ? { Authorization: "Bearer fixture-token" } : {}) },
  body: JSON.stringify({ question, email: "fixture@example.invalid", name: "Fixture User", requestId: "fixture-request-000001", searchReceipt: receipt, ...body }),
});

test("submission endpoint requires authenticated explicit insufficiency confirmation and a valid fresh receipt", async () => {
  assert.equal((await route.POST(request({ answersInsufficient: true }, false))).status, 401);
  const missingConfirmation = await route.POST(request({ answersInsufficient: false }));
  assert.equal(missingConfirmation.status, 400);
  assert.equal((await missingConfirmation.json()).code, "insufficiency-confirmation-required");
  const expired = createQnaSearchReceipt(question, Date.now() - 31 * 60 * 1000);
  const expiredResponse = await route.POST(request({ answersInsufficient: true, searchReceipt: expired }));
  assert.equal(expiredResponse.status, 428);
  const mismatched = await route.POST(request({ answersInsufficient: true, question: "Changed fixture question?" }));
  assert.equal(mismatched.status, 428);
});
