import { Injectable } from '@angular/core';
import { CheckoutOrder, CheckoutReference, stripeCheckoutUrl, validSessionId } from '../models/checkout';

// Osobna referencja dla każdego zamówienia i właściciela.
export function mergePaymentReferences(records: CheckoutReference[], next: CheckoutReference): CheckoutReference[] {
  return [...records.filter(item => item.orderId !== next.orderId || item.ownerId !== next.ownerId), next].slice(-100);
}

@Injectable({ providedIn: 'root' })
export class CheckoutReferenceStore {
  private readonly key = 'product-shopping:checkout:frontend-only:v1';
  private readonly indexKey = 'product-shopping:checkout:orders:v2';
  private current: CheckoutReference | null = null;
  private records: CheckoutReference[] = [];

  read(): CheckoutReference | null {
    try {
      const raw = sessionStorage.getItem(this.key);
      if (!raw) return this.current;
      const value = this.parse(JSON.parse(raw));
      if (value) this.current = value;
      return value ?? this.current;
    } catch { return this.current; }
  }

  referenceFor(order: Pick<CheckoutOrder, 'id' | 'ownerId'>): CheckoutReference | null {
    const latest = this.read();
    if (latest?.orderId === order.id && latest.ownerId === order.ownerId) return latest;
    return this.readRecords().find(item => item.orderId === order.id && item.ownerId === order.ownerId) ?? null;
  }

  save(order: CheckoutOrder): void {
    const previous = this.referenceFor(order);
    const suppliedUrl = stripeCheckoutUrl(order.paymentUrl);
    const paymentUrl = suppliedUrl ?? stripeCheckoutUrl(previous?.paymentUrl);
    const parsedId = paymentUrl ? new URL(paymentUrl).pathname.split('/').find(part => validSessionId(part)) : null;
    // Brak URL w GET nie usuwa wcześniej znanego linku. Dla nowego, innego linku
    // bez parsowalnego ID nie przenosimy identyfikatora starej sesji.
    const sessionId = parsedId ?? (!suppliedUrl || suppliedUrl === previous?.paymentUrl ? previous?.sessionId : null) ?? null;
    const reference: CheckoutReference = { orderId: order.id, ownerId: order.ownerId, paymentUrl, sessionId };
    const latest = this.read();
    const previousRecords = latest ? mergePaymentReferences(this.readRecords(), latest) : this.readRecords();
    this.current = reference;
    this.records = mergePaymentReferences(previousRecords, reference);
    try { sessionStorage.setItem(this.key, JSON.stringify(reference)); } catch { /* Zostaje pamięć karty. */ }
    try { sessionStorage.setItem(this.indexKey, JSON.stringify(this.records)); } catch { /* Zostaje pamięć karty. */ }
  }

  clear(): void {
    // Zachowujemy indeks linków dla strony /orders, także po migracji starego zapisu.
    const latest = this.read();
    if (latest) {
      this.records = mergePaymentReferences(this.readRecords(), latest);
      try { sessionStorage.setItem(this.indexKey, JSON.stringify(this.records)); } catch { /* Pamięć karty. */ }
    }
    this.current = null;
    try { sessionStorage.removeItem(this.key); } catch { /* Bez wpływu na API. */ }
  }

  urlFor(order: CheckoutOrder): string | null {
    return order.orderStatus === 'Pending' ? stripeCheckoutUrl(this.referenceFor(order)?.paymentUrl) : null;
  }

  private readRecords(): CheckoutReference[] {
    try {
      const raw = sessionStorage.getItem(this.indexKey);
      if (raw) {
        const data: unknown = JSON.parse(raw);
        if (Array.isArray(data)) {
          const valid: CheckoutReference[] = [];
          for (const item of data) { const parsed = this.parse(item); if (parsed) valid.push(parsed); }
          this.records = valid.slice(-100);
        }
      }
    } catch { /* Pamięć karty pozostaje dostępna. */ }
    return this.records;
  }

  private parse(value: unknown): CheckoutReference | null {
    if (!value || typeof value !== 'object' || !('orderId' in value) || !('ownerId' in value) ||
        typeof value.orderId !== 'number' || !Number.isSafeInteger(value.orderId) || value.orderId < 1 ||
        typeof value.ownerId !== 'string' || !('paymentUrl' in value)) return null;
    const sessionId = 'sessionId' in value && typeof value.sessionId === 'string' && validSessionId(value.sessionId)
      ? value.sessionId : null;
    return { orderId: value.orderId, ownerId: value.ownerId, paymentUrl: stripeCheckoutUrl(value.paymentUrl), sessionId };
  }
}
