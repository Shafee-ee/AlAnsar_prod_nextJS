import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { adminDB, adminStorage } from "@/lib/firebaseAdmin";
import { randomUUID } from "crypto";

async function handleRequest(req) {
  try {
    const formData = await req.formData();

    const image = formData.get("image");
    const hijriMonth = formData.get("hijriMonth");
    const hijriYear = formData.get("hijriYear");
    const gregorianLabel = formData.get("gregorianLabel");
    const calendarDate = formData.get("calendarDate");

    if (
      !image ||
      !hijriMonth ||
      !hijriYear ||
      !gregorianLabel ||
      !calendarDate
    ) {
      return Response.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (!(image instanceof File)) {
      return Response.json({ error: "Invalid image file" }, { status: 400 });
    }

    const buffer = Buffer.from(await image.arrayBuffer());

    const bucket = adminStorage.bucket();

    const calendarRef = adminDB.collection("calendar_issues").doc();
    const filePath = `calendar/${calendarRef.id}/${image.name}`;

    const file = bucket.file(filePath);

    const downloadToken = randomUUID();

    await file.save(buffer, {
      metadata: {
        contentType: image.type,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      },
    });

    const imageUrl =
      `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
      `${encodeURIComponent(filePath)}?alt=media&token=${downloadToken}`;

    await calendarRef.set({
      imageUrl,
      storagePath: filePath,
      hijriMonth,
      hijriYear: Number(hijriYear),
      gregorianLabel,
      calendarDate: new Date(calendarDate),
      status: "draft",
      events: [],
      createdAt: new Date(),
    });

    return Response.json({
      success: true,
      id: calendarRef.id,
      imageUrl,
    });
  } catch (err) {
    console.error("Calendar upload error:", err);

    return Response.json(
      {
        error: "Calendar upload failed",
        details: err.message,
      },
      { status: 500 },
    );
  }
}

export const POST = withRequiredRole(ROLE.ADMIN, handleRequest);
