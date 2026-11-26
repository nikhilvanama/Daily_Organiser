import { Component, EventEmitter, inject, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TaskService } from '../task.service';
import { Task, PLAN_TYPES, PlanType, Subtask, CreateTaskDto, TaskStatus } from '../../../core/models/task.model';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-task-form',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="plan-form">
      <!-- Plan Type Selector -->
      <div class="type-selector">
        @for (t of planTypes; track t.value) {
          <button type="button" class="type-btn" [class.active]="selectedType === t.value"
            [style.--type-color]="t.color" (click)="selectType(t.value)">
            <span class="type-icon">{{ t.icon }}</span>
            <span>{{ t.label }}</span>
          </button>
        }
      </div>

      <!-- Title — always shown -->
      <div class="form-group">
        <label class="label">Title *</label>
        <input class="input" formControlName="title" [placeholder]="titlePlaceholder" />
      </div>

      <!-- Description — always shown -->
      <div class="form-group">
        <label class="label">Description</label>
        <textarea class="input" formControlName="description" rows="2" [placeholder]="descPlaceholder"></textarea>
      </div>

      <!-- ═══ TASK fields ═══ -->
      @if (selectedType === 'task') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Priority</label>
            <select class="input" formControlName="priority">
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label">Start Time</label>
            <input class="input" type="time" formControlName="startTime" />
          </div>
          <div class="form-group">
            <label class="label">End Time</label>
            <input class="input" type="time" formControlName="endTime" />
          </div>
        </div>
      }

      <!-- ═══ TRIP fields ═══ -->
      @if (selectedType === 'trip') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Start Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">End Date</label>
            <input class="input" type="date" formControlName="endDate" />
          </div>
        </div>
        <div class="form-group">
          <label class="label">Destination / Location</label>
          <input class="input" formControlName="location" placeholder="e.g. Kedarnath, Goa, Manali..." />
        </div>
        <div class="form-group">
          <label class="label">Priority</label>
          <select class="input" formControlName="priority">
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
        </div>
      }

      <!-- ═══ TRAIN fields ═══ -->
      @if (selectedType === 'train') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Journey Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Arrival Date</label>
            <input class="input" type="date" formControlName="endDate" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label">Departure Time</label>
            <input class="input" type="time" formControlName="departureTime" />
          </div>
          <div class="form-group">
            <label class="label">Arrival Time</label>
            <input class="input" type="time" formControlName="endTime" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label">From</label>
            <input class="input" formControlName="boardingStation" placeholder="e.g. Secunderabad, MGBS" />
          </div>
          <div class="form-group">
            <label class="label">To</label>
            <input class="input" formControlName="destinationStation" placeholder="e.g. Haridwar, Ameerpet" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label">Travel Type</label>
            <select class="input" formControlName="trainNumber">
              <option value="">Select type</option>
              <option value="Train">Train</option>
              <option value="Bus">Bus</option>
              <option value="Flight">Flight</option>
              <option value="Car">Car</option>
            </select>
          </div>
          <div class="form-group">
            <label class="label">Priority</label>
            <select class="input" formControlName="priority">
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
      }

      <!-- ═══ DINNER fields ═══ -->
      @if (selectedType === 'dinner') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Time</label>
            <input class="input" type="time" formControlName="startTime" />
          </div>
        </div>
        <div class="form-group">
          <label class="label">Place / Restaurant</label>
          <input class="input" formControlName="location" placeholder="e.g. Paradise Biryani, Starbucks, Home..." />
        </div>
      }

      <!-- ═══ MEETING fields ═══ -->
      @if (selectedType === 'meeting') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Priority</label>
            <select class="input" formControlName="priority">
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label">Start Time</label>
            <input class="input" type="time" formControlName="startTime" />
          </div>
          <div class="form-group">
            <label class="label">End Time</label>
            <input class="input" type="time" formControlName="endTime" />
          </div>
        </div>
        <div class="form-group">
          <label class="label">Location / Office</label>
          <input class="input" formControlName="location" placeholder="e.g. Conference Room A, Office..." />
        </div>
        <div class="form-group">
          <label class="label">Meeting Link</label>
          <input class="input" formControlName="meetingLink" placeholder="e.g. https://meet.google.com/..." />
        </div>
      }

      <!-- ═══ EVENT / OUTING / HEALTH / CELEBRATION fields (same shape: date, time, venue, priority) ═══ -->
      @if (selectedType === 'event' || selectedType === 'outing' || selectedType === 'health' || selectedType === 'celebration') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Time</label>
            <input class="input" type="time" formControlName="startTime" />
          </div>
        </div>
        <div class="form-group">
          <label class="label">Venue / Location</label>
          <input class="input" formControlName="location" [placeholder]="locationPlaceholder" />
        </div>
        <div class="form-group">
          <label class="label">Priority</label>
          <select class="input" formControlName="priority">
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
        </div>
      }

      <!-- ═══ REMINDER fields ═══ -->
      @if (selectedType === 'reminder') {
        <div class="form-row">
          <div class="form-group">
            <label class="label">Date</label>
            <input class="input" type="date" formControlName="dueDate" />
          </div>
          <div class="form-group">
            <label class="label">Time</label>
            <input class="input" type="time" formControlName="startTime" />
          </div>
        </div>
      }

      <!-- Category + Status — always shown -->
      <div class="form-row">
        <div class="form-group">
          <label class="label">Category</label>
          <input class="input" formControlName="categoryId" placeholder="e.g. Work, Personal, Travel..." />
        </div>
        <div class="form-group">
          <label class="label">Status</label>
          <select class="input" formControlName="status">
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      <!-- Checklist / Subtasks -->
      <div class="checklist-section">
        <label class="label">Checklist / Subtasks ({{ subtasks.length }})</label>
        @if (subtasks.length > 0) {
          <div class="subtask-list">
            @for (st of subtasks; track st.id; let i = $index) {
              <div class="subtask-item">
                <input type="checkbox" [checked]="st.completed" (change)="toggleSubtask(i)" class="subtask-cb" />
                <span class="subtask-title" [class.done]="st.completed">{{ st.title }}</span>
                <button type="button" class="subtask-del" (click)="removeSubtask(i)" title="Remove item">×</button>
              </div>
            }
          </div>
        }
        <div class="subtask-add-row">
          <input
            type="text"
            class="input subtask-input"
            [(ngModel)]="newSubtaskTitle"
            [ngModelOptions]="{standalone: true}"
            placeholder="Add subtask or checklist item..."
            (keydown.enter)="$event.preventDefault(); addSubtask()"
          />
          <button type="button" class="btn-ghost sm" (click)="addSubtask()" [disabled]="!newSubtaskTitle.trim()">+ Add</button>
        </div>
      </div>

      <div class="form-actions">
        <button type="button" class="btn-ghost" (click)="cancelled.emit()">Cancel</button>
        <button
          type="submit"
          class="btn-primary"
          (click)="submit()"
          [disabled]="loading"
        >
          @if (loading) {
            <span class="btn-spinner"></span>
            <span>{{ task?.id ? 'Updating...' : 'Saving...' }}</span>
          } @else {
            <span>{{ task?.id ? 'Update Plan' : 'Add Plan' }}</span>
          }
        </button>
      </div>
    </form>
  `,
  styles: [`
    .plan-form { display: flex; flex-direction: column; gap: 1rem; }
    .type-selector { display: flex; gap: 6px; flex-wrap: wrap; }
    .type-btn {
      display: flex; align-items: center; gap: 5px;
      padding: 6px 12px; border-radius: 20px;
      font-size: 0.78rem; font-weight: 500; cursor: pointer;
      border: 1.5px solid var(--border); background: transparent;
      color: var(--text-secondary); transition: all 0.15s; font-family: inherit;
    }
    .type-btn:hover { border-color: var(--type-color); color: var(--type-color); }
    .type-btn.active { background: var(--type-color); color: #fff; border-color: var(--type-color); }
    .type-icon { font-size: 0.85rem; }
    .form-group { display: flex; flex-direction: column; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    textarea.input { resize: vertical; min-height: 60px; }
    .checklist-section { display: flex; flex-direction: column; gap: 6px; }
    .subtask-list { display: flex; flex-direction: column; gap: 5px; max-height: 160px; overflow-y: auto; }
    .subtask-item {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; background: var(--bg-secondary); border-radius: 8px; border: 1px solid var(--border-light);
    }
    .subtask-cb { cursor: pointer; accent-color: var(--accent); width: 15px; height: 15px; }
    .subtask-title { flex: 1; font-size: 0.82rem; color: var(--text-primary); word-break: break-word; }
    .subtask-title.done { text-decoration: line-through; color: var(--text-muted); }
    .subtask-del {
      background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 1.1rem;
      padding: 0 4px; line-height: 1; border-radius: 4px;
    }
    .subtask-del:hover { color: #ef4444; }
    .subtask-add-row { display: flex; gap: 8px; }
    .subtask-input { flex: 1; font-size: 0.82rem; padding: 6px 10px; }
    .form-actions { display: flex; gap: 10px; justify-content: flex-end; padding-top: 4px; }
  `],
})
export class TaskFormComponent implements OnInit, OnChanges {
  @Input() task: Task | null = null;
  @Output() saved = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  private fb = inject(FormBuilder);
  private taskService = inject(TaskService);
  private toast = inject(ToastService);
  planTypes = PLAN_TYPES;

  loading = false;
  selectedType: PlanType = 'task';
  subtasks: Subtask[] = [];
  newSubtaskTitle = '';

  form = this.fb.group({
    title: ['', Validators.required],
    description: [''],
    type: ['task'],
    priority: ['MEDIUM'],
    status: ['TODO'],
    dueDate: [''],
    endDate: [''],
    startTime: [''],
    endTime: [''],
    location: [''],
    boardingStation: [''],
    destinationStation: [''],
    trainNumber: [''],
    departureTime: [''],
    meetingLink: [''],
    categoryId: [''],
  });

  // Dynamic placeholders based on type
  get titlePlaceholder(): string {
    const map: Record<string, string> = {
      task: "What's the plan?",
      trip: 'Trip name (e.g. Kedarnath Trip)',
      train: 'Journey name (e.g. Train to Delhi, Bus to Office)',
      dinner: 'Food plan (e.g. Lunch at Paradise, Breakfast at Cafe)',
      meeting: 'Meeting title (e.g. Sprint Review)',
      event: 'Event name (e.g. Tech Conference)',
      reminder: 'Remind me to...',
      outing: 'Outing plan (e.g. Movie with friends, Mall visit)',
      health: 'Health plan (e.g. Dentist appointment, Full body checkup)',
      celebration: 'Occasion (e.g. Birthday party, Wedding, Festival)',
    };
    return map[this.selectedType] || "What's the plan?";
  }

  get locationPlaceholder(): string {
    const map: Record<string, string> = {
      event: 'e.g. HICC, Madhapur...',
      outing: 'e.g. PVR Kukatpally, GVK Mall...',
      health: 'e.g. Apollo Clinic, KIMS...',
      celebration: 'e.g. Function hall, Home...',
    };
    return map[this.selectedType] || 'Where?';
  }

  get descPlaceholder(): string {
    const map: Record<string, string> = {
      task: 'Optional details...',
      trip: 'Trip details, who is going, budget...',
      train: 'PNR, seat number, ticket details...',
      dinner: 'With whom, meal type, special occasion...',
      meeting: 'Agenda, topics to discuss...',
      event: 'Event details, tickets, dress code...',
      reminder: 'Additional notes...',
      outing: 'Who is coming, tickets, plan...',
      health: 'Doctor name, symptoms, reports to carry...',
      celebration: 'Gift ideas, guests, arrangements...',
    };
    return map[this.selectedType] || 'Optional details...';
  }

  selectType(type: PlanType) {
    this.selectedType = type;
    this.form.patchValue({ type });
  }

  ngOnInit() { this.fillForm(); }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['task']) this.fillForm();
  }

  addSubtask() {
    const title = this.newSubtaskTitle.trim();
    if (!title) return;
    this.subtasks.push({
      id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      title,
      completed: false,
    });
    this.newSubtaskTitle = '';
  }

  toggleSubtask(index: number) {
    if (this.subtasks[index]) {
      this.subtasks[index].completed = !this.subtasks[index].completed;
    }
  }

  removeSubtask(index: number) {
    this.subtasks.splice(index, 1);
  }

  private fillForm() {
    if (this.task && this.task.id) {
      this.selectedType = (this.task.type as PlanType) || 'task';
      this.subtasks = (this.task.subtasks || []).map(s => ({ ...s }));
      this.newSubtaskTitle = '';
      this.form.patchValue({
        title: this.task.title,
        description: this.task.description ?? '',
        type: this.task.type ?? 'task',
        priority: this.task.priority,
        status: this.task.status,
        dueDate: this.task.dueDate ? this.task.dueDate.split('T')[0] : '',
        endDate: this.task.endDate ? this.task.endDate.split('T')[0] : '',
        startTime: this.task.startTime ?? '',
        endTime: this.task.endTime ?? '',
        location: this.task.location ?? '',
        boardingStation: this.task.boardingStation ?? '',
        destinationStation: this.task.destinationStation ?? '',
        trainNumber: this.task.trainNumber ?? '',
        departureTime: this.task.departureTime ?? '',
        meetingLink: this.task.meetingLink ?? '',
        categoryId: this.task.categoryId ?? '',
      });
    } else {
      const defaultStatus = (this.task?.status as TaskStatus) || 'TODO';
      this.selectedType = 'task';
      this.subtasks = [];
      this.newSubtaskTitle = '';
      this.form.reset({
        title: '', description: '', type: 'task', priority: 'MEDIUM',
        status: defaultStatus, dueDate: '', endDate: '', startTime: '', endTime: '',
        location: '', boardingStation: '', destinationStation: '', trainNumber: '',
        departureTime: '', meetingLink: '', categoryId: '',
      });
    }
  }

  submit() {
    if (this.loading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please enter a plan title');
      return;
    }
    const rawTitle = this.form.value.title;
    if (!rawTitle || !rawTitle.trim()) {
      this.toast.error('Please enter a plan title');
      return;
    }

    this.loading = true;
    const v = this.form.value;
    const isEdit = !!(this.task && this.task.id);
    const cleanField = (val: string | null | undefined) => (val && val.trim()) ? val.trim() : (isEdit ? null : undefined);

    const dto: any = {
      title: rawTitle.trim(),
      description: cleanField(v.description),
      type: (v.type as PlanType) || this.selectedType || 'task',
      priority: (v.priority as any) || 'MEDIUM',
      status: (v.status as any) || 'TODO',
      dueDate: v.dueDate ? v.dueDate : (isEdit ? null : undefined),
      endDate: v.endDate ? v.endDate : (isEdit ? null : undefined),
      startTime: v.startTime ? v.startTime : (isEdit ? null : undefined),
      endTime: v.endTime ? v.endTime : (isEdit ? null : undefined),
      location: cleanField(v.location),
      boardingStation: cleanField(v.boardingStation),
      destinationStation: cleanField(v.destinationStation),
      trainNumber: cleanField(v.trainNumber),
      departureTime: v.departureTime ? v.departureTime : (isEdit ? null : undefined),
      meetingLink: cleanField(v.meetingLink),
      categoryId: cleanField(v.categoryId),
      subtasks: this.subtasks ?? [],
    };

    const req = isEdit
      ? this.taskService.update(this.task!.id, dto)
      : this.taskService.create(dto);

    req.subscribe({
      next: () => {
        this.loading = false;
        this.toast.success(isEdit ? 'Plan updated successfully' : 'Plan created successfully');
        // Reset form after save so reopening shows a clean form
        this.selectedType = 'task';
        this.subtasks = [];
        this.newSubtaskTitle = '';
        this.form.reset({
          title: '', description: '', type: 'task', priority: 'MEDIUM',
          status: 'TODO', dueDate: '', endDate: '', startTime: '', endTime: '',
          location: '', boardingStation: '', destinationStation: '', trainNumber: '',
          departureTime: '', meetingLink: '', categoryId: '',
        });
        this.saved.emit();
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to save plan:', err);
        const errVal = err?.error?.message || err?.message || 'Failed to save plan. Please try again.';
        this.toast.error(Array.isArray(errVal) ? errVal.join(', ') : errVal);
      },
    });
  }
}
