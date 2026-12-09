"use client";

import { useEffect, useRef } from "react";
import { noteFeatureUse } from "./actions";
import type { ViewFeature } from "./usage";

/** Counts one use of a feature each time the page it sits on is opened. Renders nothing. */
export function UseMark({ feature }: { feature: ViewFeature }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void noteFeatureUse(feature);
  }, [feature]);
  return null;
}
