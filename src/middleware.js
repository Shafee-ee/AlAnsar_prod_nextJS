import { NextResponse } from "next/server";

export function middleware(request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.redirect(new URL("/app", request.url), 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/dev/prayer-card-preview"],
};
