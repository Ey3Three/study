import { useState } from 'react';
import type { QueueItem } from './core/queue';
import { Decks } from './screens/Decks';
import { Progress } from './screens/Progress';
import { Session } from './screens/Session';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { Weekly } from './screens/Weekly';
import { HowTo } from './screens/HowTo';
import { useApp } from './state';
import { IconDecks, IconProgress, IconSettings, IconToday } from './ui/icons';

type Tab = 'today' | 'decks' | 'progress' | 'settings';

const TABS: { id: Tab; label: string; Icon: () => React.ReactElement }[] = [
  { id: 'today', label: 'Today', Icon: IconToday },
  { id: 'decks', label: 'Decks', Icon: IconDecks },
  { id: 'progress', label: 'Progress', Icon: IconProgress },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

interface ActiveSession {
  items: QueueItem[];
  title: string;
  mode: 'due' | 'practice';
}

export function App() {
  const { ready, tick } = useApp();
  const [tab, setTab] = useState<Tab>('today');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [page, setPage] = useState<'weekly' | 'howto' | null>(null);

  if (!ready) return <div className="app"><div className="screen muted">Loading…</div></div>;

  if (session) {
    return (
      <div className="app">
        <Session {...session} onExit={() => { setSession(null); tick(); }} />
      </div>
    );
  }

  return (
    <div className="app">
      {tab === 'today' && page === null && (
        <Today
          onStart={(items, title, mode = 'due') => setSession({ items, title, mode })}
          onOpenDecks={() => setTab('decks')}
          onOpenWeekly={() => setPage('weekly')}
          onOpenHowTo={() => setPage('howto')}
        />
      )}
      {tab === 'today' && page === 'weekly' && (
        <Weekly onBack={() => setPage(null)} onStart={(items, title, mode) => setSession({ items, title, mode })} />
      )}
      {tab === 'today' && page === 'howto' && <HowTo onBack={() => setPage(null)} />}
      {tab === 'decks' && <Decks onStart={(items, title, mode) => setSession({ items, title, mode })} />}
      {tab === 'progress' && <Progress />}
      {tab === 'settings' && <Settings />}
      <div className="tabs">
        <nav aria-label="Main">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setPage(null); tick(); }}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
