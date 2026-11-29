import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PromoteFacade } from '../state/promote.facade';

interface PromoteTool {
  label: string;
  hint: string;
  icon: string;
  link: string;
  tone: 'primary' | 'sky' | 'ok' | 'warm';
}

/** Desktop promotion toolkit and pipeline shortcuts. */
@Component({
  selector: 'async-promote-tools-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './promote-tools.component.html',
  styleUrls: ['./promote-tools.component.scss'],
})
export class PromoteToolsDesktopComponent {
  protected readonly facade = inject(PromoteFacade);

  protected readonly pipelineTools: PromoteTool[] = [
    { label: 'Lead pipeline', hint: 'Work every conversation forward.', icon: 'person_search', link: '/dashboard/prospects/pipeline', tone: 'primary' },
    { label: 'Add prospect', hint: 'Capture a new conversation.', icon: 'person_add', link: '/dashboard/prospects/new', tone: 'ok' },
    { label: 'Follow-ups due', hint: 'Keep your promises on time.', icon: 'notifications_active', link: '/dashboard/prospects/reminders', tone: 'warm' },
    { label: 'Customer leads', hint: 'Buyers, repeat orders and retention.', icon: 'shopping_bag', link: '/dashboard/prospects/customer-leads', tone: 'sky' },
  ];

  protected readonly growthTools: PromoteTool[] = [
    { label: 'Partner acquisition', hint: 'Fund central lead generation.', icon: 'campaign', link: '/dashboard/campaigns', tone: 'warm' },
    { label: 'My store', hint: 'Share products alongside your page.', icon: 'storefront', link: '/dashboard/products/my-store', tone: 'primary' },
    { label: 'Ask Ora', hint: 'Get a promotion plan for today.', icon: 'auto_awesome', link: '/dashboard/ora', tone: 'sky' },
    { label: 'Team hub', hint: 'Grow the people you mentor.', icon: 'groups', link: '/dashboard/team', tone: 'ok' },
  ];
}
