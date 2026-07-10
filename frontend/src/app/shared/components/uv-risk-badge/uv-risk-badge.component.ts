import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-uv-risk-badge',
  template: `
    <span class="rounded-full px-3 py-1 text-sm font-medium text-white" [class]="colorClass">
      {{ riskLevel || 'unknown' }}
    </span>
  `,
})
export class UvRiskBadgeComponent {
  @Input() riskLevel?: string;

  get colorClass() {
    return {
      low: 'bg-uv-low',
      moderate: 'bg-uv-moderate',
      high: 'bg-uv-high',
      very_high: 'bg-uv-veryHigh',
      extreme: 'bg-uv-extreme',
    }[this.riskLevel ?? ''] ?? 'bg-[var(--uv-text-subtle)]';
  }
}
