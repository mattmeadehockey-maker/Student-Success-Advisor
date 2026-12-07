"use client";

import * as React from "react";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

const noopSubscribe = () => () => {};
const supportsMask = () => typeof CSS !== "undefined" && CSS.supports("-webkit-text-security", "disc");

/**
 * An input for an API key or access token. It is NOT a type="password" input: a text box followed by a password box
 * looks like a login form, and browsers fill the saved username and password into it. This is a plain text input that
 * draws its characters as dots instead. Where the browser can't draw them that way, it falls back to a password input
 * that is marked as a new password (so a secret is never shown in the clear).
 */
export function SecretInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const masked = React.useSyncExternalStore(noopSubscribe, supportsMask, () => true);
  return (
    <Input
      {...props}
      type={masked ? "text" : "password"}
      autoComplete={masked ? "off" : "new-password"}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-form-type="other"
      className={cn(masked && "[-webkit-text-security:disc]", className)}
    />
  );
}
