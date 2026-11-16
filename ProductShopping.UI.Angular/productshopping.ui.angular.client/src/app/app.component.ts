import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from '../layout/header/header';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header],
  standalone: true,
  template: `
    <app-header />

    <main>
      <router-outlet />
    </main>
  `,
})
export class AppComponent { }
