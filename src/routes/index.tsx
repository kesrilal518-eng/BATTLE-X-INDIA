import { createFileRoute } from "@tanstack/react-router";
import { BattleApp } from "@/components/battle/BattleApp";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <BattleApp />;
}
