import { redirect } from "next/navigation";

/** The scoreboard is now the Owner home. */
export default function ScoreboardMoved() {
  redirect("/owner");
}
