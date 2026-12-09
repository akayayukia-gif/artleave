import { getCurrentUser } from "@/server/dal";
import { getTutorialState } from "@/server/services/tutorial-service";
import { Tutorial } from "./tutorial";

/** チュートリアル中のときだけ、吹き出しの案内を出す */
export async function TutorialGate() {
  const user = await getCurrentUser();
  const state = await getTutorialState(user.id);
  if (!state.active) return null;
  return <Tutorial sample={state.sample} />;
}
