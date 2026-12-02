import { Component, inject, Input, OnChanges, OnDestroy, OnInit, ChangeDetectionStrategy, signal, SimpleChanges, WritableSignal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../../core/store/public-links';
import { Subscription } from 'rxjs';
import { ProfileService } from '../../profile/profile.service';
import { UiFeedbackService } from '../../../../core/ui/ui-feedback.service';
import { ProfilePictureUploadComponent } from './profile-image.component';
import { DeleteAccountComponent } from './delete-account.component';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Countries, States } from '../../../../_common/services/countries';
import { HttpErrorResponse } from '@angular/common/http';
import { userError } from '../../../../core/http/api-error';
import { MentorHandoffService } from '../../../../core/mentor-handoff/mentor-handoff.service';
import { MentorHandoffPreference } from '../../../../core/mentor-handoff/mentor-handoff.models';
import { MAX_PROFILE_TAGS, normalizeProfileTags } from './profile-tags';

interface MeterItem {
  label: string;
  done: boolean;
  required: boolean;
}

/**
 * @title profile manager — completion-driven account page.
 *
 * Identity header (photo, completion meter, public page) plus three
 * purpose-grouped sections. Required vs optional is explicit everywhere
 * so a member arriving from the onboarding banner always knows the next
 * step. Save flows are unchanged (legacy profile endpoints).
 */
@Component({
selector: 'async-profile-mgr',
templateUrl: 'profile-mgr.component.html',
styleUrls: ['./profile-mgr.component.scss'],
providers: [ProfileService],
changeDetection: ChangeDetectionStrategy.OnPush,
imports: [ReactiveFormsModule, MatChipsModule, MatIconModule, MatSnackBarModule, AvatarComponent, ProfilePictureUploadComponent, DeleteAccountComponent, RouterModule]
})
export class ProfileMgrComponent implements OnInit, OnChanges, OnDestroy {
  readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly ui = inject(UiFeedbackService);
  private readonly mentorHandoffs = inject(MentorHandoffService);
  @Input() partner!: PartnerInterface;

  protected readonly profile = signal<PartnerInterface | null>(null);
  protected readonly mentorBusy = signal(false);
  protected readonly activeSection = signal<'personal' | 'profession' | 'mentor' | 'security'>('personal');
  protected readonly sectionMeta = {
    personal: { eyebrow: 'Profile · Required', title: 'Personal & contact', lede: 'Your name, contact details and the address used for activation delivery.', icon: 'person' },
    profession: { eyebrow: 'Profile · Optional', title: 'Profession', lede: 'Background, hobbies and skills that give teammates and prospects context.', icon: 'work' },
    mentor: { eyebrow: 'Profile · Optional', title: 'Mentor contact', lede: 'Choose how your direct mentor may reach you during onboarding.', icon: 'support_agent' },
    security: { eyebrow: 'Profile · Account', title: 'Account & security', lede: 'Your public username, shareable lead page and password.', icon: 'lock' },
  } as const;

  profileMgrForm!: FormGroup;
  usernameForm!: FormGroup;
  passwordForm!: FormGroup;
  professionalForm!: FormGroup;
  mentorForm!: FormGroup;
  hideCurrent = signal(true);
  hideNew = signal(true);
  protected readonly hobbyTags = signal<string[]>([]);
  protected readonly skillTags = signal<string[]>([]);
  protected readonly chipSeparatorKeys = [ENTER, COMMA];
  protected readonly maxProfileTags = MAX_PROFILE_TAGS;

  subscriptions: Array<Subscription> = [];

  protected readonly todayIso = (() => {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
  })();

  countries: string[] = Countries;
  states: string[] = States;
  protected readonly educationOptions = [
    'Basic Education Certificate (Primary School)',
    'WASSCE',
    'NECO',
    'GCE',
    'ND',
    'HND',
    'B.Sc., B.A., B.Eng.',
    'M.Sc., M.A., M.B.A.',
    'Ph.D.',
    'NCE',
    'None',
  ];
  isNigeria = true; // Tracks whether the selected country is Nigeria

  constructor(
    private profileService: ProfileService,
    private partnerService: PartnerService,
  ) { }


  onHideCurrent(event: MouseEvent) {
    this.hideCurrent.set(!this.hideCurrent());
    event.stopPropagation();
  }

  onHideNew(event: MouseEvent) {
    this.hideNew.set(!this.hideNew());
    event.stopPropagation();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Keep identity/counters current after a tab-resume refresh without
    // rebuilding the form or discarding unsaved edits.
    const next = changes['partner']?.currentValue as PartnerInterface | undefined;
    if (next) this.profile.set(next);
  }

