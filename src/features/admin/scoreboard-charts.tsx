"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface Point {
  day: string;
  accounts: number;
  signups: number;
  active: number;
}

const short = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Frame({ title, hint, children }: { title: string; hint: string; children: React.ReactElement }) {
  return (
    <figure className="rounded-md border p-3">
      <figcaption className="mb-2">
        <span className="text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </figcaption>
      <div className="h-44 w-full text-primary">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

const axis = { fontSize: 11, fill: "var(--muted-foreground)" } as const;

/** Growth and activity over the last weeks: total accounts, daily sign-ups, and students who used the site each day. */
export function ScoreboardCharts({ points }: { points: Point[] }) {
  const data = points.map((p) => ({ ...p, label: short(p.day) }));
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Frame title="Students (total)" hint="Everyone with an account, by day">
        <AreaChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={axis} interval="preserveStartEnd" minTickGap={24} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip />
          <Area dataKey="accounts" name="Students" stroke="currentColor" fill="currentColor" fillOpacity={0.15} />
        </AreaChart>
      </Frame>
      <Frame title="New sign-ups" hint="Per day">
        <BarChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={axis} interval="preserveStartEnd" minTickGap={24} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="signups" name="Sign-ups" fill="currentColor" radius={[3, 3, 0, 0]} />
        </BarChart>
      </Frame>
      <Frame title="Students who used the site" hint="Used a counted feature that day">
        <BarChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={axis} interval="preserveStartEnd" minTickGap={24} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="active" name="Active students" fill="currentColor" radius={[3, 3, 0, 0]} />
        </BarChart>
      </Frame>
    </div>
  );
}
