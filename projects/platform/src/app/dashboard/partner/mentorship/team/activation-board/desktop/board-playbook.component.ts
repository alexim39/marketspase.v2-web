import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ActivationBoardFacade } from '../state/activation-board.facade';

/** Desktop activation playbook: path, first week, check-ins and training stamps. */
@Component({
  selector: 'async-board-playbook-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './board-playbook.component.html',
  styleUrls: ['./board-playbook.component.scss'],
})
export class BoardPlaybookDesktopComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected readonly path = [
    { step: 'Register', caption: 'Account created and profile set up', icon: 'person_add' },
    { step: 'Orientation', caption: 'How the hybrid business works', icon: 'school' },
    { step: 'Selling', caption: 'Product selling essentials confirmed', icon: 'menu_book' },
    { step: 'Sales OS', caption: 'Weekly sales operating system confirmed', icon: 'campaign' },
    { step: 'Partner', caption: 'Fully activated partner account', icon: 'verified' },
  ];

  protected readonly firstWeek = [
    { label: 'Profile and goal set', caption: 'A clear first target for the member.' },
    { label: 'First prospect added', caption: 'One real conversation in the pipeline.' },
    { label: 'Orientation confirmed', caption: 'The product story is understood.' },
    { label: 'Selling confirmed', caption: 'The first customer path is clear.' },
    { label: 'Sales OS confirmed', caption: 'The member can start sharing consistently.' },
    { label: 'First check-in logged', caption: 'You know exactly what to coach next.' },
  ];

  protected readonly cadence = [
    { title: 'Welcome call', caption: 'Within 24 hours of joining — expectations and the first task.' },
    { title: 'Day 3 check-in', caption: 'Remove blockers, confirm the first prospect or training step.' },
    { title: 'Day 7 review', caption: 'Celebrate the first win and set the next training milestone.' },
    { title: 'Ad-hoc coaching', caption: 'Use when at risk, stalled or ready for the next stage.' },
  ];
}
