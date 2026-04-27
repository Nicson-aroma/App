import { SandboxGameClient } from "../../components/game/sandbox-game-client";

export default async function GamePage({
  searchParams,
}: {
  searchParams?: Promise<{ launch_token?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const launchToken = resolvedSearchParams.launch_token ?? "";

  return <SandboxGameClient initialLaunchToken={launchToken} />;
}
