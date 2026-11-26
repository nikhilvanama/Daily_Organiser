// Import ForbiddenException to block access when a user tries to modify another user's task
// Import Injectable to register this service in NestJS dependency injection
// Import NotFoundException when a requested task does not exist in the database
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
// Import FirebaseService to perform CRUD operations on tasks in the Firebase Realtime Database
import { FirebaseService } from '../prisma/firebase.service';
// Import CreateTaskDto which defines and validates the fields for creating a new task (title, type, priority, dueDate, etc.)
import { CreateTaskDto } from './dto/create-task.dto';
// Import UpdateTaskDto which extends CreateTaskDto with all fields optional for partial updates
import { UpdateTaskDto } from './dto/update-task.dto';
import { slugify, UUID_RE } from '../common/slugify';
// Import randomUUID to generate unique task IDs since Firebase Realtime Database doesn't auto-generate UUIDs
import { randomUUID } from 'crypto';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';

@Injectable()
export class TasksService {
  constructor(
    private firebase: FirebaseService,
    private gcalService: GoogleCalendarService,
  ) {}

  // Auto-update task status based on current date/time:
  // - TODO → IN_PROGRESS when the plan's start date/time arrives
  // - IN_PROGRESS → DONE when the plan's end date/time passes
  private async autoCompleteExpired(userId: string): Promise<void> {
    const now = new Date();
    const allTasks = await this.firebase.getList<any>('tasks');
    const userTasks = allTasks.filter(
      (t: any) => t.userId === userId && t.status !== 'DONE' && t.status !== 'CANCELLED' && t.dueDate,
    );

    for (const task of userTasks) {
      const startDateTime = this.getTaskStartDateTime(task);
      const endDateTime = this.getTaskEndDateTime(task);

      if (endDateTime && endDateTime < now) {
        // Plan has ended → mark as DONE
        await this.firebase.update(`tasks/${task.id}`, {
          status: 'DONE',
          completedAt: endDateTime.toISOString(),
        });
      } else if (task.status === 'TODO' && startDateTime && startDateTime <= now) {
        // Plan has started but not ended → mark as IN_PROGRESS
        await this.firebase.update(`tasks/${task.id}`, {
          status: 'IN_PROGRESS',
        });
      }
    }
  }

  // Calculate when a task/plan STARTS based on its type
  private getTaskStartDateTime(task: any): Date | null {
    if (!task.dueDate) return null;
    const date = task.dueDate.split('T')[0];

    switch (task.type) {
      case 'trip':
        // Trip starts at beginning of start date
        return new Date(date + 'T00:00:00');

      case 'train':
        // Train starts at departure time
        if (task.departureTime) return new Date(date + 'T' + task.departureTime + ':00');
        return new Date(date + 'T00:00:00');

      case 'dinner':
        // Dinner starts at the reserved time
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T18:00:00'); // default 6 PM

      case 'meeting':
        // Meeting starts at start time
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T00:00:00');

      case 'event':
        // Event starts at start time
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T00:00:00');

      case 'reminder':
        // Reminder triggers at the set time
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T00:00:00');

      case 'task':
      default:
        // Task starts at start time or beginning of day
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T00:00:00');
    }
  }

  // Calculate the effective end date/time for a task based on its type
  private getTaskEndDateTime(task: any): Date | null {
    if (!task.dueDate) return null;
    const date = task.dueDate.split('T')[0]; // YYYY-MM-DD

    switch (task.type) {
      case 'trip':
        // Trip: use endDate if available, otherwise dueDate end of day
        if (task.endDate) return new Date(task.endDate.split('T')[0] + 'T23:59:59');
        return new Date(date + 'T23:59:59');

      case 'train':
        // Train: use departureTime + 30min buffer, or dueDate end of day
        if (task.departureTime) {
          const dt = new Date(date + 'T' + task.departureTime + ':00');
          dt.setMinutes(dt.getMinutes() + 30); // 30min after departure
          return dt;
        }
        return new Date(date + 'T23:59:59');

      case 'dinner':
        // Dinner: use startTime + 2 hours, or end of day
        if (task.startTime) {
          const dt = new Date(date + 'T' + task.startTime + ':00');
          dt.setHours(dt.getHours() + 2); // 2 hours for dinner
          return dt;
        }
        return new Date(date + 'T23:59:59');

      case 'meeting':
        // Meeting: use endTime, or startTime + 1 hour, or end of day
        if (task.endTime) return new Date(date + 'T' + task.endTime + ':00');
        if (task.startTime) {
          const dt = new Date(date + 'T' + task.startTime + ':00');
          dt.setHours(dt.getHours() + 1);
          return dt;
        }
        return new Date(date + 'T23:59:59');

      case 'event':
        // Event: use startTime + 3 hours, or end of day
        if (task.startTime) {
          const dt = new Date(date + 'T' + task.startTime + ':00');
          dt.setHours(dt.getHours() + 3);
          return dt;
        }
        return new Date(date + 'T23:59:59');

      case 'reminder':
        // Reminder: use startTime exactly, or end of day
        if (task.startTime) return new Date(date + 'T' + task.startTime + ':00');
        return new Date(date + 'T23:59:59');

      case 'task':
      default:
        // Task: use endTime, or startTime + 1h, or end of day
        if (task.endTime) return new Date(date + 'T' + task.endTime + ':00');
        if (task.startTime) {
          const dt = new Date(date + 'T' + task.startTime + ':00');
          dt.setHours(dt.getHours() + 1);
          return dt;
        }
        return new Date(date + 'T23:59:59');
    }
  }

