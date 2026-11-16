import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, defer, distinctUntilChanged, EMPTY, finalize, map, startWith, Subject, switchMap, tap } from 'rxjs';
import { AuthSession } from '../../../../core/auth/auth-session';
import { CartActionError, CartStore } from '../../../cart/data-access/cart-store';
import { ProductsApi } from '../../data-access/products-api';
import { CategoriesApi } from '../../data-access/categories-api';
import { Product } from '../../models/product';
import { PagedResult } from '../../models/paged-result';
import { ProductsQuery } from '../../models/products-query';

interface ProductCartMessage {
  kind: 'success' | 'error' | 'login-required';
  text: string;
}

function validateRanges(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  const errors: ValidationErrors = {};
  if (value.minPrice != null && value.maxPrice != null && value.minPrice > value.maxPrice) {
    errors['priceRange'] = true;
  }
  if (value.minRating != null && value.maxRating != null && value.minRating > value.maxRating) {
    errors['ratingRange'] = true;
  }
  return Object.keys(errors).length ? errors : null;
}

@Component({
  selector: 'app-products-page',
  standalone: true,
  imports: [CurrencyPipe, DecimalPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './products-page.html',
  styleUrl: './products-page.css',
})
export class ProductsPage implements OnInit {
  readonly cart = inject(CartStore);
  private readonly session = inject(AuthSession);
  private readonly productsApi = inject(ProductsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadRequested = new Subject<void>();

  readonly pagedResult = signal<PagedResult<Product> | null>(null);
  readonly products = computed(() => this.pagedResult()?.data ?? []);
  readonly paginationMetadata = computed(() => this.pagedResult()?.metadata ?? null);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly categories = signal<readonly string[]>([]);
  readonly categoriesLoading = signal(false);
  readonly categoriesError = signal<string | null>(null);
  readonly quantities = signal<Readonly<Record<number, number>>>({});
  readonly cartMessages = signal<Readonly<Record<number, ProductCartMessage>>>({});
  readonly currentQuery = signal<ProductsQuery>({
    pageNumber: 1, pageSize: 12, sortBy: 'Name', sortDescending: false,
  });

  readonly filtersForm = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    categoryName: new FormControl('', { nonNullable: true }),
    minPrice: new FormControl<number | null>(null, Validators.min(0)),
    maxPrice: new FormControl<number | null>(null, Validators.min(0)),
    minRating: new FormControl<number | null>(null, [Validators.min(0), Validators.max(5)]),
    maxRating: new FormControl<number | null>(null, [Validators.min(0), Validators.max(5)]),
    sortBy: new FormControl('Name', { nonNullable: true }),
    sortDescending: new FormControl(false, { nonNullable: true }),
  }, { validators: validateRanges });

  ngOnInit(): void {
    this.loadCategories();

    const query$ = this.route.queryParamMap.pipe(
      map(params => this.readQuery(params)),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      tap(query => {
        const previous = this.currentQuery();
        const withoutPage = (value: ProductsQuery) => ({ ...value, pageNumber: 1 });
        if (JSON.stringify(withoutPage(previous)) !== JSON.stringify(withoutPage(query))) {
          this.pagedResult.set(null);
        }
        this.currentQuery.set(query);
        this.filtersForm.reset({
          search: query.search ?? '',
          categoryName: query.categoryName ?? '',
          minPrice: query.minPrice ?? null,
          maxPrice: query.maxPrice ?? null,
          minRating: query.minRating ?? null,
          maxRating: query.maxRating ?? null,
          sortBy: query.sortBy,
          sortDescending: query.sortDescending,
        }, { emitEvent: false });
      }),
    );

    combineLatest([query$, this.reloadRequested.pipe(startWith(undefined))]).pipe(
      switchMap(([query]) => defer(() => {
        this.isLoading.set(true);
        this.errorMessage.set(null);
        this.cartMessages.set({});
        return this.productsApi.getProducts(query).pipe(
          catchError((error: unknown) => {
            console.error('Nie udało się pobrać produktów:', error);
            this.errorMessage.set('Nie udało się pobrać produktów. Spróbuj ponownie.');
            return EMPTY;
          }),
          finalize(() => this.isLoading.set(false)),
        );
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(response => this.pagedResult.set(response));
  }

  loadCategories(): void {
    if (this.categoriesLoading()) return;
    this.categoriesLoading.set(true);
    this.categoriesError.set(null);
    this.categoriesApi.getCategories().pipe(
      finalize(() => this.categoriesLoading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: categories => this.categories.set(categories),
      error: (error: unknown) => {
        console.error('Nie udało się pobrać kategorii:', error);
        this.categoriesError.set('Nie udało się pobrać kategorii.');
      },
    });
  }

  applyFilters(): void {
    this.filtersForm.markAllAsTouched();
    if (this.filtersForm.invalid) return;
    const value = this.filtersForm.getRawValue();
    this.navigate({
      pageNumber: 1,
      pageSize: this.currentQuery().pageSize,
      search: value.search.trim() || undefined,
      categoryName: value.categoryName || undefined,
      minPrice: value.minPrice ?? undefined,
      maxPrice: value.maxPrice ?? undefined,
      minRating: value.minRating ?? undefined,
      maxRating: value.maxRating ?? undefined,
      sortBy: value.sortBy,
      sortDescending: value.sortDescending,
    });
  }

  clearFilters(): void {
    this.filtersForm.reset();
    this.navigate({ pageNumber: 1, pageSize: this.currentQuery().pageSize, sortBy: 'Name', sortDescending: false });
  }

  goToPage(pageNumber: number): void {
    const pagination = this.paginationMetadata();
    if (!pagination || this.isLoading() || pageNumber < 1 ||
      pageNumber > pagination.totalPages || pageNumber === this.currentQuery().pageNumber) return;
    // Zmiana strony zachowuje zastosowane filtry z URL, nie robocze wartości formularza.
    this.navigate({ ...this.currentQuery(), pageNumber });
  }

  reload(): void {
    this.reloadRequested.next();
  }

  quantityFor(productId: number): number {
    return this.quantities()[productId] ?? 1;
  }

  changeQuantity(productId: number, delta: number): void {
    if (this.cart.isAdding(productId)) return;
    this.quantities.update(values => ({
      ...values, [productId]: Math.max(1, (values[productId] ?? 1) + delta),
    }));
  }

  cartMessageFor(productId: number): ProductCartMessage | undefined {
    return this.cartMessages()[productId];
  }

  addToCart(product: Product): void {
    if (this.cart.isAdding(product.id)) return;
    if (!this.session.getToken()) {
      this.setCartMessage(product.id, {
        kind: 'login-required',
        text: 'Zaloguj się, aby dodać produkt do koszyka.',
      });
      return;
    }
    this.clearCartMessage(product.id);
    const quantity = this.quantityFor(product.id);
    this.cart.addItem({ productId: product.id, quantity }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: item => this.setCartMessage(product.id, {
        kind: 'success',
        text: `Zapisano produkt w koszyku. Ilość tej pozycji: ${item.quantity}.`,
      }),
      error: (error: unknown) => this.setCartMessage(product.id, this.describeCartError(error)),
    });
  }

  private setCartMessage(productId: number, message: ProductCartMessage): void {
    this.cartMessages.update(messages => ({ ...messages, [productId]: message }));
  }

  private clearCartMessage(productId: number): void {
    this.cartMessages.update(messages => {
      const next = { ...messages };
      delete next[productId];
      return next;
    });
  }

  private describeCartError(error: unknown): ProductCartMessage {
    if (error instanceof CartActionError) {
      if (error.kind === 'login-required') {
        return { kind: 'login-required', text: 'Zaloguj się, aby dodać produkt do koszyka.' };
      }
      if (error.kind === 'session-changed') {
        return { kind: 'login-required', text: 'Sesja zmieniła się podczas zapisu. Zaloguj się i sprawdź koszyk przed ponowieniem.' };
      }
      return { kind: 'error', text: error.kind === 'busy' ? 'Trwa już dodawanie tego produktu.' : 'Podaj poprawną, całkowitą ilość większą od zera.' };
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return { kind: 'login-required', text: 'Sesja jest nieważna. Zaloguj się ponownie.' };
      }
      if (error.status === 403) {
        return { kind: 'error', text: 'Twoje konto nie ma uprawnień do dodawania produktów do koszyka.' };
      }
      if (error.status === 0) {
        return { kind: 'error', text: 'Nie można potwierdzić zapisu. Sprawdź połączenie i koszyk przed ponowieniem.' };
      }
      if (error.status === 404) return { kind: 'error', text: 'Nie znaleziono produktu lub koszyka.' };
      if (error.status === 429) return { kind: 'error', text: 'Zbyt wiele prób. Odczekaj chwilę.' };
      if (error.status >= 500) return { kind: 'error', text: 'Nie można potwierdzić zapisu z powodu błędu serwera. Sprawdź koszyk przed ponowieniem.' };
      const problem: unknown = error.error;
      if (problem && typeof problem === 'object' && 'detail' in problem && typeof problem.detail === 'string') {
        return { kind: 'error', text: problem.detail.slice(0, 600) };
      }
    }
    return { kind: 'error', text: 'Nie udało się dodać produktu do koszyka.' };
  }

  private navigate(query: ProductsQuery): void {
    const queryParams: Params = {
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      sortBy: query.sortBy,
      sortDescending: query.sortDescending,
    };
    for (const key of ['search', 'categoryName', 'minPrice', 'maxPrice', 'minRating', 'maxRating'] as const) {
      if (query[key] !== undefined && query[key] !== '') queryParams[key] = query[key];
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'replace',
      preserveFragment: true,
    });
  }

  private readQuery(params: ParamMap): ProductsQuery {
    const positiveInteger = (key: string, fallback: number): number => {
      const value = Number(params.get(key));
      return Number.isSafeInteger(value) && value > 0 ? value : fallback;
    };
    const optionalNumber = (key: string, max = Number.MAX_VALUE): number | undefined => {
      const raw = params.get(key);
      if (raw === null || raw.trim() === '') return undefined;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 && value <= max ? value : undefined;
    };
    let minPrice = optionalNumber('minPrice');
    let maxPrice = optionalNumber('maxPrice');
    let minRating = optionalNumber('minRating', 5);
    let maxRating = optionalNumber('maxRating', 5);
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      minPrice = maxPrice = undefined;
    }
    if (minRating !== undefined && maxRating !== undefined && minRating > maxRating) {
      minRating = maxRating = undefined;
    }
    const sortBy = params.get('sortBy') ?? 'Name';
    return {
      pageNumber: positiveInteger('pageNumber', 1),
      pageSize: positiveInteger('pageSize', 12),
      search: params.get('search')?.trim() || undefined,
      categoryName: params.get('categoryName')?.trim() || undefined,
      minPrice, maxPrice, minRating, maxRating,
      sortBy: ['Name', 'Price', 'Rating', 'Category'].includes(sortBy) ? sortBy : 'Name',
      sortDescending: params.get('sortDescending')?.toLowerCase() === 'true',
    };
  }
}
