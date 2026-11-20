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
  { path: '', pathMatch: 'full', redirectTo: 'products' },
  { path: '**', redirectTo: 'products' },
];