  async findAll(userId: string, query: Record<string, string>) {
    // Auto-complete expired tasks before fetching
    await this.autoCompleteExpired(userId);
    const { status, priority, categoryId, type } = query;
    let tasks = await this.firebase.getList<any>('tasks');
    // Filter to only include tasks belonging to the authenticated user
    tasks = tasks.filter((t: any) => t.userId === userId);
    // Apply optional status filter (e.g., TODO, IN_PROGRESS, DONE) if provided in the query string
    if (status) tasks = tasks.filter((t: any) => t.status === status);
    // Apply optional priority filter (e.g., LOW, MEDIUM, HIGH) if provided in the query string
    if (priority) tasks = tasks.filter((t: any) => t.priority === priority);
    // Apply optional categoryId filter to show tasks from a specific category
    if (categoryId) tasks = tasks.filter((t: any) => t.categoryId === categoryId);
    // Apply optional type filter (e.g., task, trip, train, dinner, meeting) if provided in the query string
    if (type) tasks = tasks.filter((t: any) => t.type === type);

    // Prioritize tomorrow's plans first, followed by today's plans, other upcoming plans chronologically,
    // overdue plans, plans without due dates (newest first), and finally completed (DONE) plans at the bottom.
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const tomDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomStr = `${tomDate.getFullYear()}-${pad(tomDate.getMonth() + 1)}-${pad(tomDate.getDate())}`;

    const getRank = (t: any) => {
      if (t.status === 'DONE') return 5;
      if (!t.dueDate) return 4;
      const d = String(t.dueDate).split('T')[0];
      if (d === tomStr) return 0; // Tomorrow's plan: #1 priority
      if (d === todayStr) return 1; // Today's plan: #2 priority
      if (d > tomStr) return 2; // Upcoming plans after tomorrow
      return 3; // Overdue / past active plans
    };

    tasks.sort((a: any, b: any) => {
      const rankA = getRank(a);
      const rankB = getRank(b);
      if (rankA !== rankB) return rankA - rankB;

      // DONE plans sink to bottom: most recently completed / latest date first
      if (rankA === 5) {
        const dateA = a.dueDate ? new Date(a.dueDate).getTime() : (a.updatedAt ? new Date(a.updatedAt).getTime() : 0);
        const dateB = b.dueDate ? new Date(b.dueDate).getTime() : (b.updatedAt ? new Date(b.updatedAt).getTime() : 0);
        return dateB - dateA;
      }

      // Tomorrow (0) and Today (1): sort by startTime earliest first, then newest created
      if (rankA === 0 || rankA === 1) {
        const timeA = a.startTime || '';
        const timeB = b.startTime || '';
        if (timeA && timeB && timeA !== timeB) return timeA.localeCompare(timeB);
        if (timeA && !timeB) return -1;
        if (!timeA && timeB) return 1;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }

      // Upcoming after tomorrow (2) and Overdue (3): sort chronologically (earliest first)
      if (rankA === 2 || rankA === 3) {
        const dateDiff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        if (dateDiff !== 0) return dateDiff;
        const timeA = a.startTime || '';
        const timeB = b.startTime || '';
        if (timeA && timeB && timeA !== timeB) return timeA.localeCompare(timeB);
        return 0;
      }

      // No due date (4): newest created first
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return this.withCategories(tasks);
  }

  async findToday(userId: string) {
    await this.autoCompleteExpired(userId);
    const today = new Date().toISOString().split('T')[0];
    let tasks = await this.firebase.getList<any>('tasks');
    // Filter to only include tasks that belong to the user AND have a dueDate starting with today's date
    tasks = tasks.filter((t: any) => t.userId === userId && t.dueDate && t.dueDate.startsWith(today));
    // Attach category data to each task and return
    return this.withCategories(tasks);
  }

  // Retrieves all incomplete tasks for the authenticated user due within the next 7 days (upcoming view)
  async findUpcoming(userId: string) {
    // Get the current date/time for the start of the upcoming window
    const now = new Date();
    // Calculate the date 7 days from now for the end of the upcoming window
    const weekLater = new Date();
    weekLater.setDate(weekLater.getDate() + 7);
    // Fetch all tasks from Firebase
    let tasks = await this.firebase.getList<any>('tasks');
    // Filter tasks to those belonging to the user, not yet done, and with a dueDate within the next 7 days
    tasks = tasks.filter((t: any) => {
      // Exclude tasks from other users, tasks without a due date, and already completed tasks
      if (t.userId !== userId || !t.dueDate || t.status === 'DONE') return false;
      // Parse the task's due date to compare against the 7-day window
      const d = new Date(t.dueDate);
      // Include only tasks due between now and 7 days from now
      return d >= now && d <= weekLater;
    });
    // Attach category data to each task and return
    return this.withCategories(tasks);
  }

  // Retrieves a single task by ID, verifying that it belongs to the authenticated user
  async findOne(userId: string, idOrSlug: string) {
    if (UUID_RE.test(idOrSlug)) {
      const task = await this.firebase.get<any>(`tasks/${idOrSlug}`);
      if (task && task.userId === userId) return this.withCategory(task);
    }
    const all = await this.firebase.getList<any>('tasks');
    const task = all.find((t: any) => t.userId === userId && slugify(t.title) === idOrSlug);
    if (!task) throw new NotFoundException('Task not found');
    return this.withCategory(task);
  }

  // Creates a new task (or trip/train/dinner/meeting) for the authenticated user
  async create(userId: string, dto: CreateTaskDto) {
    // Generate a unique UUID for the new task
    const id = randomUUID();
    // Build the complete task record with all fields, using sensible defaults for optional fields
    const task = {
      id, // Unique task identifier used as the Firebase key
      title: dto.title, // Task title/name (required)
      description: dto.description ?? null, // Optional detailed description of the task
      type: dto.type ?? 'task', // Task type: task, trip, train, dinner, meeting, event, or reminder
      status: dto.status ?? 'TODO', // Current status: TODO, IN_PROGRESS, or DONE
      priority: dto.priority ?? 'MEDIUM', // Priority level: LOW, MEDIUM, or HIGH
      dueDate: dto.dueDate ?? null,
      endDate: dto.endDate ?? null,        // Trip: end date for multi-day trips
      startTime: dto.startTime ?? null,
      endTime: dto.endTime ?? null,
      location: dto.location ?? null,
      boardingStation: dto.boardingStation ?? null,       // Train: boarding station
      destinationStation: dto.destinationStation ?? null, // Train: destination station
      trainNumber: dto.trainNumber ?? null,               // Train: train number
      departureTime: dto.departureTime ?? null,           // Train: departure time
      meetingLink: dto.meetingLink ?? null,               // Meeting: video call link
      completedAt: null,
      subtasks: dto.subtasks ?? [],
      estimatedMins: dto.estimatedMins ?? null,
      trackedMins: 0, // Accumulated tracked time in minutes from the built-in timer; starts at 0
      isTimerActive: false, // Whether the task's timer is currently running
      timerStartAt: null, // Timestamp of when the timer was last started; null when timer is stopped
      userId, // Foreign key linking this task to the authenticated user who created it
      categoryId: dto.categoryId ?? null, // Optional foreign key linking to a category for organization/filtering
      createdAt: new Date().toISOString(), // Timestamp when the task was created
      updatedAt: new Date().toISOString(), // Timestamp of the last modification to this task
    };
    await this.firebase.ref(`tasks/${id}`).set(task);

    // Sync to Google Calendar if user is connected and task has a dueDate
    if (task.dueDate) {
      try {
        const connected = await this.gcalService.isConnected(userId);
        if (connected) {
          const googleEventId = await this.gcalService.createEvent(userId, task);
          if (googleEventId) {
            await this.firebase.update(`tasks/${id}`, { googleEventId });
            (task as any).googleEventId = googleEventId;
          }
        }
      } catch (err: any) {
        console.error('Google Calendar sync failed on create:', err.message);
      }
    }

    return this.withCategory(task);
  }

  // Updates an existing task with the provided fields (partial update), handling status transitions and completedAt timestamps
  async update(userId: string, id: string, dto: UpdateTaskDto) {
    // Verify the task exists and belongs to the authenticated user before allowing modifications
    await this.ensureOwnership(userId, id);
    // Defined-only copy — Firebase Admin SDK rejects undefined property values, which
    // class-transformer can leave on optional DTO fields after validation.
    const data: Record<string, any> = { updatedAt: new Date().toISOString() };
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined) data[k] = v;
    }
    // If the task is being marked as DONE, record the completion timestamp
    if (dto.status === 'DONE') data['completedAt'] = new Date().toISOString();
    // If the status is changing to something other than DONE, clear the completedAt timestamp
    else if (dto.status) data['completedAt'] = null;
    // Apply the partial update to the task in Firebase
    await this.firebase.update(`tasks/${id}`, data);
    const updated = await this.firebase.get<any>(`tasks/${id}`);

    // Sync to Google Calendar
    try {
      const connected = await this.gcalService.isConnected(userId);
      if (connected) {
        if (updated.googleEventId && updated.dueDate) {
          // Task has a linked event and still has a date — update the event
          await this.gcalService.updateEvent(userId, updated.googleEventId, updated);
        } else if (updated.googleEventId && !updated.dueDate) {
          // Date was removed — delete the calendar event
          await this.gcalService.deleteEvent(userId, updated.googleEventId);
          await this.firebase.update(`tasks/${id}`, { googleEventId: null });
        } else if (!updated.googleEventId && updated.dueDate) {
          // Date was added — create a new calendar event
          const googleEventId = await this.gcalService.createEvent(userId, updated);
          if (googleEventId) {
            await this.firebase.update(`tasks/${id}`, { googleEventId });
          }
        }
      }
    } catch (err: any) {
      console.error('Google Calendar sync failed on update:', err.message);
    }

    return this.withCategory(updated);
  }

