import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import path from "node:path";

/** The card a shared link shows in a group chat or on social media: the name, one line, a few real figures. */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };
export const SHARE_IMAGE_ALT = "Student Success Advisor: know where every grade stands.";

/** The new logo (the 192px app icon), read from public/ and inlined so the picture needs no web request. */
const LOGO_DATA_URL = `data:image/png;base64,${readFileSync(path.join(process.cwd(), "public/icons/icon-192.png")).toString("base64")}`;

export function shareImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f5f5f7",
        padding: 72,
        color: "#1d1d1f",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a picture by ImageResponse, not shown in a page */}
        <img src={LOGO_DATA_URL} width={64} height={64} alt="" style={{ borderRadius: 14 }} />
        <div style={{ fontSize: 34, fontWeight: 600 }}>Student Success Advisor</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Know where every grade stands.
        </div>
        <div style={{ fontSize: 34, color: "#55555a", lineHeight: 1.3 }}>
          Your courses, GPA and due dates in one place, with an Advisor that does the grade maths.
        </div>
      </div>
      <div style={{ display: "flex", gap: 16 }}>
        {["What do I need on the final?", "What if I get a B+?", "What's due this week?"].map((q) => (
          <div
            key={q}
            style={{
              display: "flex",
              padding: "14px 24px",
              borderRadius: 999,
              background: "#ffffff",
              border: "2px solid #d9d4c8",
              fontSize: 26,
              color: "#7d6035",
            }}
          >
            {q}
          </div>
        ))}
      </div>
    </div>,
    SHARE_IMAGE_SIZE,
  );
}
