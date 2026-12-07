import { NameForm } from "@/shared/settings/name-form";

/** Shown on Home to accounts made before names were collected, until they add one. */
export function NameBanner() {
  return (
    <section aria-label="Your name" className="mb-4 shrink-0 rounded-lg border border-primary/30 bg-card p-4">
      <h2 className="text-sm font-medium">Add your name</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        We now ask for a first and last name when you sign up. It shows in your greeting here and to the person running
        this site. You can change it any time in Settings → Account.
      </p>
      <div className="mt-3">
        <NameForm firstName={null} lastName={null} compact />
      </div>
    </section>
  );
}
