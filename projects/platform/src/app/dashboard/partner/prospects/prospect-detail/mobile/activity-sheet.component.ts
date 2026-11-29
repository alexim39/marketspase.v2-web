import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ProspectDetailFacade } from '../state/prospect-detail.facade';

type CommType = 'call' | 'email' | 'text' | 'zoom' | 'whatsapp' | 'presentation';
type InterestLevel = 'hot' | 'warm' | 'cold';
type CommOutcome = 'Connected' | 'No answer' | 'Booked session' | 'Follow-up set' | 'Closed-lost';

/** Native bottom sheet for logging a prospect touch. */
@Component({
  selector: 'async-prospect-activity-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TitleCasePipe, ReactiveFormsModule, MatButtonModule, MatIconModule],
  templateUrl: './activity-sheet.component.html',
  styleUrls: ['./activity-sheet.component.scss'],
})
export class ProspectActivitySheetComponent implements AfterViewInit {
  private readonly facade = inject(ProspectDetailFacade);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('logSheet');

  protected readonly logForm = this.facade.logForm;
  protected readonly logging = this.facade.logging;
  protected readonly logError = this.facade.logError;
  protected readonly commTypes = this.facade.commTypes;
  protected readonly interestLevels = this.facade.interestLevels;
  protected readonly commOutcomes = this.facade.commOutcomes;

  ngAfterViewInit(): void {
    window.setTimeout(() => this.sheet()?.nativeElement.focus({ preventScroll: true }), 80);
  }

  protected names(): string {
    return this.facade.names();
  }

  protected close(): void {
    this.facade.toggleLogForm();
  }

  protected save(): void {
    if (this.logForm.invalid) {
      this.logForm.markAllAsTouched();
      return;
    }
    this.facade.saveLog();
  }

  protected setType(type: CommType): void {
    this.logForm.controls.type.setValue(type);
    this.logForm.controls.type.markAsTouched();
  }

  protected setInterest(level: InterestLevel): void {
    this.logForm.controls.interestLevel.setValue(level);
    this.logForm.controls.interestLevel.markAsTouched();
  }

  protected pickOutcome(outcome: CommOutcome): void {
    this.facade.pickOutcome(outcome);
  }

  protected setLogDate(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.logForm.controls.date.setValue(value ? new Date(`${value}T12:00:00`) : null);
    this.logForm.controls.date.markAsTouched();
  }

  protected setLogTime(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!value) {
      this.logForm.controls.time.setValue(null);
      this.logForm.controls.time.markAsTouched();
      return;
    }
    const [hours, minutes] = value.split(':').map(Number);
    const base = this.logForm.controls.date.value ?? new Date();
    const clock = new Date(base);
    clock.setHours(Number.isFinite(hours) ? hours : 0, Number.isFinite(minutes) ? minutes : 0, 0, 0);
    this.logForm.controls.time.setValue(clock);
    this.logForm.controls.time.markAsTouched();
  }

  protected setFollowUpDate(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.logForm.controls.followUpDate.setValue(value ? new Date(`${value}T12:00:00`) : null);
    this.logForm.controls.followUpDate.markAsTouched();
  }

  protected dateInput(value: Date | null): string {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  protected timeInput(value: Date | null): string {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return '';
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  }

  protected commIcon(type: string | undefined): string {
    switch (type) {
      case 'call': return 'call';
      case 'email': return 'email';
      case 'text': return 'sms';
      case 'zoom': return 'videocam';
      case 'whatsapp': return 'chat';
      default: return 'event_note';
    }
  }
}
