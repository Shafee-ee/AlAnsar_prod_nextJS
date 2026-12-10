import MobileAssignmentDetail from "../../../features/staff/MobileAssignmentDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <MobileAssignmentDetail id={id} />;
}
