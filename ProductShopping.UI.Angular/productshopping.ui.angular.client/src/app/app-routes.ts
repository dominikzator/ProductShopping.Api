import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'products',
    loadComponent: () => import('../features/products/pages/products-page/products-page').then(module => module.ProductsPage),
  },
  {
    path: 'cart',
    loadComponent: () => import('../features/cart/pages/cart-page/cart-page').then(module => module.CartPage),
  },
  {
    path: 'login',
    loadComponent: () => import('../features/auth/pages/login-page/login-page').then(module => module.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () => import('../features/auth/pages/register-page/register-page').then(module => module.RegisterPage),
  },
  {
    path: 'orders',
    loadComponent: () => import('../features/orders/pages/orders-page/orders-page').then(m => m.OrdersPage),
  },
  {
    path: 'checkout',
    loadComponent: () => import('../features/checkout/pages/checkout-page/checkout-page').then(m => m.CheckoutPage),
  },
  ...(['success', 'cancel', 'failure'] as const).map(paymentView => ({
    path: `OrderPayment/${paymentView}`,
    data: { paymentView },
    loadComponent: () => import('../features/checkout/pages/payment-result-page/payment-result-page').then(m => m.PaymentResultPage),
  })),
  { path: '', pathMatch: 'full', redirectTo: 'products' },
  { path: '**', redirectTo: 'products' },
];
