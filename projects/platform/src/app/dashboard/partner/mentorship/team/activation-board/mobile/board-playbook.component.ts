import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ActivationBoardFacade } from '../state/activation-board.facade';

/** Mobile activation playbook: path, first week, check-ins and training stamps. */
@Component({
  selector: 'async-board-playbook-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './board-playbook.component.html',
  styleUrls: ['./board-playbook.component.scss'],
})
export class BoardPlaybookMobileComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected readonly path = [
    { step: 'Register', caption: 'Account created and profile set up', icon: 'person_add' },
    { step: 'IPO', caption: 'Introductory product overview confirmed', icon: 'school' },
    { step: 'QSG', caption: 'Quick start guide confirmed', icon: 'menu_book' },
    { step: 'SMO', caption: 'Social media overview confirmed', icon: 'campaign' },
    { step: 'Partner', caption: 'Fully activated partner account', icon: 'verified' },
  ];

  protected readonly firstWeek = [
    { label: 'Profile and goal set', caption: 'A clear first target for the member.' },
    { label: 'First prospect added', caption: 'One real conversation in the pipeline.' },
    { label: 'IPO confirmed', caption: 'The product story is understood.' },
    { label: 'QSG confirmed', caption: 'The first customer path is clear.' },
    { label: 'SMO confirmed', caption: 'The member can start sharing consistently.' },
    { label: 'First check-in logged', caption: 'You know exactly what to coach next.' },
  ];

  protected readonly cadence = [
    { title: 'Welcome call', caption: 'Within 24 hours of joining — expectations and first task.' },
    { title: 'Day 3 check-in', caption: 'Remove blockers, confirm the first prospect or training step.' },
    { title: 'Day 7 review', caption: 'Celebrate the first win and set the next training milestone.' },
    { title: 'Ad-hoc coaching', caption: 'Use when at risk, stalled or ready for the next stage.' },
  ];
}
