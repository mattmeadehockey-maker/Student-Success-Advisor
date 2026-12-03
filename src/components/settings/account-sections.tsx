import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm, DeleteAccountForm } from "./account-forms";

/** Change password, what is stored about you, and deleting the account. */
export function AccountForms() {
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription className="text-xs">
            Other browsers signed in to your account are signed out when you change it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Your data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            This app stores your username, email and a scrambled form of your password; your courses, grades,
            assignments and plan; the syllabus PDFs you upload; and, if you add them, your Canvas link and token and
            your Claude API key (encrypted).
          </p>
          <p>
            Syllabus PDFs are sent to Anthropic to be read, using your own key. Whoever runs this app&apos;s server can
            technically read what is stored, including the keys, so only use it if you trust them. Nothing is sent to
            your email address.
          </p>
          <p>
            If you forget your password, ask the person who runs the app to reset it; they can give you a one-time
            password.
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Delete my account and data</CardTitle>
          <CardDescription className="text-xs">
            Removes your account, courses, grades, syllabi (including the PDFs) and saved keys from this app. It
            can&apos;t be undone. Your Canvas account and Anthropic key themselves are not touched; revoke them there if
            you want.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccountForm />
        </CardContent>
      </Card>
    </>
  );
}
