import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { MobileStickyActionComponent } from '@marketspase/shared/ui/mobile-sticky-action/mobile-sticky-action.component';
import { ProspectCreateFacade } from '../state/prospect-create.facade';

type Step = 1 | 2 | 3;

const STEP_LABELS: Record<Step, string> = {
  1: 'Person',
  2: 'Context',
  3: 'Confirm',
};

const SOURCE_OPTIONS = [
  'Personal conversation',
  'Referral',
  'Event',
  'Social media',
  'Store visit',
  'Other',
];

const RELATIONSHIPS = ['Friend', 'Family', 'Colleague', 'Church', 'Neighbour', 'Referral', 'Other'];

/** Native mobile add-prospect wizard. */
@Component({
  selector: 'async-prospect-create-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatIconModule,
    RouterModule,
    MobilePageShellComponent,
    MobileStickyActionComponent,
  ],
  templateUrl: './prospect-create.component.html',
  styleUrls: ['./prospect-create.component.scss'],
})
export class ProspectCreateMobileComponent {
  private readonly facade = inject(ProspectCreateFacade);

  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly form = this.facade.form;

  protected readonly step = signal<Step>(1);
  protected readonly showErrors = signal(false);
  protected readonly steps: Array<{ value: Step; label: string }> = [
    { value: 1, label: STEP_LABELS[1] },
    { value: 2, label: STEP_LABELS[2] },
    { value: 3, label: STEP_LABELS[3] },
  ];
  protected readonly sourceOptions = SOURCE_OPTIONS;
  protected readonly relationships = RELATIONSHIPS;

  protected readonly stepTitle = computed(() => {
    switch (this.step()) {
      case 2: return 'Add the context';
      case 3: return 'Review and consent';
      default: return 'Who are you adding?';
    }
  });

  protected readonly stepHint = computed(() => {
    switch (this.step()) {
      case 2: return 'A little context makes the next conversation easier.';
      case 3: return 'Check the details, record consent and add them to the pipeline.';
      default: return 'Start with the person and the best way to reach them.';
    }
  });

  protected readonly continueLabel = computed(() => (
    this.step() === 3 ? 'Add to pipeline' : 'Continue'
  ));

  protected readonly stepTip = computed(() => {
    switch (this.step()) {
      case 2: return 'Pick a source, add a note, then review.';
      case 3: return 'Consent is optional, but it keeps outreach respectful.';
      default: return 'Only a name and phone number are required.';
    }
  });

  protected step1Valid(): boolean {
    return this.form.prospectName.trim().length >= 2
      && this.form.prospectPhone.trim().length >= 7;
  }

  protected step2Valid(): boolean {
    return this.form.prospectSource.trim().length >= 2;
  }

  protected next(): void {
    if (this.step() === 3) {
      this.save();
      return;
    }
    if (this.step() === 1 && !this.step1Valid()) {
      this.showErrors.set(true);
      this.focusFirstInvalid();
      return;
    }
    if (this.step() === 2 && !this.step2Valid()) {
      this.showErrors.set(true);
      return;
    }
    this.showErrors.set(false);
    this.step.update((step) => (step === 1 ? 2 : 3));
    this.scrollTop();
  }

  protected back(): void {
    this.showErrors.set(false);
    this.step.update((step) => (step > 1 ? (step - 1) as Step : 1));
    this.scrollTop();
  }

  protected save(): void {
    if (!this.canSave()) {
      this.showErrors.set(true);
      this.step.set(1);
      this.focusFirstInvalid();
      return;
    }
    this.facade.save();
  }

  protected canSave(): boolean {
    return this.facade.canSave();
  }

  protected nameError(): boolean {
    return this.showErrors() && this.form.prospectName.trim().length < 2;
  }

  protected phoneError(): boolean {
    return this.showErrors() && this.form.prospectPhone.trim().length < 7;
  }

  protected initials(): string {
    const parts = [this.form.prospectName, this.form.prospectSurname]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean);
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
  }

  protected notesCount(): number {
    return String(this.form.notes ?? '').length;
  }

  protected displayName(): string {
    return [this.form.prospectName, this.form.prospectSurname]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }

  protected toggleConsent(): void {
    this.form.consentToContact = !this.form.consentToContact;
  }

  protected setSource(source: string): void {
    this.form.prospectSource = source;
  }

  protected setRelationship(relationship: string): void {
    this.form.relationship = relationship;
  }

  protected goToStep(step: Step): void {
    if (step > this.step()) return;
    this.showErrors.set(false);
    this.step.set(step);
    this.scrollTop();
  }

  private scrollTop(): void {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private focusFirstInvalid(): void {
    if (typeof document === 'undefined') return;
    window.setTimeout(() => {
      document.querySelector<HTMLElement>('.field.has-error input')?.focus();
    }, 60);
  }
}
