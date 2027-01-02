import { openDB } from "idb";
import type { components } from "./schema";
export type Login = components["schemas"]["Credentials"];
export type Lot = {
  id: string;
  name: string;
  landmark: string;
  node: string;
  g: number;
  grade: string;
  ready: number;
  time: number;
  selected: boolean;
  solo: number;
};
export type Share = { net: number; fee: number; solo: number; g: number };
export type Offer = {
  id: string;
  rate: number;
  fee: number;
  grade: string;
  open: number;
  cut: number;
  capacity: number;
  verified: boolean;
};
export type Plan = Offer & {
  reason: string;
  net: number;
  eta: number;
  path: string[];
  margin: number;
  nodes: string[];
  stops: Lot[];
  g: number;
  shares: Record<string, Share>;
};
export type Receipt = Share & {
  loss_acknowledged?: boolean;
  loss_paise?: number;
  requested_market?: string;
  market: string;
  version: number;
  ref: string;
  decision: string;
  actual?: number;
  accepted_g: number;
  returned_g: number;
  quality_loss_g: number;
  actual_rate: number;
  charges: number;
  slip: string;
  dispute?: string;
  history?: { prior: number; delta: number; evidence: string }[];
};
export type Storage = {
  capacity: number;
  rate: number;
  incident: boolean;
  reading?: { at: string; temp: number; humidity: number; power: boolean };
  bookings: {
    lot: string;
    id: string;
    start: number;
    end: number;
    rate: number;
    status: string;
    g: number;
    released_g: number;
    bill: number;
  }[];
};
export type State = {
  matches: {
    ids: string[];
    vehicle: string;
    market: string;
    fee: number;
    gain: number;
    capacity: number;
    g: number;
  }[];
  cold?: {
    available: boolean;
    booking?: string;
    cost: number;
    rate: number;
    start: number;
    end: number;
  };
  loss?: number;
  accepted_net?: number;
  risks: Record<string, number>;
  request_market?: { market: string; lot: string };
  locked?: Plan;
  transit?: boolean;
  hold?: number;
  received?: number;
  role: string;
  user: string;
  csrf: string;
  revision: number;
  version: number;
  ref: string;
  day: string;
  stage: string;
  change: string;
  demo: boolean;
  plans: Plan[];
  best: Plan;
  lots: Lot[];
  roads: Record<string, number>;
  closed: string[];
  reports: string[];
  depart: number;
  capacity: number;
  available: boolean;
  confirmed: boolean;
  vehicle: string;
  decisions: Record<string, string>;
  receipts: Record<string, Receipt>;
  events: {
    actor: string;
    action: string;
    detail: string;
    version: number;
    at: string;
  }[];
  groups: { ids: string[]; gain: number; g: number; market: string }[];
  offers: Offer[];
  lot: Lot;
  options: (Plan & Share)[];
  previous?: number;
  decision?: string;
  receipt?: Receipt;
  assigned: Lot[];
  market: string;
  quotes: Record<string, number>;
  picked: Record<string, number>;
  issue: string;
  storage: Storage;
  position?: { lat: number; lng: number; measured: number; accuracy: number };
  inbound?: {
    g: number;
    grade: string;
    eta: number;
    market: string;
    received?: number;
  };
};
export const drafts = openDB("agrogrid-forms", 1, {
  upgrade(db) {
    db.createObjectStore("drafts");
  },
});
export async function api<T = State>(
  path: string,
  body?: unknown,
  csrf = "",
): Promise<T> {
  const r = await fetch("/api/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Agro": "web",
      "X-CSRF": csrf,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? "Sign in"
        : data.code === "STALE_PLAN"
          ? "Trip changed. Review the latest terms."
          : data.message || data.detail?.[0]?.msg || "Check entered values",
    );
  return data;
}
export const money = (p: number) =>
  (p < 0 ? "−₹" : "₹") +
  (Math.abs(p) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const kg = (g: number) => (g / 1000).toLocaleString("en-IN") + " kg";
export const clock = (n: number) =>
  n == null
    ? "—"
    : [Math.floor(n / 60), n % 60]
        .map((i) => String(i).padStart(2, "0"))
        .join(":");
