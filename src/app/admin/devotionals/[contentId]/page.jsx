"use client";

import { useParams } from "next/navigation";
import DevotionalEditor from "@/components/devotionals/DevotionalEditor";

export default function EditDevotionalPage() {
  const { contentId } = useParams();
  return <DevotionalEditor contentId={contentId} />;
}
