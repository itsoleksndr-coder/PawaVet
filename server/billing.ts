import Stripe from "stripe";
import { randomUUID, createHash } from "node:crypto";
import { db, type Sql } from "./db";
import type { User } from "../src/types";

export interface BillingRow extends Record<string, unknown> {
  clinic_id: string;
  customer_id: string | null;
  subscription_id: string | null;
  status: string;
  paid_until: string | null;
  cancel_at_period_end: boolean;
  checkout_id: string | null;
  checkout_url: string | null;
  checkout_expires: number | null;
  attempt: string;
}
export class BillingError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  const mode = process.env.STRIPE_BILLING_MODE;
  if (
    !key ||
    !["test", "live"].includes(mode || "") ||
    !new RegExp(`^[sr]k_${mode}_`).test(key)
  )
    throw new BillingError(503, "Subscription billing is not configured.");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 15000 });
}
function safeWebUrl(value: string | undefined) {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
type Scope = { table: "clinic_billing" | "owner_billing"; key: "clinic_id" | "user_id"; id: string; priceId: string | undefined; cents: number; metadata: Record<string,string> };
function scope(user: User): Scope {
  if (user.role === "PET_OWNER") {
    if (!user.ownerId || !user.clinicId) throw new BillingError(403, "Owner account is not linked.");
    return { table:"owner_billing", key:"user_id", id:user.id, priceId:process.env.STRIPE_OWNER_PRICE_ID, cents:499, metadata:{ ownerUserId:user.id, clinicId:user.clinicId } };
  }
  if (!user.clinicId) throw new BillingError(403, "Clinic account required.");
  return { table:"clinic_billing", key:"clinic_id", id:user.clinicId, priceId:process.env.STRIPE_PRICE_ID, cents:25000, metadata:{ clinicId:user.clinicId } };
}
export function billingConfigured(owner = false) {
  const mode = process.env.STRIPE_BILLING_MODE;
  const base = !!(
    process.env.STRIPE_SECRET_KEY &&
    new RegExp(`^[sr]k_${mode}_`).test(process.env.STRIPE_SECRET_KEY) &&
    (owner ? process.env.STRIPE_OWNER_PRICE_ID : process.env.STRIPE_PRICE_ID) &&
    process.env.STRIPE_WEBHOOK_SECRET &&
    process.env.APP_URL &&
    ["test", "live"].includes(mode || "")
  );
  if (!base) return false;
  try {
    if (!["https:", "http:"].includes(new URL(process.env.APP_URL!).protocol))
      return false;
  } catch {
    return false;
  }
  return (
    mode !== "live" ||
    !!(
      safeWebUrl(process.env.APP_URL) &&
      process.env.BILLING_LAUNCH_APPROVED === "true" &&
      process.env.BILLING_TAX_REVIEWED === "true" &&
      process.env.BILLING_ENFORCED === "true" &&
      safeWebUrl(process.env.TERMS_URL) &&
      safeWebUrl(process.env.PRIVACY_URL) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.SUPPORT_EMAIL || "")
    )
  );
}
export function entitled(
  row: Pick<BillingRow, "status" | "paid_until"> | undefined,
  now = Date.now(),
) {
  return (
    !!row &&
    row.status === "active" &&
    !!row.paid_until &&
    Date.parse(row.paid_until) > now
  );
}
export async function billingRow(tx: Sql, clinicId: string) {
  await tx.query(
    "INSERT INTO clinic_billing(clinic_id,attempt) VALUES($1,$2) ON CONFLICT(clinic_id) DO NOTHING",
    [clinicId, randomUUID()],
  );
  return (
    await tx.query<BillingRow>(
      "SELECT * FROM clinic_billing WHERE clinic_id=$1 FOR UPDATE",
      [clinicId],
    )
  ).rows[0];
}
export async function billingStatus(user: User) {
  const s = scope(user);
  const row = (
    await (
      await db()
    ).query<BillingRow>(`SELECT * FROM ${s.table} WHERE ${s.key}=$1`, [
      s.id,
    ])
  ).rows[0];
  return {
    configured: billingConfigured(user.role === "PET_OWNER"),
    termsUrl: safeWebUrl(process.env.TERMS_URL),
    privacyUrl: safeWebUrl(process.env.PRIVACY_URL),
    supportEmail: process.env.SUPPORT_EMAIL || null,
    mode: process.env.STRIPE_BILLING_MODE || "unconfigured",
    price: s.cents / 100,
    currency: "USD",
    interval: "month",
    status: row?.status || "not_subscribed",
    active: entitled(row),
    paidUntil: row?.paid_until || null,
    cancelAtPeriodEnd: row?.cancel_at_period_end || false,
    hasCustomer: !!row?.customer_id,
    enforced: user.role !== "PET_OWNER" && process.env.BILLING_ENFORCED === "true",
  };
}
export async function requireSubscription(clinicId: string, tx: Sql) {
  if (process.env.BILLING_ENFORCED !== "true") return;
  const row = (
    await tx.query<BillingRow>(
      "SELECT * FROM clinic_billing WHERE clinic_id=$1",
      [clinicId],
    )
  ).rows[0];
  if (!entitled(row))
    throw new BillingError(
      402,
      "An active clinic subscription is required for new changes. Existing records remain readable.",
    );
}
function configuration(user: User) {
  const s = scope(user);
  if (!billingConfigured(user.role === "PET_OWNER"))
    throw new BillingError(503, "Subscription billing is not configured.");
  const origin = new URL(process.env.APP_URL!).origin;
  if (process.env.STRIPE_BILLING_MODE === "live") {
    if (
      !origin.startsWith("https:") ||
      process.env.BILLING_LAUNCH_APPROVED !== "true" ||
      process.env.BILLING_TAX_REVIEWED !== "true" ||
      !process.env.TERMS_URL ||
      !process.env.PRIVACY_URL ||
      !process.env.SUPPORT_EMAIL
    )
      throw new BillingError(
        503,
        "Live billing setup and launch review are incomplete.",
      );
  }
  return { origin, priceId: s.priceId!, s };
}
export async function checkout(user: User, client = stripeClient()) {
  const { origin, priceId, s } = configuration(user);
  const price = await client.prices.retrieve(priceId);
  if (
    !price.active ||
    price.currency !== "usd" ||
    price.unit_amount !== s.cents ||
    price.recurring?.interval !== "month" ||
    price.recurring.interval_count !== 1 ||
    price.livemode !== (process.env.STRIPE_BILLING_MODE === "live")
  )
    throw new BillingError(
      503,
      "The configured price must match the monthly plan and Stripe mode.",
    );
  // Persist the attempt before any Stripe side effect; a lost response reuses the same key.
  await (
    await db()
  ).query(
    `INSERT INTO ${s.table}(${s.key},attempt) VALUES($1,$2) ON CONFLICT(${s.key}) DO NOTHING`,
    [s.id, randomUUID()],
  );
  return (await db()).transaction(async (tx) => {
    const row = (await tx.query<BillingRow>(`SELECT * FROM ${s.table} WHERE ${s.key}=$1 FOR UPDATE`, [s.id])).rows[0];
    if (row.subscription_id) {
      const existing = await client.subscriptions.retrieve(row.subscription_id);
      if (!["canceled", "incomplete_expired"].includes(existing.status))
        throw new BillingError(
          409,
          "This account already has a subscription. Use Manage subscription.",
        );
    }
    if (row.checkout_id) {
      const previous = await client.checkout.sessions.retrieve(row.checkout_id);
      if (previous.status === "open" && previous.url)
        return { url: previous.url };
      if (previous.status === "complete")
        throw new BillingError(
          409,
          "Checkout is complete. Wait for payment confirmation and refresh subscription status.",
        );
      row.attempt = `renew-${row.checkout_id}`;
      await tx.query(
        `UPDATE ${s.table} SET attempt=$1 WHERE ${s.key}=$2`,
        [row.attempt, s.id],
      );
    }
    if (row.subscription_id && !row.checkout_id) {
      row.attempt = `renew-${row.subscription_id}`;
      await tx.query(`UPDATE ${s.table} SET attempt=$1 WHERE ${s.key}=$2`, [row.attempt,s.id]);
    }
    if (!row.customer_id) {
      const customer = await client.customers.create(
        {
          email: user.email,
          name: user.name,
          metadata: s.metadata,
        },
        { idempotencyKey: (s.key === "clinic_id" ? `pawavet-customer-${s.id}` : `pawavet-owner-customer-${s.id}`) },
      );
      row.customer_id = customer.id;
      await tx.query(
        `UPDATE ${s.table} SET customer_id=$1 WHERE ${s.key}=$2`,
        [customer.id, s.id],
      );
    }
    const session = await client.checkout.sessions.create(
      {
        mode: "subscription",
        customer: row.customer_id,
        line_items: [{ price: priceId, quantity: 1 }],
        client_reference_id: s.id,
        metadata: s.metadata,
        subscription_data: { metadata: s.metadata },
        integration_identifier:
          (s.key === "clinic_id" ? "pawavet_clinic_billing_" : "pawavet_owner_billing_") +
          Array.from(
            createHash("sha256").update(row.attempt).digest().subarray(0, 8),
            (byte) => String.fromCharCode(97 + (byte % 26)),
          ).join(""),
        success_url: `${origin}/?billing=success`,
        cancel_url: `${origin}/?billing=cancelled`,
      },
      { idempotencyKey: `pawavet-checkout-${row.attempt}` },
    );
    if (!session.url)
      throw new BillingError(502, "Checkout did not return a payment page.");
    await tx.query(
      `UPDATE ${s.table} SET checkout_id=$1,checkout_url=$2,checkout_expires=$3 WHERE ${s.key}=$4`,
      [session.id, session.url, session.expires_at, s.id],
    );
    return { url: session.url };
  });
}
export async function portal(user: User, client = stripeClient()) {
  const { origin, s } = configuration(user);
  const row = (
    await (
      await db()
    ).query<BillingRow>(`SELECT * FROM ${s.table} WHERE ${s.key}=$1`, [s.id])
  ).rows[0];
  if (!row?.customer_id)
    throw new BillingError(
      409,
      "No billing account exists yet.",
    );
  const session = await client.billingPortal.sessions.create({
    customer: row.customer_id,
    return_url: `${origin}/?billing=manage`,
  });
  return { url: session.url };
}
function subscriptionId(event: Stripe.Event) {
  const object = event.data.object;
  if (event.type.startsWith("customer.subscription."))
    return (object as Stripe.Subscription).id;
  if (event.type.startsWith("checkout.session.")) {
    const s = (object as Stripe.Checkout.Session).subscription;
    return typeof s === "string" ? s : s?.id;
  }
  if (event.type.startsWith("invoice.")) {
    const s = (object as Stripe.Invoice).parent?.subscription_details
      ?.subscription;
    return typeof s === "string" ? s : s?.id;
  }
}
export async function reconcileEvent(
  event: Stripe.Event,
  client = stripeClient(),
) {
  if (event.livemode !== (process.env.STRIPE_BILLING_MODE === "live"))
    throw new BillingError(400, "Webhook mode mismatch.");
  const id = subscriptionId(event);
  if (
    !id ||
    ![
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "invoice.paid",
      "invoice.payment_failed",
    ].includes(event.type)
  )
    return;
  await (
    await db()
  ).transaction(async (tx) => {
    // A retry either commits both the current state and event ID, or neither.
    const inserted = await tx.query<{ id: string }>(
      "INSERT INTO stripe_events(id) VALUES($1) ON CONFLICT(id) DO NOTHING RETURNING id",
      [event.id],
    );
    if (!inserted.rows.length) return;
    const sub = await client.subscriptions.retrieve(id);
    const customer =
      typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const ownerRow = (await tx.query<BillingRow & {user_id:string}>("SELECT * FROM owner_billing WHERE customer_id=$1 FOR UPDATE", [customer])).rows[0];
    const row = ownerRow || (await tx.query<BillingRow>("SELECT * FROM clinic_billing WHERE customer_id=$1 FOR UPDATE", [customer])).rows[0];
    const table = ownerRow ? "owner_billing" : "clinic_billing";
    const key = ownerRow ? "user_id" : "clinic_id";
    const accountId = ownerRow ? ownerRow.user_id : row?.clinic_id;
    if (!row) return; // Not a subscription created for a PawaVet clinic.
    // Read latest after acquiring the clinic lock: old/reordered events cannot restore stale access.
    const current = await client.subscriptions.retrieve(id);
    if (ownerRow ? current.metadata.ownerUserId !== ownerRow.user_id : current.metadata.clinicId !== row.clinic_id || !!current.metadata.ownerUserId)
      throw new BillingError(400, "Subscription clinic mismatch.");
    if (row.subscription_id && row.subscription_id !== current.id) {
      const old = await client.subscriptions.retrieve(row.subscription_id);
      if (!["canceled", "incomplete_expired"].includes(old.status))
        throw new BillingError(
          409,
          "A different subscription is already linked to this clinic.",
        );
      if (["canceled", "incomplete_expired"].includes(current.status)) return;
    }
    const item = current.items.data[0];
    const valid =
      current.items.data.length === 1 &&
      item?.price.id === (ownerRow ? process.env.STRIPE_OWNER_PRICE_ID : process.env.STRIPE_PRICE_ID) &&
      item.quantity === 1;
    const period = valid ? item.current_period_end : 0;
    await tx.query(
      `UPDATE ${table} SET subscription_id=$1,status=$2,paid_until=$3,cancel_at_period_end=$4,checkout_id=NULL,checkout_url=NULL,checkout_expires=NULL WHERE ${key}=$5`,
      [
        current.id,
        valid ? current.status : "invalid_plan",
        period ? new Date(period * 1000).toISOString() : null,
        current.cancel_at_period_end,
        accountId,
      ],
    );
  });
}

export async function requireOwnerSubscription(user:User, tx:Sql) {
 if(user.role!=="PET_OWNER") throw new BillingError(403,"Owner account required.");
 const row=(await tx.query<BillingRow>("SELECT * FROM owner_billing WHERE user_id=$1",[user.id])).rows[0];
 if(!entitled(row)) throw new BillingError(402,"An active $4.99 owner subscription is required for care plan changes.");
}
