import { RecognitionView } from "@/components/recognition/recognition-view";
import { loadRecognition, type RecognitionQuery } from "@/lib/recognition/load";

export default async function RecognitionPage({
  searchParams,
}: {
  searchParams: RecognitionQuery;
}) {
  const data = await loadRecognition("employee", searchParams);
  return <RecognitionView data={data} compose={(await searchParams).compose === "1"} />;
}
