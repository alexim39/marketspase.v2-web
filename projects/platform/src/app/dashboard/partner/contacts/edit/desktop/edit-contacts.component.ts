import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { EditContactsFacade } from '../state/edit-contacts.facade';

const SOURCE_OPTIONS = [
  'Contact List',
  'Personal conversation',
  'Referral',
  'Referrals',
  'Family',
  'Friend',
  'Event',
  'Social Media',
  'Store visit',
  'Website',
  'Networking Events',
  'Other Means',
  'Other',
];

const QUICK_SOURCES = ['Contact List', 'Personal conversation', 'Referral', 'Social Media', 'Event'];

const QUICK_TIMES = [
  { label: 'Morning', value: '09:00', icon: 'wb_sunny' },
  { label: 'Afternoon', value: '14:00', icon: 'light_mode' },
  { label: 'Evening', value: '19:00', icon: 'nights_stay' },
];

type ChangeRow = { key: string; label: string; value: string };

type ChangeDefinition = {
  key: string;
  label: string;
  format: (value: unknown) => string;
};

/** Desktop prospect edit workspace. */
@Component({
  selector: 'async-edit-contacts-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    A11yModule,
    MatIconModule,
    MatProgressBarModule,
    ReactiveFormsModule,
    RouterModule,
    PageSkeletonComponent,
    ErrorStateComponent,
    AvatarComponent,
  ],
  templateUrl: './edit-contacts.component.html',
  styleUrls: ['./edit-contacts.component.scss'],
})
export class EditContactsDesktopComponent {
  private readonly facade = inject(EditContactsFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = this.facade.loading;
  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly formError = this.facade.formError;
  protected readonly prospectName = this.facade.prospectName;
  protected readonly avatarPhoto = this.facade.avatarPhoto;
  protected readonly presence = this.facade.presence;
  protected readonly presenceLabel = this.facade.presenceLabel;
  protected readonly tags = this.facade.tags;
  protected readonly sourceOptions = SOURCE_OPTIONS;
  protected readonly quickSources = QUICK_SOURCES;
  protected readonly quickTimes = QUICK_TIMES;
  protected readonly attempted = signal(false);
  protected readonly confirmDiscard = signal(false);

  private original: Record<string, unknown> | null = null;

  private readonly changeDefinitions: ChangeDefinition[] = [
    { key: 'prospectName', label: 'First name', format: (v) => this.text(v) || '—' },
    { key: 'prospectSurname', label: 'Surname', format: (v) => this.text(v) || '—' },
    { key: 'prospectPhone', label: 'Phone', format: (v) => this.text(v) || '—' },
    { key: 'prospectEmail', label: 'Email', format: (v) => this.text(v) || 'Not added' },
    { key: 'prospectSource', label: 'Source', format: (v) => this.text(v) || '—' },
    { key: 'relationship', label: 'Relationship', format: (v) => this.text(v) || 'Other' },
    {
      key: 'priority',
      label: 'Priority',
      format: (v) => (String(v) === 'high' ? 'High priority' : 'Normal'),
    },
    {
      key: 'bestTimeToCall',
      label: 'Best time',
      format: (v) => this.timeText(v) || 'Not set',
    },
    {
      key: 'consentToContact',
      label: 'Contact consent',
      format: (v) => (v ? 'Recorded' : 'Not recorded'),
    },
    {
      key: 'notes',
      label: 'Notes',
      format: (v) => this.shortText(this.text(v)) || 'No notes',
    },
  ];

  constructor() {
    this.facade.ensureLoaded();
    effect(() => {
      if (!this.loading() && this.form && !this.original) {
        this.original = this.form.getRawValue();
      }
    });
    this.destroyRef.onDestroy(() => this.setBodyScroll(false));
  }

  protected get form() {
    return this.facade.form;
  }

  protected load(): void {
    this.original = null;
    this.attempted.set(false);
    this.facade.load();
  }

  protected submitShortcut(event: Event): void {
    event.preventDefault();
    this.submit();
  }

  protected submit(): void {
    const form = this.form;
    if (!form || this.saving() || !this.hasChanges()) return;
    this.attempted.set(true);
    form.markAllAsTouched();
    if (form.invalid) {
      this.focusFirstInvalid();
      return;
    }
    this.facade.save();
  }

  protected requestBack(): void {
    if (this.saving()) return;
    if (this.hasChanges()) {
      this.confirmDiscard.set(true);
      this.setBodyScroll(true);
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('.discard-dialog .secondary-btn')?.focus();
      }, 60);
      return;
    }
    this.facade.back();
  }

  protected discard(): void {
    this.confirmDiscard.set(false);
    this.setBodyScroll(false);
    this.facade.back();
  }

  protected keepEditing(): void {
    this.confirmDiscard.set(false);
    this.setBodyScroll(false);
  }

  protected resetChanges(): void {
    const form = this.form;
    if (!form || !this.original) return;
    form.reset(this.original);
    this.attempted.set(false);
  }

  protected hasChanges(): boolean {
    return this.changes().length > 0;
  }

  protected changes(): ChangeRow[] {
    const form = this.form;
    const original = this.original;
    if (!form || !original) return [];
    return this.changeDefinitions
      .filter((definition) => {
        const current = this.serialized(form.get(definition.key)?.value);
        const before = this.serialized(original[definition.key]);
        return current !== before;
      })
      .map((definition) => ({
        key: definition.key,
        label: definition.label,
        value: definition.format(form.get(definition.key)?.value),
      }));
  }

  protected displayName(): string {
    const form = this.form;
    const name = String(form?.get('prospectName')?.value ?? '').trim();
    const surname = String(form?.get('prospectSurname')?.value ?? '').trim();
    return [name, surname].filter(Boolean).join(' ') || this.prospectName() || 'Prospect';
  }

  protected initials(): string {
    const form = this.form;
    const first = String(form?.get('prospectName')?.value ?? '').trim();
    const last = String(form?.get('prospectSurname')?.value ?? '').trim();
    if (!first && !last) return '?';
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  protected phoneValue(): string {
    return String(this.form?.get('prospectPhone')?.value ?? '').trim() || 'Phone pending';
  }

  protected emailValue(): string {
    return String(this.form?.get('prospectEmail')?.value ?? '').trim() || 'Email not added';
  }

  protected sourceValue(): string {
    return String(this.form?.get('prospectSource')?.value ?? '').trim() || 'Source pending';
  }

  protected relationshipValue(): string {
    return String(this.form?.get('relationship')?.value ?? '').trim() || 'Other';
  }

  protected priorityValue(): string {
    return String(this.form?.get('priority')?.value ?? 'normal');
  }

  protected consentValue(): boolean {
    return Boolean(this.form?.get('consentToContact')?.value);
  }

  protected notesCount(): number {
    return String(this.form?.get('notes')?.value ?? '').length;
  }

  protected bestTimeValue(): string {
    return this.timeText(this.form?.get('bestTimeToCall')?.value);
  }

  protected bestTimeLabel(): string {
    return this.bestTimeValue() || 'No preferred time';
  }

  protected nameError(): string | null {
    const control = this.form?.get('prospectName');
    if (!control?.touched || control.valid) return null;
    return 'Enter at least 2 letters';
  }

  protected phoneError(): string | null {
    const control = this.form?.get('prospectPhone');
    if (!control?.touched || control.valid) return null;
    if (control.hasError('required')) return 'Phone number is required';
    return 'Use a valid Nigerian mobile number';
  }

  protected emailError(): string | null {
    const control = this.form?.get('prospectEmail');
    if (!control?.touched || control.valid) return null;
    return 'Enter a valid email address';
  }

  protected sourceError(): string | null {
    const control = this.form?.get('prospectSource');
    if (!control?.touched || control.valid) return null;
    return 'Add a source';
  }

  protected setSource(source: string): void {
    this.setControl('prospectSource', source);
  }

  protected setRelationship(relationship: string): void {
    this.setControl('relationship', relationship);
  }

  protected setPriority(priority: string): void {
    this.setControl('priority', priority);
  }

  protected toggleConsent(): void {
    this.setControl('consentToContact', !this.consentValue());
  }

  protected setBestTime(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.setControl('bestTimeToCall', value ? new Date(`1970-01-01T${value}:00`) : null);
  }

  protected setQuickTime(value: string): void {
    this.setControl('bestTimeToCall', new Date(`1970-01-01T${value}:00`));
  }

  protected clearBestTime(): void {
    this.setControl('bestTimeToCall', null);
  }

  private setControl(name: string, value: unknown): void {
    const control = this.form?.get(name);
    if (!control) return;
    control.setValue(value);
    control.markAsDirty();
    control.markAsTouched();
  }

  private serialized(value: unknown): string {
    if (value instanceof Date) return this.timeText(value);
    return String(value ?? '').trim();
  }

  private timeText(value: unknown): string {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const pad = (part: number): string => String(part).padStart(2, '0');
      return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    }
    const text = String(value ?? '').trim();
    return /^\d{2}:\d{2}/.test(text) ? text.slice(0, 5) : '';
  }

  private text(value: unknown): string {
    return String(value ?? '').trim();
  }

  private shortText(value: string): string {
    return value.length > 52 ? `${value.slice(0, 49)}…` : value;
  }

  private focusFirstInvalid(): void {
    if (typeof document === 'undefined') return;
    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>('.field.has-error input, .field.has-error textarea')
        ?.focus();
    }, 60);
  }

  private setBodyScroll(locked: boolean): void {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = locked ? 'hidden' : '';
  }
}
