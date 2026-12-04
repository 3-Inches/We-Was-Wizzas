// The Game Table: where the saga is played. Its pages: the Overview (what needs attention, the
// covenants, after a story), Seasons (what everyone does, and moving time on), the Chronicle (each
// season told as a story), Dice (every roll at the
// table), Possessions (what each one owns: items, a talisman, a familiar), the Market & Treasury,
// City & Guild, and Massed combat (raising an army, Lords of Men).

import { lazy, Suspense, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useSaga } from '../../store/hooks';
import { useStore } from '../../store/store';
import { Empty, Tabs } from '../kit';
import { TABLE_TABS, type TableTab } from '../routes';

const DashboardPage = lazy(() => import('./DashboardPage'));
const SeasonsPage = lazy(() => import('./SeasonsPage'));
const ChroniclePage = lazy(() => import('./ChroniclePage'));
const SocietyPage = lazy(() => import('./SocietyPage'));
const DicePage = lazy(() => import('./DicePage'));
const PossessionsPage = lazy(() => import('./PossessionsPage'));
const MarketPage = lazy(() => import('./MarketPage'));
const CityGuildPage = lazy(() => import('./CityGuildPage'));
const BattlePage = lazy(() => import('./BattlePage'));

const LABELS: Record<TableTab, string> = { overview: 'Overview', seasons: 'Seasons', chronicle: 'Chronicle', society: 'Society & the Tribunal', dice: 'Dice', items: 'Possessions', market: 'Market & Treasury', guild: 'City & Guild', battle: 'Massed combat' };

export default function GameTablePage() {
  const { sagaId } = useParams();
  const saga = useSaga(sagaId);
  const setActive = useStore((s) => s.setActiveSaga);
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: TableTab = (TABLE_TABS as readonly string[]).includes(raw ?? '') ? (raw as TableTab) : 'overview';
  useEffect(() => {
    if (sagaId) setActive(sagaId);
  }, [sagaId, setActive]);
  if (!saga) return <Empty>Saga not found.</Empty>;
  return (
    <div className="stack">
      <div className="topbar">
        <h1>
          Game Table · {saga.currentSeason} {saga.currentYear}
        </h1>
      </div>
      <div data-tour="table-tabs">
        <Tabs
          tabs={TABLE_TABS.map((t) => ({ id: t, label: LABELS[t] }))}
          value={tab}
          onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })}
        />
      </div>
      <Suspense fallback={<div className="muted">Loading…</div>}>
        {tab === 'overview' && <DashboardPage />}
        {tab === 'seasons' && <SeasonsPage />}
        {tab === 'chronicle' && <ChroniclePage />}
        {tab === 'society' && <SocietyPage />}
        {tab === 'dice' && <DicePage />}
        {tab === 'items' && <PossessionsPage />}
        {tab === 'market' && <MarketPage />}
        {tab === 'guild' && <CityGuildPage />}
        {tab === 'battle' && <BattlePage />}
      </Suspense>
    </div>
  );
}
