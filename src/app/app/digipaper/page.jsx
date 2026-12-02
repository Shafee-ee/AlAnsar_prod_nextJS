import { editionTypes, supportsMonthFilter } from "@/lib/digiPaperEditions";
import { Suspense } from "react";
import { DIGIPAPER_PAGE_SIZE, getMobileDigiPaperPage } from "@/lib/digiPaper";
import DigiPaperArchive, { ArchiveLoading } from "../features/digipaper/DigiPaperArchive";


export const dynamic = "force-dynamic";

async function ArchiveResults({ filters }) {
  let result;
  try {
    result = await getMobileDigiPaperPage(filters);
  } catch (error) {
    console.error("Could not load the DigiPaper archive", error);
  }

  return <DigiPaperArchive filters={filters} result={result} pageSize={DIGIPAPER_PAGE_SIZE} />;
}

export default async function DigiPaperPage({ searchParams }) {
  const query = await searchParams;
  const type = editionTypes.includes(query.type) ? query.type : "weekly";
  const year = /^\d{4}$/.test(query.year) && Number(query.year) >= 1000 ? Number(query.year) : null;
  const month = supportsMonthFilter(type) && /^(?:[0-9]|1[01])$/.test(query.month) ? Number(query.month) : null;
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const filters = { type, year, month, page };

  return (
    <Suspense key={JSON.stringify(filters)} fallback={<ArchiveLoading />}>
      <ArchiveResults filters={filters} />
    </Suspense>
  );
}
