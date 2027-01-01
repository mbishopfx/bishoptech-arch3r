export type PlanAccount = {
  status: string;
  periodEnd: string | null;
};

export function planAllows(account: PlanAccount, now = new Date()) {
  if (account.status !== "active" && account.status !== "trialing") return false;
  const end = account.periodEnd ? Date.parse(account.periodEnd) : Number.NaN;
  return !Number.isNaN(end) && end > now.getTime();
}

/** Empty secret fails closed. The header must match the secret generated on the box. */
export function emailGateAllows(header: string | null, secret: string) {
  if (!secret) return false;
  return header === secret;
}
