import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ThemeService } from '@marketspase/shared/core/ui/theme.service';
import { BrandLogoComponent } from '@marketspase/shared/ui/brand-logo/brand-logo.component';
import { SignUpFacade } from '../state/signup.facade';

/** Native mobile signup view. */
@Component({
  selector: 'async-partner-signup-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BrandLogoComponent,
    MatIconModule,
    ReactiveFormsModule,
    RouterModule,
  ],
  templateUrl: './partner-signup.component.html',
  styleUrls: ['./partner-signup.component.scss'],
})
export class PartnerSignupMobileComponent {
  protected readonly vm = inject(SignUpFacade);
  private readonly themes = inject(ThemeService);
  protected readonly theme = this.themes.theme;

  protected invalid(name: string): boolean {
    const control = this.vm.form.get(name);
    return !!control && control.invalid && control.touched;
  }

  protected submit(): void {
    this.vm.onSubmit();
    if (this.vm.form.invalid) {
      requestAnimationFrame(() => {
        document.querySelector('.field.is-invalid, .check-row.is-invalid')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }
}
