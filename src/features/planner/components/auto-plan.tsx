"use client";

import { useEffect, useRef } from "react";
import { refinePlan } from "@/features/planner/plan/actions";

/**
 * After the week plan renders, asks the server to fetch Gemini's sub-tasks for big
 * items still on template steps. The server does nothing without an API key,
 * and the page refreshes only if the plan changed.
 */
export function AutoPlan() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    refinePlan().catch(() => {
      // Failures are recorded server-side and shown in Settings; templates stay in place.
    });
  }, []);
  return null;
}