  async remove(userId: string, id: string) {
    const task = await this.ensureOwnership(userId, id);

    // Delete from Google Calendar if synced
    if (task.googleEventId) {
      try {
        const connected = await this.gcalService.isConnected(userId);
        if (connected) {
          await this.gcalService.deleteEvent(userId, task.googleEventId);
        }
      } catch (err: any) {
        console.error('Google Calendar sync failed on delete:', err.message);
      }
    }

    await this.firebase.remove(`tasks/${id}`);
    // Return a confirmation object indicating successful deletion
    return { deleted: true };
  }

  // Starts the built-in timer for a task, recording the start timestamp (used for time tracking in the daily plan)
  async startTimer(userId: string, id: string) {
    // Verify the task exists and belongs to the authenticated user
    await this.ensureOwnership(userId, id);
    // Set the timer as active and record the current timestamp as the start time
    await this.firebase.update(`tasks/${id}`, { isTimerActive: true, timerStartAt: new Date().toISOString() });
    // Return the updated task record with the active timer state
    return this.firebase.get(`tasks/${id}`);
  }

  // Stops the built-in timer for a task, calculating elapsed minutes and adding them to the tracked total
  async stopTimer(userId: string, id: string) {
    // Verify ownership and get the current task data (needed to read timerStartAt and trackedMins)
    const task = await this.ensureOwnership(userId, id);
    // If the timer isn't active or has no start time, return the task unchanged
    if (!task.isTimerActive || !task.timerStartAt) return task;
    // Calculate the elapsed time in minutes since the timer was started
    const elapsed = Math.floor((Date.now() - new Date(task.timerStartAt).getTime()) / 60000);
    // Deactivate the timer, clear the start timestamp, and add the elapsed minutes to the running total
    await this.firebase.update(`tasks/${id}`, {
      isTimerActive: false, // Mark the timer as stopped
      timerStartAt: null, // Clear the timer start timestamp
      trackedMins: (task.trackedMins || 0) + elapsed, // Accumulate the elapsed minutes into the total tracked time
    });
    // Return the updated task with the new tracked minutes total
    return this.firebase.get(`tasks/${id}`);
  }

