import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterModule } from '@angular/router';
import { ProspectCreateFacade } from '../state/prospect-create.facade';

type SourceOption = { value: string; label: string; icon: string };

const SOURCE_OPTIONS: SourceOption[] = [
  { value: 'Personal conversation', label: 'Personal conversation', icon: 'forum' },
  { value: 'Referral', label: 'Referral', icon: 'share' },
  { value: 'Event', label: 'Event', icon: 'event' },
  { value: 'Social media', label: 'Social media', icon: 'public' },
  { value: 'Store visit', label: 'Store visit', icon: 'storefront' },
  { value: 'Other', label: 'Other', icon: 'more_horiz' },
];

const RELATIONSHIPS = ['Friend', 'Family', 'Colleague', 'Church', 'Neighbour', 'Referral', 'Other'];

type ReadinessItem = {
  key: string;
  label: string;
  detail: string;
  done: boolean;
  required: boolean;
};

/** Desktop prospect intake workspace — guided form plus live preview. */
@Component({
  selector: 'async-prospect-create-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatIconModule, MatProgressBarModule, RouterModule],
  templateUrl: './prospect-create.component.html',
  styleUrls: ['./prospect-create.component.scss'],
})
export class ProspectCreateDesktopComponent {
  private readonly facade = inject(ProspectCreateFacade);
  private readonly firstNameInput = viewChild<ElementRef<HTMLInputElement>>('firstName');

  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly form = this.facade.form;
  protected readonly showErrors = signal(false);
  protected readonly sourceOptions = SOURCE_OPTIONS;
  protected readonly relationships = RELATIONSHIPS;

  constructor() {
    afterNextRender(() => this.firstNameInput()?.nativeElement.focus());
  }

  protected canSave(): boolean {
    return this.facade.canSave();
  }

  protected submit(): void {
    if (!this.canSave()) {
      this.showErrors.set(true);
      this.focusFirstInvalid();
      return;
    }
    this.facade.save();
  }

  protected submitShortcut(event: Event): void {
    event.preventDefault();
    this.submit();
  }

  protected nameError(): boolean {
    return this.showErrors() && this.form.prospectName.trim().length < 2;
  }

  protected phoneError(): boolean {
    return this.showErrors() && this.form.prospectPhone.trim().length < 7;
  }

  protected sourceError(): boolean {
    return this.showErrors() && this.form.prospectSource.trim().length < 2;
  }

  protected displayName(): string {
    return [this.form.prospectName, this.form.prospectSurname]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }

  protected initials(): string {
    const first = String(this.form.prospectName ?? '').trim();
    const last = String(this.form.prospectSurname ?? '').trim();
    if (!first && !last) return '';
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  protected notesCount(): number {
    return String(this.form.notes ?? '').length;
  }

  protected setSource(source: string): void {
    this.form.prospectSource = source;
  }

  protected setRelationship(relationship: string): void {
    this.form.relationship = relationship;
  }

  protected toggleConsent(): void {
    this.form.consentToContact = !this.form.consentToContact;
  }

  protected readiness(): ReadinessItem[] {
    return [
      {
        key: 'name',
        label: 'Name',
        detail: 'At least a first name',
        done: this.form.prospectName.trim().length >= 2,
        required: true,
      },
      {
        key: 'phone',
        label: 'Phone',
        detail: 'Best number to reach them',
        done: this.form.prospectPhone.trim().length >= 7,
        required: true,
      },
      {
        key: 'source',
        label: 'Source',
        detail: 'How the conversation started',
        done: this.form.prospectSource.trim().length >= 2,
        required: true,
      },
      {
        key: 'consent',
        label: 'Contact consent',
        detail: 'Recommended before outreach',
        done: this.form.consentToContact,
        required: false,
      },
    ];
  }

  protected completion(): number {
    const items = this.readiness();
    const done = items.filter((item) => item.done).length;
    return Math.round((done / items.length) * 100);
  }

  protected readyCount(): number {
    return this.readiness().filter((item) => item.done).length;
  }

  protected previewPhone(): string {
    return this.form.prospectPhone.trim() || 'Phone pending';
  }

  protected previewEmail(): string {
    return this.form.prospectEmail.trim() || 'Email not added';
  }

  private focusFirstInvalid(): void {
    if (typeof document === 'undefined') return;
    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>('.field.has-error input, .field.has-error textarea')
        ?.focus();
    }, 60);
  }
}
