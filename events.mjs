// PROTÓTIPO ISOLADO: somente dados normalizados e confirmados pelo servidor.
// Não importa código da plataforma, não abre conexão e não altera pagamentos.
import { createHash } from 'node:crypto';

const labels = Object.freeze({
  signup: 'Novo usuário cadastrado',
  subscription: 'Nova assinatura contratada',
  credit_pack: 'Pacote de crédito',
  creative_pack: 'Pacote de criativo',
  video_pack: 'Pacote de vídeo com efeito'
});
const stripeTypes = new Map([['credit_pack','credit_pack'],['credit_purchase','credit_pack'],['creative_pack','creative_pack'],['video_pack','video_pack']]);
const playTypes = new Map([['credits','credit_pack'],['images','creative_pack'],['videos','video_pack']]);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const positivePayment = event => Number.isSafeInteger(event.amountMinor) && event.amountMinor > 0 && /^[A-Z]{3}$/.test(event.currency ?? '');

export function classify(event, activationTime) {
  if (!event || event.serverVerified !== true || event.environment !== 'live' || event.owner === true) return null;
  const timestamp = Date.parse(event.occurredAt);
  if (!Number.isFinite(timestamp) || timestamp < activationTime) return null;
  let kind, sourceId;
  switch (event.source) {
    case 'clerk':
      if (event.type !== 'registration' || event.emailVerified !== true || !nonempty(event.userId)) return null;
      kind = 'signup'; sourceId = event.userId; break;
    case 'stripe':
      if (!positivePayment(event) || !nonempty(event.id)) return null;
      if (event.type === 'invoice' && event.status === 'paid' && event.billingReason === 'subscription_create' && nonempty(event.subscriptionId)) {
        kind = 'subscription'; sourceId = event.subscriptionId;
      } else if (event.type === 'checkout' && event.mode === 'payment' && event.status === 'complete' && event.paymentStatus === 'paid') {
        kind = stripeTypes.get(event.packageType); sourceId = event.id;
      }
      break;
    case 'google_play':
      if (!nonempty(event.orderId) || event.paymentConfirmed !== true || !positivePayment(event)) return null;
      if (event.type === 'subscription' && event.firstPaidOrder === true && nonempty(event.subscriptionId)) {
        kind = 'subscription'; sourceId = event.subscriptionId;
      } else if (event.type === 'one_time' && event.googleState === 'PURCHASED') {
        kind = playTypes.get(event.entitlementType); sourceId = event.orderId;
      }
      break;
    default: return null;
  }
  if (!kind || !sourceId) return null;
  const key = createHash('sha256').update(event.source + ':' + kind + ':' + sourceId).digest('hex');
  return Object.freeze({ key, kind, title: 'IAttom Assist • ' + labels[kind],
    body: kind === 'signup' ? 'Cadastro confirmado. Consulte o aplicativo.' : 'Pagamento confirmado. Consulte o aplicativo.',
    tag: 'iattom-alerta-' + key.slice(0,32) });
}

// O armazenamento definitivo da fila precisa impor UNIQUE(event_key, device_id).
// Este adaptador em memória é explicitamente apenas para testes locais.
export function createDryRunObserver({ activationTime, enqueue }) {
  if (!Number.isFinite(activationTime) || typeof enqueue !== 'function') throw new Error('Configuração inválida');
  const seen = new Set();
  return async function observe(event) {
    const msg = classify(event, activationTime);
    if (!msg || seen.has(msg.key)) return false;
    seen.add(msg.key);
    try { await enqueue(msg); return true; }
    catch (error) { seen.delete(msg.key); throw error; }
  };
}
