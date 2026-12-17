import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';
import dayjs from 'dayjs';

import { MvpCard } from '@/components/MvpCard';
import { useMvpsContext } from '@/contexts/MvpsContext';
import { MvpsContainerFilter } from '@/components/MvpsContainerFilter';
import { MvpCardSkeleton } from '@/components/Skeletons/MvpCardSkeleton';
import { ModalEditMvp } from '@/modals';

import {
  RESPAWN_TIMER_SOON_THRESHOLD_MS,
  STALE_RESPAWN_THRESHOLD_MS,
} from '@/constants';
import { sortBy } from '@/utils/sort';
import { getMvpCooldownTime, getMvpRespawnTime } from '@/utils';

import {
  Container,
  Section,
  SectionTitle,
  MvpsContainer,
  StatusLegendBar,
  StatusLegendItem,
  StatusDot,
} from './styles';

function getActiveMvpTiming(mvp: IMvp, nowMs: number) {
  const respawnMs = getMvpRespawnTime(mvp);
  if (!mvp.deathTime || respawnMs === undefined) return null;

  const cooldownMs = getMvpCooldownTime(mvp);
  const windowMs =
    cooldownMs !== undefined ? cooldownMs : RESPAWN_TIMER_SOON_THRESHOLD_MS;

  const nextRespawnMs = dayjs(mvp.deathTime).add(respawnMs, 'ms').valueOf();
  const windowEndMs = nextRespawnMs + windowMs;
  const isStale = nowMs - windowEndMs > STALE_RESPAWN_THRESHOLD_MS;

  return { nextRespawnMs, windowEndMs, isStale };
}

export function Main() {
  const { activeMvps, allMvps, editingMvp, isLoading } = useMvpsContext();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [searchQuery, setSearchQuery] = useState<string>(
    sessionStorage.getItem('search') || ''
  );
  const [currentSort, setCurrentSort] = useState<string>(() => {
    const saved = sessionStorage.getItem('sort');
    // 'id' was the old default — migrate it to 'name'
    if (!saved || saved === 'id') return 'name';
    return saved;
  });
  const [reverseSort, setReverseSort] = useState<boolean>(
    sessionStorage.getItem('reverse') === 'true'
  );

  // Periodically refresh current time so MVPs crossing the stale threshold move down automatically
  useEffect(() => {
    if (activeMvps.length === 0) return;
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(interval);
  }, [activeMvps.length]);

  const allMvpsFilteredAndSorted = (
    searchQuery
      ? allMvps.filter((i) =>
          `${i.id}-${i.name}`
            .toLocaleLowerCase()
            .includes(searchQuery.toLocaleLowerCase())
        )
      : allMvps
  ).sort(sortBy(currentSort));

  const displayAllMvps = reverseSort
    ? allMvpsFilteredAndSorted.reverse()
    : allMvpsFilteredAndSorted;

  const sortedActiveMvps = [...activeMvps].sort((a, b) => {
    const timingA = getActiveMvpTiming(a, nowMs);
    const timingB = getActiveMvpTiming(b, nowMs);
    if (!timingA && !timingB) return 0;
    if (!timingA) return 1;
    if (!timingB) return -1;

    if (timingA.isStale !== timingB.isStale) {
      return timingA.isStale ? 1 : -1;
    }

    if (timingA.isStale) {
      return timingB.windowEndMs - timingA.windowEndMs;
    }

    return timingA.nextRespawnMs - timingB.nextRespawnMs;
  });

  return (
    <>
      <Container>
        {activeMvps.length > 0 && (
          <Section>
            <SectionTitle>
              <FormattedMessage id='active' />
            </SectionTitle>

            <StatusLegendBar>
              <StatusLegendItem>
                <StatusDot type='normal' />
                <span>
                  <strong>
                    <FormattedMessage id='respawn_in' />:
                  </strong>{' '}
                  <FormattedMessage id='legend_respawn_in' />
                </span>
              </StatusLegendItem>

              <StatusLegendItem>
                <StatusDot type='respawning' />
                <span>
                  <strong>
                    <FormattedMessage id='respawning' />:
                  </strong>{' '}
                  <FormattedMessage id='legend_respawning' />
                </span>
              </StatusLegendItem>

              <StatusLegendItem>
                <StatusDot type='passed' />
                <span>
                  <strong>
                    <FormattedMessage id='already_respawned' />:
                  </strong>{' '}
                  <FormattedMessage id='legend_already_respawned' />
                </span>
              </StatusLegendItem>
            </StatusLegendBar>

            <MvpsContainer>
              {sortedActiveMvps.map((mvp: IMvp) => (
                <MvpCard key={`${mvp.id}-${mvp.deathMap}`} mvp={mvp} />
              ))}
            </MvpsContainer>
          </Section>
        )}

        <Section>
          <SectionTitle>
            <FormattedMessage id='all' />
          </SectionTitle>

          <MvpsContainerFilter
            searchQuery={searchQuery}
            onChangeQuery={setSearchQuery}
            currentSort={currentSort}
            onSelectSort={setCurrentSort}
            isReverse={reverseSort}
            onReverse={() => setReverseSort((s) => !s)}
          />

          {isLoading && (
            <MvpsContainer>
              {[...Array(64)].map((_, index) => (
                <MvpCardSkeleton key={`skeleton-${index}`} />
              ))}
            </MvpsContainer>
          )}

          {displayAllMvps.length > 0 && (
            <MvpsContainer>
              {displayAllMvps.map((mvp: IMvp) => (
                <MvpCard key={`${mvp.id}-${mvp.name}`} mvp={mvp} />
              ))}
            </MvpsContainer>
          )}
        </Section>
      </Container>

      {!!editingMvp && <ModalEditMvp />}
    </>
  );
}
