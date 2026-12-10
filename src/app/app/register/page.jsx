import { Suspense } from "react";
import MobileRegistrationScreen from "../features/auth/MobileRegistrationScreen";

export default function Page() {
  return <Suspense><MobileRegistrationScreen /></Suspense>;
}
