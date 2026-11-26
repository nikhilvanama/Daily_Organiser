import { Component, EventEmitter, inject, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TripService } from '../trip.service';
import { Trip, TripChecklistItem, TripStatus, TRIP_COLUMNS } from '../../../core/models/trip.model';
import { ToastService } from '../../../core/services/toast.service';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'AED', 'SGD'] as const;

@Component({
  selector: 'app-trip-form',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="trip-form">
      <div class="form-group">
        <label class="label">Trip title *</label>
        <input class="input" formControlName="title" placeholder="e.g. Japan in cherry-blossom season" />
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="label">Destination</label>
          <input class="input" formControlName="destination" placeholder="City, country" />
        </div>
        <div class="form-group">
          <label class="label">Status</label>
          <select class="input" formControlName="status">
            @for (s of allStatuses; track s.value) {
              <option [value]="s.value">{{ s.label }}</option>
            }
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="label">Start date</label>
          <input class="input" type="date" formControlName="startDate" />
        </div>
        <div class="form-group">
          <label class="label">End date</label>
          <input class="input" type="date" formControlName="endDate" />
        </div>
      </div>

      @if (form.value.status === 'BOOKED' && !form.value.startDate) {
        <div class="hint warn">Set a start date — booking without dates won't show on your calendar.</div>
      }

      <div class="form-row">
        <div class="form-group">
          <label class="label">Travel companions</label>
          <input class="input" formControlName="companions" placeholder="Solo / With family / etc." />
        </div>
        <div class="form-group">
          <label class="label">Budget</label>
          <div class="combo">
            <input class="input" type="number" min="0" step="100" formControlName="budget" placeholder="0" />
            <select class="input narrow" formControlName="currency">
              @for (c of currencies; track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </div>
        </div>
      </div>

      <div class="form-group">
        <label class="label">Notes & itinerary</label>
        <textarea class="input" formControlName="notes" rows="3" placeholder="Places to visit, notes, inspiration links, food recommendations..."></textarea>
      </div>

      <!-- Simple Checklist -->
      <div class="form-group">
        <label class="label">Checklist ({{ checklist.length }})</label>
        @if (checklist.length > 0) {
          <div class="chk-list">
            @for (item of checklist; track item.id; let i = $index) {
              <div class="chk-item">
                <input
                  type="checkbox"
                  [checked]="item.completed"
                  (change)="toggleItem(i)"
                  class="chk-cb"
                />
                <span class="chk-title" [class.done]="item.completed">{{ item.title }}</span>
                <button type="button" class="chk-del" (click)="removeItem(i)" title="Remove item">×</button>
              </div>
            }
          </div>
        }
        <div class="chk-add-row">
          <input
            type="text"
            class="input chk-input"
            [(ngModel)]="newItemTitle"
            [ngModelOptions]="{standalone: true}"
            placeholder="Add checklist item (tickets, stay, packing...)"
            (keydown.enter)="$event.preventDefault(); addItem()"
          />
          <button type="button" class="btn-ghost sm" (click)="addItem()" [disabled]="!newItemTitle.trim()">+ Add</button>
        </div>
      </div>

      <div class="form-actions">
        @if (trip) {
          <button type="button" class="btn-ghost danger" (click)="deleted.emit()">Delete trip</button>
        }
        <div class="actions-right">
          <button type="button" class="btn-ghost" (click)="cancelled.emit()">Cancel</button>
          <button
            type="submit"
            class="btn-primary"
            (click)="submit()"
            [disabled]="loading"
          >
            @if (loading) {
              <span class="btn-spinner"></span>
              <span>{{ trip ? 'Updating…' : 'Saving…' }}</span>
            } @else {
              <span>{{ trip ? 'Update' : 'Save trip' }}</span>
            }
          </button>
        </div>
      </div>
    </form>
  `,
  styles: [`
    .trip-form { display: flex; flex-direction: column; gap: 1rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.25rem; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .combo { display: flex; gap: 4px; }
    .combo .narrow { width: 90px; flex-shrink: 0; }
    textarea.input { resize: vertical; min-height: 65px; }
    .form-actions { display: flex; gap: 0.75rem; align-items: center; padding-top: 0.5rem; }
    .actions-right { display: flex; gap: 0.75rem; margin-left: auto; }
    .btn-ghost.danger { color: #ef4444; }
    .btn-ghost.danger:hover { background: rgba(239, 68, 68, 0.1); }
    .hint { font-size: 0.78rem; color: var(--text-muted); padding: 6px 10px; border-radius: 6px; background: var(--bg-hover); }
    .hint.warn { color: #d97706; background: rgba(217, 119, 6, 0.1); border: 1px solid rgba(217, 119, 6, 0.25); }

    /* Simple Checklist */
    .chk-list { display: flex; flex-direction: column; gap: 5px; max-height: 180px; overflow-y: auto; }
    .chk-item {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; background: var(--bg-secondary); border-radius: 8px; border: 1px solid var(--border-light);
    }
    .chk-cb { cursor: pointer; accent-color: var(--accent); width: 15px; height: 15px; }
    .chk-title { flex: 1; font-size: 0.82rem; color: var(--text-primary); word-break: break-word; }
    .chk-title.done { text-decoration: line-through; color: var(--text-muted); }
    .chk-del {
      background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 1.1rem;
      padding: 0 4px; line-height: 1; transition: color 0.15s;
    }
    .chk-del:hover { color: #ef4444; }
    .chk-add-row { display: flex; gap: 8px; align-items: center; }
    .chk-input { flex: 1; font-size: 0.82rem; padding: 6px 10px; }

    .sm { font-size: 0.8rem; padding: 0.375rem 0.75rem; }
    @media (max-width: 520px) { .form-row { grid-template-columns: 1fr; } }
  `],
})
export class TripFormComponent implements OnInit, OnChanges {
  @Input() trip: Trip | null = null;
  @Input() defaultStatus: TripStatus | null = null;
  @Output() saved = new EventEmitter<Trip>();
  @Output() cancelled = new EventEmitter<void>();
  @Output() deleted = new EventEmitter<void>();

  private fb = inject(FormBuilder);
  private tripService = inject(TripService);
  private toast = inject(ToastService);

  loading = false;
  allStatuses = TRIP_COLUMNS;
  currencies = CURRENCIES;

  checklist: TripChecklistItem[] = [];
  newItemTitle = '';

  form = this.fb.group({
    title: ['', Validators.required],
    destination: [''],
    status: ['BUCKET' as TripStatus],
    startDate: [''],
    endDate: [''],
    companions: [''],
    budget: [null as number | null],
    currency: ['INR'],
    notes: [''],
  });

  ngOnInit() { this.fillForm(); }
  ngOnChanges(changes: SimpleChanges) {
    if (changes['trip'] || changes['defaultStatus']) this.fillForm();
  }

  private fillForm() {
    if (!this.trip) {
      this.checklist = [];
      this.newItemTitle = '';
      this.form.reset({
        title: '', destination: '',
        status: this.defaultStatus ?? 'BUCKET',
        startDate: '', endDate: '', companions: '',
        budget: null, currency: 'INR', notes: '',
      });
      return;
    }
    this.checklist = this.trip.checklist ? this.trip.checklist.map((c) => ({ ...c })) : [];
    this.form.patchValue({
      title: this.trip.title,
      destination: this.trip.destination ?? '',
      status: this.trip.status === 'CANCELLED' ? 'CANCELLED' as TripStatus : this.trip.status,
      startDate: this.trip.startDate ?? '',
      endDate: this.trip.endDate ?? '',
      companions: this.trip.companions ?? '',
      budget: this.trip.budget,
      currency: this.trip.currency,
      notes: this.trip.notes ?? '',
    });
  }

  addItem() {
    const title = this.newItemTitle.trim();
    if (!title) return;
    this.checklist.push({
      id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      completed: false,
    });
    this.newItemTitle = '';
  }

  toggleItem(index: number) {
    if (this.checklist[index]) {
      this.checklist[index].completed = !this.checklist[index].completed;
    }
  }

  removeItem(index: number) {
    this.checklist.splice(index, 1);
  }

  submit() {
    if (this.loading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please enter a trip title');
      return;
    }
    const rawTitle = this.form.value.title;
    if (!rawTitle || !rawTitle.trim()) {
      this.toast.error('Please enter a trip title');
      return;
    }
    this.loading = true;
    const raw = this.form.value;
    const isEdit = !!(this.trip && this.trip.id);
    const blankOrNull = (v: string | null | undefined) => {
      const trimmed = (v ?? '').trim();
      if (trimmed) return trimmed;
      return isEdit ? null : undefined;
    };

    let budgetVal: number | null | undefined = undefined;
    if (raw.budget !== null && raw.budget !== undefined && raw.budget !== ('' as any)) {
      const num = Number(raw.budget);
      budgetVal = isNaN(num) ? (isEdit ? null : undefined) : num;
    } else if (isEdit) {
      budgetVal = null;
    }

    const dto: any = {
      title: rawTitle.trim(),
      destination: blankOrNull(raw.destination),
      status: raw.status ?? 'BUCKET',
      startDate: raw.startDate ? raw.startDate : (isEdit ? null : undefined),
      endDate: raw.endDate ? raw.endDate : (isEdit ? null : undefined),
      companions: blankOrNull(raw.companions),
      budget: budgetVal,
      currency: raw.currency || 'INR',
      notes: blankOrNull(raw.notes),
      checklist: this.checklist,
    };
    const op$ = isEdit
      ? this.tripService.update(this.trip!.id, dto)
      : this.tripService.create(dto);
    op$.subscribe({
      next: (t) => {
        this.loading = false;
        this.toast.success(isEdit ? 'Trip updated successfully' : 'Trip saved successfully');
        this.saved.emit(t);
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to save trip:', err);
        const msg = err?.error?.message || err?.message || 'Failed to update trip. Please try again.';
        this.toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
      },
    });
  }
}
