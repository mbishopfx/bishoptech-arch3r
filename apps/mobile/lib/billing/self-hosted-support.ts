import { currentApiBase } from "../api/api";
import { usesCustomApiBase } from "../api/endpoint";

export function selfHosted(): boolean {
  return usesCustomApiBase(currentApiBase());
}

/** This copy does not ask for upstream support or donations. */
export function showSelfHostedSupport(): void {}

export async function offerSelfHostedSupportOnce(_isActive: () => boolean): Promise<boolean> {
  return false;
}

export function resetSelfHostedSupportForTests(): void {}
