import "server-only";
import { sendNotification } from "web-push";
import type { PushSender } from "./push";

/** The site's VAPID keys, set as Fly secrets (see docs/running-the-site.md). Null when push isn't set up. */
export function vapidKeys(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: process.env.VAPID_SUBJECT?.trim() || "mailto:admin@studentsuccessadvisor.com",
  };
}

/** The real sender: signs with the VAPID keys, and tells the caller when a subscription has expired. */
export const sendWebPush: PushSender = async (sub, message) => {
  const keys = vapidKeys();
  if (!keys) return true; // not set up: nothing to send, nothing to delete
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(message),
      { vapidDetails: keys, TTL: 60 * 60 * 24 },
    );
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return false;
    throw e;
  }
};
