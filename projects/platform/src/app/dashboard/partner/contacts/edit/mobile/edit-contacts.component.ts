import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { MobileStickyActionComponent } from '@marketspase/shared/ui/mobile-sticky-action/mobile-sticky-action.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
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

/** Native mobile prospect edit screen. */
@Component({
  selector: 'async-edit-contacts-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    A11yModule,
    MatIconModule,
    ReactiveFormsModule,
    RouterModule,
    MobilePageShellComponent,
    MobileStickyActionComponent,
    PageSkeletonComponent,
    AvatarComponent,
  ],
  templateUrl: './edit-contacts.component.html',
  styleUrls: ['./edit-contacts.component.scss'],
})
export class EditContactsMobileComponent {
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

  constructor() {
    this.facade.ensureLoaded();
    this.destroyRef.onDestroy(() => this.setBodyScroll(false));
  }

  protected get form() {
    return this.facade.form;
  }

  protected load(): void {
    this.facade.load();
  }

  protected submit(): void {
    const form = this.form;
    if (!form) return;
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
    if (this.form?.dirty) {
      this.confirmDiscard.set(true);
      this.setBodyScroll(true);
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('.discard-sheet .secondary-btn')?.focus();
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
    return String(this.form?.get('prospectPhone')?.value ?? '').trim() || 'No phone yet';
  }

  protected sourceValue(): string {
    return String(this.form?.get('prospectSource')?.value ?? '').trim() || 'Source pending';
  }

  protected priorityValue(): string {
    return String(this.form?.get('priority')?.value ?? 'normal');
  }

  protected consentValue(): boolean {
    return Boolean(this.form?.get('consentToContact')?.value);
  }

  protected hasChanges(): boolean {
    return Boolean(this.form?.dirty);
  }

  protected notesCount(): number {
    return String(this.form?.get('notes')?.value ?? '').length;
  }

  protected bestTimeValue(): string {
    const value = this.form?.get('bestTimeToCall')?.value;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const pad = (part: number): string => String(part).padStart(2, '0');
      return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    }
    const text = String(value ?? '').trim();
    return /^\d{2}:\d{2}/.test(text) ? text.slice(0, 5) : '';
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
    const control = this.form?.get('bestTimeToCall');
    if (!control) return;
    control.setValue(value ? new Date(`1970-01-01T${value}:00`) : null);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected setQuickTime(value: string): void {
    const control = this.form?.get('bestTimeToCall');
    if (!control) return;
    control.setValue(new Date(`1970-01-01T${value}:00`));
    control.markAsDirty();
    control.markAsTouched();
  }

  protected clearBestTime(): void {
    const control = this.form?.get('bestTimeToCall');
    if (!control) return;
    control.setValue(null);
    control.markAsDirty();
    control.markAsTouched();
  }

  private setControl(name: string, value: unknown): void {
    const control = this.form?.get(name);
    if (!control) return;
    control.setValue(value);
    control.markAsDirty();
    control.markAsTouched();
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
