export const PAYMENT_EVENT_TYPES = ["payment_intent.payment_failed", "charge.failed", "customer.subscription.deleted"] as const;
export type PaymentEvent = {
  id: string; type: string; created: number; livemode: boolean;
  data: { object: Record<string, unknown> };
};
type Customer = { id: number; email: string };
function object(value: unknown): Record<string,unknown> {
  return value && typeof value === "object" ? value as Record<string,unknown> : {};
}
function idOf(value: unknown): string | undefined {
  const id = typeof value === "string" ? value : object(value).id;
  return typeof id === "string" ? id : undefined;
}
export function normalizePaymentEvent(event: PaymentEvent, customers: ReadonlyMap<string, Customer>) {
  const raw = event.data.object;
  const customerId = idOf(raw.customer);
  const customer = customerId ? customers.get(customerId) : undefined;
  if (!customer) return null;
  // Charges associated with PaymentIntents are represented by their PI event, avoiding duplicate attempts.
  if (event.type === "charge.failed" && idOf(raw.payment_intent)) return null;
  if (!(PAYMENT_EVENT_TYPES as readonly string[]).includes(event.type)) return null;
  const canceled = event.type === "customer.subscription.deleted";
  const error = object(raw.last_payment_error);
  const declineCode = typeof error.decline_code === "string" ? error.decline_code :
    typeof raw.failure_code === "string" && raw.failure_code === "card_declined" ? raw.failure_code : null;
  const reason = canceled ? "Assinatura encerrada" : declineCode ? "Pagamento recusado" : "Falha de pagamento";
  const amount = !canceled && typeof raw.amount === "number" && Number.isSafeInteger(raw.amount) && raw.amount >= 0 ? raw.amount : null;
  const currency = amount !== null && typeof raw.currency === "string" && /^[a-z]{3}$/i.test(raw.currency) ? raw.currency.toUpperCase() : null;
  return { id:event.id, userId:customer.id, email:customer.email, provider:"Stripe", kind:canceled?"canceled":declineCode?"declined":"failed", reason, amount, currency, createdAt:new Date(event.created*1000).toISOString(), liveMode:event.livemode };
}
