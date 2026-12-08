"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { clearChat } from "./data/messages";

/** "New chat": forgets the saved conversation. */
export async function startNewChat(): Promise<void> {
  const student = await getCurrentStudent();
  clearChat(db, student.id);
  revalidatePath("/");
}
