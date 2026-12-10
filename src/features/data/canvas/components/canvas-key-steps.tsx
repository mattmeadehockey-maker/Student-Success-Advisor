/** How to make a Canvas key (Canvas calls it an access token), in the words a student sees on the screen. */
export function CanvasKeySteps() {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-sm">
      <li>
        In Canvas, click your <b>profile picture</b> (Account) in the left menu, then <b>Settings</b>.
      </li>
      <li>
        Scroll to <b>Approved Integrations</b> and click <b>+ New Access Token</b>. Name it &ldquo;Advisor&rdquo;, leave
        the date empty, and click <b>Generate Token</b>.
      </li>
      <li>Copy the long code it shows (Canvas shows it only once) and paste it below.</li>
    </ol>
  );
}
