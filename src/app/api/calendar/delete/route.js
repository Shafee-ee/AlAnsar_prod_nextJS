import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { adminDB, adminStorage } from "@/lib/firebaseAdmin";

async function handleRequest(req) {
  try {
    const { calendarId } = await req.json();

    if (!calendarId) {
      return Response.json(
        { error: "Calendar ID is required" },
        { status: 400 },
      );
    }

    const calendarRef = adminDB.collection("calendar_issues").doc(calendarId);

    const calendarSnap = await calendarRef.get();

    if (!calendarSnap.exists) {
      return Response.json({ error: "Calendar not found" }, { status: 404 });
    }

    const calendar = calendarSnap.data();

    if (calendar.storagePath) {
      await adminStorage
        .bucket()
        .file(calendar.storagePath)
        .delete()
        .catch((err) => {
          if (err.code !== 404) {
            throw err;
          }
        });
    }

    await calendarRef.delete();

    return Response.json({
      success: true,
    });
  } catch (err) {
    console.error("Calendar delete error:", err);

    return Response.json(
      {
        error: "Calendar deletion failed",
        details: err.message,
      },
      { status: 500 },
    );
  }
}

export const POST = withRequiredRole(ROLE.ADMIN, handleRequest);
