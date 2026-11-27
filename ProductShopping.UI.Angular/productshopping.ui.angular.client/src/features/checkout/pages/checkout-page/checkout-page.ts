import { CurrencyPipe, DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of, Subscription, throwError } from 'rxjs';
import { AuthSession } from '../../../../core/auth/auth-session';
import { CartApi } from '../../../cart/data-access/cart-api';
import { CartStore } from '../../../cart/data-access/cart-store';
import { CartItem } from '../../../cart/models/cart-item';
import { CheckoutApi, checkoutError } from '../../data-access/checkout-api';
import { CheckoutReferenceStore } from '../../data-access/checkout-reference';
import { CheckoutAddress, CheckoutOrder, stripeCheckoutUrl } from '../../models/checkout';

@Component({
  selector: 'app-checkout-page', standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe],
  templateUrl: './checkout-page.html', styleUrl: '../../checkout.css',
})
export class CheckoutPage {
  readonly session = inject(AuthSession);
  private readonly api = inject(CheckoutApi);
  private readonly cartApi = inject(CartApi);
  private readonly cart = inject(CartStore);
  private readonly references = inject(CheckoutReferenceStore);
  private readonly document = inject(DOCUMENT);
  private readRequest?: Subscription;
  private writeRequest?: Subscription;
  readonly items = signal<readonly CartItem[]>([]);
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly submitError = signal<string | null>(null);
  readonly uncertain = signal(false);
  readonly existingOrder = signal<CheckoutOrder | null>(null);
  readonly quantity = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
  readonly total = computed(() => this.items().reduce((sum, item) => sum + item.overallPrice, 0));
  readonly resumeUrl = computed(() => {
    const order = this.existingOrder();
    return order ? this.references.urlFor(order) : null;
  });
  readonly form = inject(FormBuilder).nonNullable.group({
    street: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    buildingNumber: ['', Validators.maxLength(4)],
    apartmentNumber: ['', Validators.maxLength(3)],
    city: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    postalCode: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    country: ['Polska', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    phoneNumber: ['', Validators.maxLength(20)],
  });
  constructor() {
    effect(() => {
      const token = this.session.getToken();
      untracked(() => {
        this.writeRequest?.unsubscribe();
        this.submitError.set(null); this.uncertain.set(false);
        this.form.reset(); this.form.enable({ emitEvent: false });
        this.load(token);
      });
    });
    inject(DestroyRef).onDestroy(() => { this.readRequest?.unsubscribe(); this.writeRequest?.unsubscribe(); });
  }
  invalid(name: keyof typeof this.form.controls): boolean {
    const field = this.form.controls[name];
    return field.invalid && field.touched;
  }
  reload(): void { if (!this.submitting()) this.load(this.session.getToken()); }
  submit(): void {
    const token = this.session.getToken();
    if (!token || this.loading() || this.submitting() || this.loadError() || this.uncertain() || this.existingOrder() || this.items().length === 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const origin = this.document.defaultView?.location.origin;
    if (!origin || origin === 'null') { this.submitError.set('Nie udało się ustalić adresu powrotu do sklepu.'); return; }
    const value = this.form.getRawValue();
    const address: CheckoutAddress = {
      street: value.street.trim(), city: value.city.trim(), postalCode: value.postalCode.trim(), country: value.country.trim(),
      buildingNumber: value.buildingNumber.trim() || null, apartmentNumber: value.apartmentNumber.trim() || null,
      phoneNumber: value.phoneNumber.trim() || null,
    };
    this.submitError.set(null); this.submitting.set(true); this.form.disable({ emitEvent: false });
    this.writeRequest = this.api.createOrder(address, origin).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: order => {
        if (this.session.getToken() !== token) return;
        this.references.save(order); this.existingOrder.set(order); this.items.set([]);
        this.cart.refreshQuantity();
        const url = stripeCheckoutUrl(order.paymentUrl);
        if (!url) { this.submitError.set('Zamówienie utworzono, ale API nie zwróciło poprawnego adresu Stripe. Nie wysyłaj formularza ponownie.'); return; }
        this.openStripe(url);
      },
      error: (error: unknown) => {
        if (this.session.getToken() !== token) return;
        this.submitError.set(checkoutError(error)); this.cart.refreshQuantity();
        const canCorrect = error instanceof HttpErrorResponse && [400, 401, 403, 422].includes(error.status);
        this.uncertain.set(!canCorrect);
        if (canCorrect) this.form.enable({ emitEvent: false });
      },
    });
  }
  resume(): void { const url = this.resumeUrl(); if (url) this.openStripe(url); }
  startSeparateOrder(): void {
    if (this.submitting() || this.items().length === 0) return;
    this.references.clear(); this.existingOrder.set(null); this.submitError.set(null);
    this.form.enable({ emitEvent: false });
  }
  private openStripe(url: string): void {
    try {
      const browser = this.document.defaultView;
      if (!browser) throw new Error('Brak przeglądarki');
      browser.location.assign(url);
    } catch { this.submitError.set('Nie udało się otworzyć Stripe. Użyj przycisku powrotu do płatności.'); }
  }
  private load(token: string | null): void {
    this.readRequest?.unsubscribe();
    this.items.set([]); this.existingOrder.set(null); this.loadError.set(null); this.loading.set(false);
    if (!token) return;
    const reference = this.references.read();
    const previous = reference ? this.api.getOrder(reference.orderId).pipe(catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && [403, 404].includes(error.status)) { this.references.clear(); return of(null); }
      return throwError(() => error);
    })) : of(null);
    this.loading.set(true);
    this.readRequest = forkJoin({ items: this.cartApi.getAllItems(), previous }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: ({ items, previous }) => {
        if (this.session.getToken() !== token) return;
        this.items.set(items);
        if (previous && previous.ownerId === reference?.ownerId && previous.orderStatus === 'Pending') this.existingOrder.set(previous);
        else if (reference) this.references.clear();
      },
      error: (error: unknown) => { if (this.session.getToken() === token) this.loadError.set(checkoutError(error)); },
    });
  }
}
