"use client";

import { useParams, useSearchParams } from "next/navigation";
import DevotionalEditor from "@/components/devotionals/DevotionalEditor";

export default function EditDevotionalPage() {
  const { contentId } = useParams();
  const searchParams = useSearchParams();
  return <DevotionalEditor contentId={contentId} returnTo={searchParams.get("returnTo")} />;
}
