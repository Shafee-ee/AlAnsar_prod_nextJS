import { ROLE } from "@/lib/roles";
import {
  DevotionalAdminError,
  assertOperationId,
  readAdminOperation,
  readJson,
  withDevotionalAdmin,
} from "@/lib/devotionalAdmin";
import { generateDevotionalPublicationRelease } from "@/lib/devotionalPublication";

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  assertOperationId(body.operationId);
  const operation = await readAdminOperation(undefined, body.operationId);
  let operationId = body.operationId;
  if (operation.state === "failed") {
    assertOperationId(body.retryOperationId, "retryOperationId");
    if (body.retryOperationId === body.operationId) {
      throw new DevotionalAdminError("A failed operation requires a new retryOperationId", 409, "RECOVERY_OPERATION_REUSE");
    }
    operationId = body.retryOperationId;
  } else if (!["building", "built"].includes(operation.state)) {
    throw new DevotionalAdminError("Only building, built or failed operations can be recovered", 409, "OPERATION_NOT_RECOVERABLE");
  }
  const result = await generateDevotionalPublicationRelease(undefined, {
    actor,
    operationId,
    acknowledgeRollback: body.acknowledgeRollback === true,
  });
  return Response.json({ ...result, recoveredFromOperationId: body.operationId }, {
    headers: { "Cache-Control": "private, no-store" },
  });
});
