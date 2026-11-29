import { inject, Injectable } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, of, shareReplay } from 'rxjs';
import { NetworkService } from '../../dashboard/network/tree/network.service';
import { PresenceService, PresenceStatus } from '../../core/presence/presence.service';

export interface PersonIdentity {
  photo: string | null;
  presence: PresenceStatus;
}

type MemberProfile = { photo: string | null; lastSeenAt: string | null; at: number };

const ID_RE = /^[a-fA-F0-9]{24}$/;
const PROFILE_TTL_MS = 5 * 60_000;

/**
 * Resolves real profile photos and presence for platform user ids.
 *
 * Presence is bulk-loaded per resolve call; profile photos come from the
 * existing member360 read and are cached briefly so list pages can reuse the
 * same person without extra requests. Non-users simply resolve to no profile
 * and the shared avatar falls back to initials.
 */
@Injectable({ providedIn: 'root' })
export class PeopleIdentityService {
  private readonly network = inject(NetworkService);
  private readonly presenceApi = inject(PresenceService);
  private readonly profiles = new Map<string, MemberProfile>();
  private readonly inflight = new Map<string, Observable<{ photo: string | null; lastSeenAt: string | null }>>();

  resolve(ids: Array<string | null | undefined>): Observable<Record<string, PersonIdentity>> {
    const clean = [...new Set(
      (ids ?? []).map((id) => String(id ?? '').trim()).filter((id) => ID_RE.test(id)),
    )];
    if (clean.length === 0) return of({});

    const now = Date.now();
    const profileRequests = clean.map((id) => {
      const hit = this.profiles.get(id);
      if (hit && now - hit.at < PROFILE_TTL_MS) {
        return of({ photo: hit.photo, lastSeenAt: hit.lastSeenAt });
      }
      return this.memberProfile(id);
    });

    return forkJoin({
      presence: this.presenceApi.lookup(clean),
      profiles: forkJoin(profileRequests),
    }).pipe(
      map(({ presence, profiles }) => {
        const out: Record<string, PersonIdentity> = {};
        clean.forEach((id, index) => {
          const profile = profiles[index] ?? { photo: null, lastSeenAt: null };
          const lastSeen = presence[id] ?? profile.lastSeenAt ?? null;
          const identity: PersonIdentity = {
            photo: profile.photo,
            presence: this.presenceApi.statusOf(lastSeen),
          };
          this.profiles.set(id, { photo: profile.photo, lastSeenAt: lastSeen, at: Date.now() });
          out[id] = identity;
        });
        return out;
      }),
      catchError(() => of({})),
    );
  }

  private memberProfile(id: string): Observable<{ photo: string | null; lastSeenAt: string | null }> {
    const existing = this.inflight.get(id);
    if (existing) return existing;

    const request = this.network.member360(id).pipe(
      map((response) => {
        const data = (response as {
          data?: { profileImage?: string | null; lastSeenAt?: string | null };
        } | null)?.data;
        return {
          photo: data?.profileImage ?? null,
          lastSeenAt: data?.lastSeenAt ?? null,
        };
      }),
      catchError(() => of({ photo: null, lastSeenAt: null })),
      finalize(() => this.inflight.delete(id)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inflight.set(id, request);
    return request;
  }
}
