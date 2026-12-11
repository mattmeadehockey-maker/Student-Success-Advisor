import { ChalkboardTeacher } from "@phosphor-icons/react/dist/ssr";

/** The Advisor's mark everywhere (menu, floating button, answers, chips): a person at a board. One place to change it. */
export function AdvisorIcon({ className }: { className?: string }) {
  return <ChalkboardTeacher weight="duotone" className={className} aria-hidden />;
}
