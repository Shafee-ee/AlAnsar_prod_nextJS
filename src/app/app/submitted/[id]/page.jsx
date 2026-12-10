import MobileSubmittedScreen from "../../features/account/MobileSubmittedScreen";

export default async function Page({ params }) {
  const { id } = await params;
  return <MobileSubmittedScreen id={id} />;
}
