import { RecognitionAdmin } from "@/components/recognition/recognition-admin";
import { loadRecognition, type RecognitionQuery } from "@/lib/recognition/load";

export default async function RecognitionPage({
  searchParams,
}: {
  searchParams: RecognitionQuery;
}) {
  const data = await loadRecognition("hr", searchParams);
  return <RecognitionAdmin data={data} />;
}
