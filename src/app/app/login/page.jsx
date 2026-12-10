import { Suspense } from "react";
import MobileLoginScreen from "../features/auth/MobileLoginScreen";

export default function Page() {
  return <Suspense><MobileLoginScreen /></Suspense>;
}
