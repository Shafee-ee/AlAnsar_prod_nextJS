import MobileQuestionDetail from "../../../features/staff/MobileQuestionDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <MobileQuestionDetail id={id} />;
}
