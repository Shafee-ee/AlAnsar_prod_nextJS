import { publishDevotionalTopicChange } from "@/lib/devotionalPublication";
import { ROLE } from "@/lib/roles";
import { adminDB } from "@/lib/firebaseAdmin";
import { DEVOTIONAL_TOPIC_COLLECTION } from "@/lib/devotionalTopics";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const body = await readJson(request);
  const { topicId } = await params;
  const snapshot = await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId).get();
  const currentRevision = snapshot.exists ? snapshot.data().topicRevision ?? 1 : null;
  if (body.topicRevision !== currentRevision || !Number.isSafeInteger(currentRevision)) return Response.json({ error: { code: "TOPIC_REVISION_STALE", message: "The saved topic changed. Reload it before retrying publication." } }, { status: 409 });
  const publication = await publishDevotionalTopicChange(undefined, topicId, { actor, topicRevision: currentRevision, operationId: body.operationId });
  return Response.json({ publication, topicRevision: currentRevision }, { headers: { "Cache-Control": "private, no-store" } });
});
