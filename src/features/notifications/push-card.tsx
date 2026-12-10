"use client";

import { useEffect, useState, useTransition } from "react";
import { changePushKinds, disablePush, enablePush } from "./actions";
import { PUSH_KINDS, type PushKind } from "./push";
import { Button } from "@/shared/ui/button";

const LABELS: Record<PushKind, string> = {
  grade: "A new score posted",
  deadline: "An exam or big deadline coming up",
  canvas: "Canvas sync problems",
};

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob((base64Url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Phase = "checking" | "unsupported" | "blocked" | "off" | "on";

/** Phone alerts on this device: turn on (asks the browser), pick what to be told about, turn off. */
export function PushCard({
  publicKey,
  saved,
}: {
  publicKey: string;
  saved: { endpoint: string; kinds: PushKind[] }[];
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [kinds, setKinds] = useState<PushKind[]>([...PUSH_KINDS]);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (live) setPhase("unsupported");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      const mine = sub ? saved.find((s) => s.endpoint === sub.endpoint) : undefined;
      if (!live) return;
      if (mine && sub) {
        setEndpoint(sub.endpoint);
        setKinds(mine.kinds);
        setPhase("on");
      } else setPhase(Notification.permission === "denied" ? "blocked" : "off");
    })().catch(() => live && setPhase("unsupported"));
    return () => {
      live = false;
    };
  }, [saved]);

  const turnOn = () =>
    start(async () => {
      setMessage(null);
      try {
        if ((await Notification.requestPermission()) !== "granted") {
          setPhase("blocked");
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
        const json = sub.toJSON();
        const r = await enablePush({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth }, kinds);
        if (!r.ok) throw new Error("save");
        setEndpoint(sub.endpoint);
        setPhase("on");
      } catch {
        setMessage("Couldn't turn alerts on for this device. Try again.");
      }
    });

  const turnOff = () =>
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await disablePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setEndpoint(null);
      setPhase("off");
    });

  const toggle = (k: PushKind) => {
    const next = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k];
    setKinds(next);
    if (endpoint) start(async () => void (await changePushKinds(endpoint, next)));
  };

  if (phase === "checking") return <p className="text-sm text-muted-foreground">Checking this device…</p>;
  if (phase === "unsupported")
    return (
      <p className="text-sm text-muted-foreground">
        This browser can&apos;t receive alerts. On an iPhone, add the site to your Home Screen first (Share, then Add to
        Home Screen), then open it from there.
      </p>
    );
  if (phase === "blocked")
    return (
      <p className="text-sm text-muted-foreground">
        Alerts are blocked for this site in your browser settings. Allow notifications there, then come back.
      </p>
    );
  return (
    <div className="space-y-3">
      {phase === "on" ? (
        <>
          <fieldset className="space-y-2">
            <legend className="text-xs text-muted-foreground">This device gets an alert for:</legend>
            {PUSH_KINDS.map((k) => (
              <label key={k} className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={kinds.includes(k)} onChange={() => toggle(k)} className="size-4" />
                {LABELS[k]}
              </label>
            ))}
          </fieldset>
          <Button type="button" variant="outline" onClick={turnOff} disabled={pending}>
            Turn off on this device
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" onClick={turnOn} disabled={pending}>
          Turn on alerts on this device
        </Button>
      )}
      {message && <p className="text-sm text-destructive">{message}</p>}
      <p className="text-xs text-muted-foreground">
        Off until you turn it on, per device. On an iPhone, add the site to your Home Screen first.
      </p>
    </div>
  );
}
