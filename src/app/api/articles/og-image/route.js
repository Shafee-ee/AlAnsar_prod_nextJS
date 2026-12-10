import { NextResponse } from "next/server";
import sharp from "sharp";

export const runtime = "nodejs";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const slug = searchParams.get("slug");
    const lang = searchParams.get("lang") || "kn";

    if (!slug) {
      return new NextResponse("Slug required", { status: 400 });
    }

    // Reuse the existing article lookup
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL);
    const articleUrl = new URL("/api/articles/by-slug", site);
    articleUrl.search = new URLSearchParams({ slug, lang }).toString();

    const articleResponse = await fetch(articleUrl, {
      cache: "no-store",
    });

    if (!articleResponse.ok) {
      return new NextResponse("Article not found", { status: 404 });
    }

    const article = await articleResponse.json();

    if (!article.image) {
      return new NextResponse("Article image not found", { status: 404 });
    }

    // Download the original article image
    const imageUrl = URL.canParse(article.image, site) ? new URL(article.image, site) : null;
    if (!imageUrl || (imageUrl.origin !== site.origin && imageUrl.origin !== "https://firebasestorage.googleapis.com")) {
      return new NextResponse("Article image not found", { status: 404 });
    }
    const imageResponse = await fetch(imageUrl, { redirect: "error", cache: "no-store" });

    if (!imageResponse.ok) {
      return new NextResponse("Failed to fetch article image", {
        status: 500,
      });
    }

    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());

    // Resize and compress for WhatsApp / Open Graph
    const optimizedImage = await sharp(imageBuffer)
      .resize(1200, 630, {
        fit: "cover",
        position: "centre",
      })
      .jpeg({
        quality: 75,
        mozjpeg: true,
      })
      .toBuffer();

    return new NextResponse(optimizedImage, {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("OG image generation failed:", error);

    return new NextResponse("Failed to generate OG image", {
      status: 500,
    });
  }
}
