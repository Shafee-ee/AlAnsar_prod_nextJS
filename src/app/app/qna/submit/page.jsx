import { Suspense } from "react";
import QnaSubmitScreen from "./QnaSubmitScreen";

export default function QnaSubmitPage() {
  return (
    <Suspense fallback={<main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-4 py-8" />}>
      <QnaSubmitScreen />
    </Suspense>
  );
}
