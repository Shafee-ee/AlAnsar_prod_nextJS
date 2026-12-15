"use client";

import { useSearchParams } from "next/navigation";
import DevotionalEditor from "@/components/devotionals/DevotionalEditor";

export default function NewDevotionalPage() {
  const searchParams = useSearchParams();
  return <DevotionalEditor initialCategoryId={searchParams.get("categoryId") || ""} />;
}
