import { useState } from 'react';
import type { QueueItem } from './core/queue';
import { Decks } from './screens/Decks';
import { Progress } from './screens/Progress';
import { Session } from './screens/Session';
import { Settings } from './screens/Settings';
import { Speech } from './screens/Speech';
import { Today } from './screens/Today';
import { Weekly } from './screens/Weekly';
import { useApp } from './state';
import { IconDecks, IconProgress, IconSettings, IconSpeech, IconToday } from './ui/icons';

type Tab = 'today' | 'decks' | 'speech' | 'progress' | 'settings';

const TABS: { id: Tab; label: string; Icon: () => React.ReactElement }[] = [
  { id: 'today', label: 'Today', Icon: IconToday },
  { id: 'decks', label: 'Decks', Icon: IconDecks },
  { id: 'speech', label: 'Speech', Icon: IconSpeech },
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
  // ?tab=speech opens straight on a tab (Track 3 embeds the Speech tab this way).
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get('tab') as Tab | null;
    return t && TABS.some((x) => x.id === t) ? t : 'today';
  });
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [weeklyOpen, setWeeklyOpen] = useState(false);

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
      {tab === 'today' && !weeklyOpen && (
        <Today
          onStart={(items, title, mode = 'due') => setSession({ items, title, mode })}
          onOpenDecks={() => setTab('decks')}
          onOpenWeekly={() => setWeeklyOpen(true)}
        />
      )}
      {tab === 'today' && weeklyOpen && (
        <Weekly onBack={() => setWeeklyOpen(false)} onStart={(items, title, mode) => setSession({ items, title, mode })} />
      )}
      {tab === 'decks' && <Decks onStart={(items, title, mode) => setSession({ items, title, mode })} />}
      {tab === 'speech' && <Speech />}
      {tab === 'progress' && <Progress />}
      {tab === 'settings' && <Settings />}
      <div className="tabs">
        <nav aria-label="Main">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setWeeklyOpen(false); tick(); }}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
