import { redirect } from "next/navigation";

/** The scoreboard is now the Admin home. */
export default function ScoreboardMoved() {
  redirect("/admin");
}
