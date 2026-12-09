/** One quiet line on the Journal page: finished weeks in a row with everything handed in. No badges, no penalty. */
export function WeeksOnTrack({ weeks }: { weeks: number }) {
  return (
    <p className="text-sm">
      <span className="font-medium">Weeks on track: {weeks}</span>
      <span className="block text-xs text-muted-foreground">
        {weeks === 0
          ? "A week counts once everything due in it is handed in or graded. Any finished week can start the run."
          : "Finished weeks in a row where everything due was handed in or graded."}{" "}
        Weeks with nothing due are skipped. You can hide this in Settings → Account.
      </span>
    </p>
  );
}