  // Private helper that verifies a task exists and belongs to the specified user; throws exceptions if not
  private async ensureOwnership(userId: string, id: string) {
    // Fetch the task from Firebase by its ID
    const task = await this.firebase.get<any>(`tasks/${id}`);
    // If the task does not exist, throw a 404 Not Found error
    if (!task) throw new NotFoundException('Task not found');
    // If the task belongs to a different user, throw a 403 Forbidden error
    if (task.userId !== userId) throw new ForbiddenException();
    // Return the task data so callers can use it without an extra database read
    return task;
  }

  // Private helper that attaches the full category object to a single task by looking up the categoryId in Firebase
  private async withCategory(task: any) {
    // Ensure subtasks is an array
    task.subtasks = Array.isArray(task.subtasks)
      ? task.subtasks
      : (task.subtasks ? Object.values(task.subtasks) : []);

    // If the task has a categoryId, fetch the category record from Firebase and attach it
    if (task.categoryId) {
      task.category = await this.firebase.get(`categories/${task.categoryId}`) ?? null;
    } else {
      // If no categoryId is set, explicitly set category to null for consistent API response shape
      task.category = null;
    }
    // Return the task with the category object attached
    return task;
  }

  // Private helper that attaches category objects to an array of tasks in parallel
  private async withCategories(tasks: any[]) {
    // Use Promise.all to fetch all categories concurrently for better performance
    return Promise.all(tasks.map((t: any) => this.withCategory(t)));
  }
}
