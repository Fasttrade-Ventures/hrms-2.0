import { ManagerLearning } from "@/components/learning/manager";
import { loadLearning } from "@/lib/learning/load";

export default async function ManagerTeamLearningPage() {
  return <ManagerLearning data={await loadLearning("manager")} />;
}