  ngOnInit() {
    this.profile.set(this.partner ?? null);

    if (this.partner) {
      this.isNigeria = (this.partner?.address?.country ?? 'Nigeria') === 'Nigeria';
      const hobbies = normalizeProfileTags(this.partner.hobby);
      const skills = normalizeProfileTags(this.partner.skill);
      this.hobbyTags.set(hobbies);
      this.skillTags.set(skills);
      this.profileMgrForm = new FormGroup({
        name: new FormControl(this.partner.name, Validators.required),
        surname: new FormControl(this.partner.surname, Validators.required),
        address: new FormGroup({
          street: new FormControl(this.partner?.address?.street, Validators.required),
          city: new FormControl(this.partner?.address?.city, Validators.required),
          state: new FormControl(this.partner?.address?.state, Validators.required),
          country: new FormControl(this.partner?.address?.country, Validators.required),
        }),
        email: new FormControl(this.partner.email, [Validators.required, Validators.email]),
        phone: new FormControl(this.partner.phone, [Validators.required, Validators.pattern(/^[0-9+\s()-]{7,20}$/)]),
        dobDatePicker: new FormControl(this.partner.dobDatePicker),
        bio: new FormControl(this.partner.bio ?? ''),
        id: new FormControl(this.partner._id),
      });
      this.usernameForm = new FormGroup({
        username: new FormControl(this.partner.username, Validators.required),
        id: new FormControl(this.partner._id),
      });
      this.passwordForm = new FormGroup({
        currentPassword: new FormControl('', [Validators.required, Validators.minLength(8)]),
        newPassword: new FormControl('', [Validators.required, Validators.minLength(8)]),
        id: new FormControl(this.partner._id),
      });
      this.professionalForm = new FormGroup({
        jobTitle: new FormControl(this.partner.jobTitle, [Validators.required]),
        educationBackground: new FormControl(this.partner.educationBackground, [Validators.required]),
        hobby: new FormControl(hobbies, [Validators.required]),
        skill: new FormControl(skills, [Validators.required]),
        id: new FormControl(this.partner._id),
      });
      this.mentorForm = new FormGroup({
        preference: new FormControl<MentorHandoffPreference>(
          this.partner.mentorContactPreference ?? 'in_app',
        ),
        consent: new FormControl(!!this.partner.mentorContactConsentAt),
      });
    }
  }

  protected requiresMentorConsent(): boolean {
    return ['email', 'whatsapp', 'phone'].includes(this.mentorForm.value.preference);
  }

  protected onMentorPreferenceSubmit(): void {
    if (!this.mentorForm || this.mentorBusy()) return;
    const { preference, consent } = this.mentorForm.value as {
      preference: MentorHandoffPreference;
      consent: boolean;
    };
    if (this.requiresMentorConsent() && !consent) {
      this.ui.error('Agree to share your chosen contact channel with your mentor.');
      return;
    }
    this.mentorBusy.set(true);
    this.subscriptions.push(
      this.mentorHandoffs.updatePreference(preference, !!consent).subscribe({
        next: () => {
          this.mentorBusy.set(false);
          this.refreshShared({
            mentorContactPreference: preference,
            mentorContactConsentAt: this.requiresMentorConsent() ? new Date().toISOString() : null,
          });
          this.ui.success('Mentor contact preference saved.');
        },
        error: (error: HttpErrorResponse) => {
          this.mentorBusy.set(false);
          this.ui.error(userError(error));
        },
      }),
    );
  }

  protected get hobbyControl(): FormControl<string[]> {
    return this.professionalForm.get('hobby') as FormControl<string[]>;
  }

  protected get skillControl(): FormControl<string[]> {
    return this.professionalForm.get('skill') as FormControl<string[]>;
  }

  protected addHobby(event: MatChipInputEvent): void {
    this.addProfileTag(event, this.hobbyTags, this.hobbyControl);
  }

  protected removeHobby(tag: string): void {
    this.removeProfileTag(tag, this.hobbyTags, this.hobbyControl);
  }

  protected addSkill(event: MatChipInputEvent): void {
    this.addProfileTag(event, this.skillTags, this.skillControl);
  }

  protected removeSkill(tag: string): void {
    this.removeProfileTag(tag, this.skillTags, this.skillControl);
  }

  private addProfileTag(event: MatChipInputEvent, target: WritableSignal<string[]>, control: AbstractControl | null): void {
    const values = normalizeProfileTags(event.value);
    event.chipInput?.clear();
    if (values.length === 0) return;
    const next = [...target()];
    for (const value of values) {
      if (next.length >= MAX_PROFILE_TAGS) break;
      if (next.some((tag) => tag.toLowerCase() === value.toLowerCase())) continue;
      next.push(value);
    }
    target.set(next);
    control?.setValue(next);
    control?.markAsTouched();
  }

