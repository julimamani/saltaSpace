import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LotsService } from '../core/lots.service';
import { WalletService } from '../core/wallet.service';
import { ApiService } from '../core/api.service';
import { IS_LOCAL_CHAIN } from '../core/config';
import { errorMessage } from '../core/errors';
import type { LotView, Scenario } from '../core/models';
import { dateTime, pct, usd } from '../core/format';
import { StatusBadge } from '../shared/status-badge';

@Component({
  selector: 'app-demo',
  imports: [FormsModule, RouterLink, StatusBadge],
  template: `
    <h1 class="text-3xl font-bold text-stone-900">Panel de demo</h1>
    <p class="mb-6 text-stone-600">Consultá el escenario y su efecto en el pago on-chain.</p>

    @if (error()) { <div class="alert-error mb-4">{{ error() }}</div> }

    <div class="grid gap-6 lg:grid-cols-3">
      <section class="card lg:col-span-1">
        <label class="label" for="lot">Lote</label>
        <select id="lot" class="input mb-4" [ngModel]="selectedId()" (ngModelChange)="select($event)">
          @for (l of lots(); track l.id) { <option [ngValue]="l.id">#{{ l.id }} · {{ l.name }}</option> }
        </select>
        @if (lot(); as l) {
          <div class="mb-3 flex items-center justify-between"><span class="text-sm text-stone-500">Estado</span><app-status-badge [lot]="l" [now]="lotsSvc.chainNow()" /></div>
          <dl class="grid grid-cols-2 gap-y-1.5 text-sm">
            <dt class="text-stone-500">Escenario backend</dt><dd class="text-right font-semibold">{{ scenario() ?? '—' }}</dd>
            <dt class="text-stone-500">NDVI on-chain</dt><dd class="text-right font-medium">{{ l.metrics?.ndvi?.toFixed(3) ?? '—' }}</dd>
            <dt class="text-stone-500">NDWI on-chain</dt><dd class="text-right font-medium">{{ l.metrics?.ndwi?.toFixed(3) ?? '—' }}</dd>
            <dt class="text-stone-500">Días críticos / lluvia vs hist.</dt><dd class="text-right font-medium">{{ l.metrics ? l.metrics.criticalDryDays + ' d · ' + pct(l.metrics.rainVsNormal, 0) : '—' }}</dd>
            <dt class="text-stone-500">Seguro paramétrico</dt><dd class="text-right font-semibold" [class.text-red-700]="l.insurance.triggered">{{ l.insurance.executed ? 'ejecutado' : l.insurance.triggered ? 'TRIGGER activo' : 'sin trigger' }}</dd>
            <dt class="text-stone-500">Riesgo</dt><dd class="text-right font-medium">{{ l.metrics?.riskScore ?? '—' }}</dd>
            <dt class="text-stone-500">Yield index</dt><dd class="text-right font-medium">{{ l.metrics?.yieldIndex?.toFixed(3) ?? '—' }}</dd>
            <dt class="text-stone-500">Pago / token</dt><dd class="text-right font-semibold" [class.text-red-700]="l.preview.drought">{{ usd(l.preview.payoutPerToken) }} USDC</dd>
            <dt class="text-stone-500">Retorno inversor</dt><dd class="text-right font-semibold">{{ pct(l.estimatedReturn) }}</dd>
            <dt class="text-stone-500">Hora de la cadena</dt><dd class="text-right text-xs">{{ dateTime(lotsSvc.chainNow()) }}</dd>
          </dl>
          <a [routerLink]="['/lots', l.id]" class="mt-4 block text-center text-sm font-semibold text-emerald-700 hover:underline">Abrir detalle del lote →</a>
        }
      </section>

      <section class="card lg:col-span-2">
        <h2 class="card-title mb-3">1 · Escenario climático (oráculo)</h2>
        <p class="text-sm text-stone-600">Sólo el operador puede cambiar el escenario desde la API autenticada de Hardhat local. Después de un cambio, recargá esta página para ver el resultado.</p>

        <h2 class="card-title mb-3 mt-6">2 · Ciclo de vida</h2>
        <div class="flex flex-wrap gap-2">
          @if (local) {
            <button class="btn-ghost" (click)="advance(3600)" [disabled]="!!busy()">⏩ +1 hora</button>
            <button class="btn-ghost" (click)="advance(86400 * 30)" [disabled]="!!busy()">⏩ +30 días</button>
            <button class="btn-ghost" (click)="toMaturity()" [disabled]="!!busy() || !lot()">⏩ Ir a la cosecha</button>
          }
          <a class="btn-ghost" [routerLink]="lot() ? ['/lots', lot()!.id] : ['/lots']">Invertir / liberar / repagar / liquidar en el detalle →</a>
        </div>
        @if (!local) {
          <p class="mt-2 text-xs text-stone-500">En una red pública (Fuji o mainnet) no se puede adelantar el tiempo: creá el lote con "plazos cortos para demo" o liquidá con una cuenta con SETTLER_ROLE.</p>
        }

        <div class="mt-6 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
          <p class="mb-1 font-semibold text-stone-800">Guion sugerido</p>
          <ol class="list-decimal space-y-0.5 pl-5">
            <li>Faucet de USDC → invertir hasta completar la meta del lote.</li>
            <li>Liberar fondos al productor.</li>
            <li>Elegir “Sequía”: el pago por token cae por la penalización (NDVI &lt; 0.30 o ≥ 10 días críticos) y se activa el trigger del seguro.</li>
            <li>En el detalle, “Ejecutar cobertura”: el pool paga 20% del capital al lote sin perito (o lo hace <code>settle()</code> solo).</li>
            <li>Elegir “Cosecha excelente”: el pago sube hasta el techo (1.3×).</li>
            <li>Depositar repago → liquidar → cobrar.</li>
          </ol>
        </div>
      </section>
    </div>
  `,
})
export class Demo {
  protected readonly lotsSvc = inject(LotsService);
  private readonly wallet = inject(WalletService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly local = IS_LOCAL_CHAIN;
  protected readonly lots = signal<LotView[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly scenario = signal<Scenario | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly lot = computed(() => this.lots().find((l) => l.id === this.selectedId()) ?? null);
  protected readonly usd = usd;
  protected readonly pct = pct;
  protected readonly dateTime = dateTime;

  constructor() {
    afterNextRender(async () => {
      await this.reload();
      const q = Number(this.route.snapshot.queryParamMap.get('lot'));
      const first = this.lots().find((l) => l.id === q) ?? this.lots()[0];
      if (first) this.select(first.id);
    });
  }

  protected select(id: number): void {
    this.selectedId.set(id);
    this.api.getScenario(id).then((s) => this.scenario.set(s.scenario), () => this.scenario.set(null));
  }

  private async reload(): Promise<void> {
    try {
      this.lots.set(await this.lotsSvc.loadAll());
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async advance(seconds: number): Promise<void> {
    this.busy.set('time');
    try {
      await this.wallet.advanceTime(seconds);
      await this.reload();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(null);
    }
  }

  protected toMaturity(): Promise<void> {
    const l = this.lot();
    if (!l) return Promise.resolve();
    return this.advance(Math.max(1, l.maturity - this.lotsSvc.chainNow() + 1));
  }
}
