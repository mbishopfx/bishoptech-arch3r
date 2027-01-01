export const MAIN_SENDING_DOMAIN = "arch3raimarketingandmedia.com";

export const LOOKALIKE_DOMAINS = [
  "arch3rtech.com",
  "arch3rtechnologies.com",
  "arch3rtechnology.com",
] as const;

const DEFAULT_CAP = 30;
const MAX_CAP = 50;

export type DomainStatus = "warming" | "active" | "paused" | "burned";

export type SendCheck = {
  fromAddress: string;
  domainStatus: DomainStatus;
  dnsOk: boolean;
  sentToday: number;
  dailyCap?: number;
  warmupStartedAt?: Date | null;
  now?: Date;
  suppressed?: boolean;
};

export type SendDecision = { ok: true; cap: number } | { ok: false; reason: string };

export function domainOf(address: string) {
  return address.trim().toLowerCase().split("@").at(-1) ?? "";
}

export function warmupCap(startedAt: Date | null | undefined, now = new Date()) {
  if (!startedAt) return 10;
  const days = (now.getTime() - startedAt.getTime()) / 86_400_000;
  if (days < 7) return 10;
  if (days < 14) return 20;
  return 30;
}

export function assertCanSend(input: SendCheck): SendDecision {
  const domain = domainOf(input.fromAddress);
  if (!domain || domain === MAIN_SENDING_DOMAIN) {
    return { ok: false, reason: "Sending from the main domain is blocked." };
  }
  if (!LOOKALIKE_DOMAINS.includes(domain as (typeof LOOKALIKE_DOMAINS)[number])) {
    return { ok: false, reason: "That domain is not an ARCH3R sending domain." };
  }
  if (input.suppressed) return { ok: false, reason: "That contact is on the do-not-contact list." };
  if (!input.dnsOk) return { ok: false, reason: "DNS for this domain is not ready." };
  if (input.domainStatus === "paused" || input.domainStatus === "burned") {
    return { ok: false, reason: "That sending domain is paused." };
  }
  const requested = input.dailyCap ?? DEFAULT_CAP;
  const cap = Math.min(MAX_CAP, input.domainStatus === "warming" ? warmupCap(input.warmupStartedAt, input.now) : requested);
  if (input.sentToday >= cap) return { ok: false, reason: "The mailbox is at its daily cap." };
  return { ok: true, cap };
}

export function shouldPauseDomain(input: { sent: number; hardBounces: number; complaints: number; dnsOk: boolean }) {
  if (!input.dnsOk) return "DNS check failed.";
  if (input.sent >= 20 && input.hardBounces / input.sent > 0.02) return "Hard bounce rate is over 2%.";
  if (input.sent >= 20 && input.complaints / input.sent > 0.003) return "Complaint rate is over 0.3%.";
  return null;
}
