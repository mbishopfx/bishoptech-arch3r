# ARCH3R managed provider: implementation boundaries

Status: discovery only; no customer payment flow, proxy, or managed signup is deployed. The separate Supabase project `arch3r-agent-platform` is active in TRD. The existing desktop, local data, and local Better Auth account are unchanged. This document does not authorize a public launch or changes to unrelated systems.

## Product decisions recorded

- A paid $25 trial lasts two weeks and includes $25 of AI usage. After the trial, the subscription costs $25 and includes $25 of usage per renewal; its billing interval remains unspecified and must not be guessed. Unused credit expires rather than carrying over.
- When $5 remains, prompt the customer to buy a top-up; never charge automatically. When usage credit is exhausted, deny new runs until renewal or top-up while allowing an already-started run to finish. Coordinate concurrent runs so they cannot all start on the same remaining balance.
- Customer account and credit ledger belong in the separate managed project. Existing conversations, bot memory, and integrations should remain local unless the customer explicitly opts into a separate remote service.

## Trust boundaries and required flow

1. The desktop runs an independent local Better Auth account. A customer separately signs in to an ARCH3R hosted identity; binding and unlinking must be explicit, authenticated, revocable, and must not migrate or overwrite local data. Use short-lived credentials or other secure device-bound authorization; never embed the Supabase secret/service-role key, Stripe secret, webhook secret, or OpenRouter master key in the client.
2. The hosted service verifies the user's identity and account status server-side. It creates Stripe Checkout in test mode from approved, server-controlled commercial terms. A redirect alone does not grant credit: verify the webhook signature on the raw body, re-read the payment and line items, and grant once for a verified paid transaction. Handle duplicates, out-of-order events, refunds, disputes, cancellations, and failed payment idempotently.
3. Each managed model request reaches the trusted service, not OpenRouter directly from the customer's device. Server-side model allowlists, bounded request shapes and output, prices, per-account atomic reservations, and concurrent-request limits must be enforced before dispatch. Unknown or stale prices and unbounded charges fail closed. Keep reservations for unknown outcomes until reconciliation; count interrupted streams and retries. Show customers their balance and an explicit insufficient-credit response.
4. Reconcile using authoritative OpenRouter usage/cost and generation IDs. A ledger can bound what a customer is charged, but OpenRouter explicitly documents some overages around web-search charges and conditional in-flight estimates. Do not claim the operator's upstream cost is strictly bounded to $25 without validated, end-to-end bounds on every chargeable modality and feature. Restrict unsupported models, modalities, plugins, web search, and tools until their maximum possible costs are established. Incorporate Stripe fees and product margin into approved pricing.
5. Use a private schema for privileged ledger, webhook, and reservation state; enable appropriate RLS on exposed tables and explicitly revoke anonymous/authenticated access to privileged write functions. Verify the caller's identity in backend code. Use current Supabase guidance; a publishable key or gateway check alone does not establish a user identity.

## Existing repository paths to assess for reuse

- `packages/db/src/billing/model-credits.ts`: existing reservation and credit ledger patterns. These currently operate on a local/server-owned Prisma DB and are not by themselves a trusted hosted proxy.
- `packages/adapters/src/providers/billing/stripe/stripe-billing.ts`: Stripe checkout and payment reconciliation patterns.
- `packages/adapters/src/models/endpoints/openrouter-usage.ts`: OpenRouter usage attribution and generation-cost lookup.
- `apps/web/src/pages/onboarding/model-step.tsx`: existing model onboarding. `$25` is not an available credit amount in the existing contract and adding it alone would not implement this product.

## Release gates

- Agree subscription billing interval, taxes, refunds, cancellation and renewal terms, and top-up amounts; verify commercial terms before customer-facing billing. The Stripe test-mode account has been identified.
- Build and test on isolated data with no production credentials; verified email, authorization, per-customer isolation, device binding/revocation, and no key leakage.
- Real Postgres concurrent reservation and duplicate payment tests; Stripe test-mode webhook retries, refunds and disputes; OpenRouter mock and controlled test spend, reconciliation after crashes/disconnects and missing usage, current model price changes, rejected modalities, and overage handling. Explicitly verify neither local sessions nor bot data are altered.
- Independent security review and explicit approval before deploying a public payment or inference service. Display clear privacy disclosures that model prompts and tool outputs are sent to the selected provider, even when conversations are stored locally.

References: https://openrouter.ai/docs/api_reference/limits ; https://openrouter.ai/docs/guides/features/server-tools/web-search#keys-with-a-spend-limit ; https://openrouter.ai/docs/guides/administration/usage-accounting ; https://docs.stripe.com/checkout/fulfillment ; https://docs.stripe.com/webhooks ; https://supabase.com/docs/guides/functions/auth-headers