  private removeProfileTag(tag: string, target: WritableSignal<string[]>, control: AbstractControl | null): void {
    const next = target().filter((item) => item !== tag);
    target.set(next);
    control?.setValue(next);
    control?.markAsTouched();
  }

  /** Completion meter — required gates onboarding, recommended polishes it. */
  protected meter(): { percent: number; missing: string[]; complete: boolean } {
    const p = this.profile();
    const filled = (v: unknown): boolean => String(v ?? '').trim().length > 0;
    const items: MeterItem[] = [
      { label: 'Phone number', done: filled(p?.phone), required: true },
      { label: 'Street', done: filled(p?.address?.street), required: true },
      { label: 'City', done: filled(p?.address?.city), required: true },
      { label: 'State', done: filled(p?.address?.state), required: true },
      { label: 'Profile photo', done: filled(p?.profileImage), required: false },
      { label: 'Short bio', done: filled(p?.bio), required: false },
      { label: 'Date of birth', done: filled(p?.dobDatePicker), required: false },
    ];
    const done = items.filter((i) => i.done).length;
    const missingRequired = items.filter((i) => i.required && !i.done).map((i) => i.label);
    const missingRecommended = items.filter((i) => !i.required && !i.done).map((i) => i.label);
    return {
      percent: Math.round((done / items.length) * 100),
      missing: [...missingRequired, ...missingRecommended],
      complete: missingRequired.length === 0,
    };
  }

  protected selectSection(section: 'personal' | 'profession' | 'mentor' | 'security'): void {
    this.activeSection.set(section);
  }

  protected showError(path: string, form: FormGroup = this.profileMgrForm): boolean {
    const control = form?.get(path);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected dateOfBirthValue(): string {
    const raw = this.profileMgrForm?.get('dobDatePicker')?.value;
    if (!raw) return '';
    // Prefer the calendar prefix so a UTC timestamp cannot shift the day.
    const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const date = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(date.getTime())) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  protected onDateOfBirthInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const control = this.profileMgrForm?.get('dobDatePicker');
    if (!control) return;
    // Keep the input's calendar date (YYYY-MM-DD). Converting to a Date here
    // would serialise as UTC and can move the birthday one day.
    control.setValue(value || null);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected scrollToPhoto(): void {
    document.getElementById('profile-photo')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  protected showProfileHelp(): void {
    this.dialog.open(HelpDialogComponent, {
      data: { help: 'Your profile follows you into invitations, the community, team views and your public lead page. Keep your photo, contact details and delivery address current; only your username is public.' },
    });
  }

  protected personalComplete(): boolean {
    const p = this.profile();
    const filled = (value: unknown): boolean => String(value ?? '').trim().length > 0;
    return !!p
      && filled(p.name) && filled(p.surname) && filled(p.email) && filled(p.phone)
      && filled(p.address?.street) && filled(p.address?.city)
      && filled(p.address?.state) && filled(p.address?.country);
  }

  protected professionComplete(): boolean {
    const p = this.profile();
    return !!p
      && String(p.jobTitle ?? '').trim().length > 0
      && String(p.educationBackground ?? '').trim().length > 0
      && normalizeProfileTags(p.hobby).length > 0
      && normalizeProfileTags(p.skill).length > 0;
  }

  protected mentorSet(): boolean {
    return !!this.profile()?.mentorContactPreference;
  }

  protected securitySet(): boolean {
    return String(this.profile()?.username ?? '').trim().length > 0;
  }

  protected accountLabel(): string {
    return this.profile()?.accountState === 'partner' ? 'Activated partner' : 'Member';
  }

  protected mentorPreferenceLabel(): string {
    switch (this.profile()?.mentorContactPreference) {
      case 'in_app': return 'In-app mentor chat';
      case 'email': return 'Mentor via email';
      case 'whatsapp': return 'Mentor via WhatsApp';
      case 'phone': return 'Mentor phone call';
      case 'prefer_not_now': return 'Mentor outreach paused';
      default: return 'Not chosen';
    }
  }

  protected kycLabel(status?: string): string {
    switch (status) {
      case 'verified': return 'Verified';
      case 'pending': return 'Under review';
      case 'rejected': return 'Rejected';
      default: return 'Not started';
    }
  }

  protected publicPageUrl(): string | null {
    const username = String(this.profile()?.username ?? '').trim();
    return username ? publicLeadPageUrl(username.toLowerCase()) : null;
  }

  /** Copy the public page link — same flow as the landing-page editor. */
  protected copyPublicLink(): void {
    const url = this.publicPageUrl();
    if (!url) return;
    const done = () => this.snack.open('Personal lead page link copied - share it anywhere', 'OK', { duration: 3000 });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  protected onPhotoUploaded(url: string): void {
    const current = this.profile();
    if (!current) return;
    const updated = { ...current, profileImage: url };
    this.profile.set(updated);
    this.partnerService.updatePartnerService(updated);
  }

  private refreshShared(patch: Partial<PartnerInterface>): void {
    const current = this.profile();
    if (!current) return;
    const updated = { ...current, ...patch };
    this.profile.set(updated);
    this.partnerService.updatePartnerService(updated);
  }

  onProfileSubmit() {
    if (this.profileMgrForm.invalid) {
      this.profileMgrForm.markAllAsTouched();
      this.ui.error('Check the highlighted profile fields.');
      return;
    }
    const profileObject = this.profileMgrForm.value;


    this.subscriptions.push(
      this.profileService.profileUpdate(profileObject).subscribe( {

        next: (response) => {
          this.refreshShared({
            name: profileObject.name,
            surname: profileObject.surname,
            email: profileObject.email,
            phone: profileObject.phone,
            bio: profileObject.bio,
            dobDatePicker: profileObject.dobDatePicker,
            address: profileObject.address,
          });
          this.ui.success(response.message || 'Profile updated. Your public page and team view now show the latest details.');
        },
        error: (error: HttpErrorResponse) => {
          this.ui.error(userError(error));
        }
      })
    )
  }

  onProfessionalSubmit() {
    if (this.professionalForm.invalid) {
      this.professionalForm.markAllAsTouched();
      this.ui.error('Check the highlighted profession fields.');
      return;
    }
    const professionalForm = this.professionalForm.value;


    this.subscriptions.push(
      this.profileService.professionUpdate(professionalForm).subscribe( {

        next: (response) => {
          this.refreshShared({
            jobTitle: professionalForm.jobTitle,
            educationBackground: professionalForm.educationBackground,
            hobby: professionalForm.hobby,
            skill: professionalForm.skill,
          });
          this.ui.success(response.message || 'Profile updated. Your public page and team view now show the latest details.');
        },
        error: (error: HttpErrorResponse) => {
          this.ui.error(userError(error));
        }
      })
    )
  }

  onUsernameSubmit() {
    if (this.usernameForm.invalid) {
      this.usernameForm.markAllAsTouched();
      this.ui.error('Enter a valid username before saving.');
      return;
    }
    const usernameObject = this.usernameForm.value;


    this.subscriptions.push(
      this.profileService.usernameUpdate(usernameObject).subscribe( {

        next: (response) => {
          this.refreshShared({ username: usernameObject.username });
          this.ui.success(response.message || 'Profile updated. Your public page and team view now show the latest details.');
        },
        error: (error: HttpErrorResponse) => {
          this.ui.error(userError(error));
        }
      })
    )
  }

  onPasswordSubmit() {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      this.ui.error('Use at least 8 characters for both password fields.');
      return;
    }
    const passwordObject = this.passwordForm.value;


    this.subscriptions.push(
      this.profileService.changePassword(passwordObject).subscribe( {

        next: (response) => {
          this.ui.success(response.message || 'Profile updated. Your public page and team view now show the latest details.');
        },
        error: (error: HttpErrorResponse) => {
          this.ui.error(userError(error));
        }
      })
    )
  }

  showDescription () {
    this.dialog.open(HelpDialogComponent, {
      data: {help: `
        Make sure your username, which is part of your unique link, is meaningful and easy to remember.
        For example, in store.marketspase.com/lead/business, "business" is a meaninful and easy to remember username.

        <p>Other examples of good unique link:
          <ul>
            <li>store.marketspase.com/lead/join</li>
            <li>store.marketspase.com/lead/connect</li>
            <li>store.marketspase.com/lead/link</li>
            <li>store.marketspase.com/lead/grow</li>
          </ul>
        </p>

        <p>
          Such links can enhance and boost engagement when link is shared
        </p>
      `},
    });
  }

  ngOnDestroy() {
    // unsubscribe list
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  onCountryChange(selectedCountry: string): void {
    this.isNigeria = selectedCountry === 'Nigeria';

    // Reset the state field when the country changes
    this.profileMgrForm.get('address.state')?.reset();

    // Update validation for the state field
    if (this.isNigeria) {
      this.profileMgrForm.get('address.state')?.setValidators([Validators.required]);
    } else {
      this.profileMgrForm.get('address.state')?.setValidators([Validators.required, Validators.minLength(2)]);
    }
    this.profileMgrForm.get('address.state')?.updateValueAndValidity();
  }

}
