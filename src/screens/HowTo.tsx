// How to study: the daily and weekly route this app walks you through. Method only, no study content.
// Each line names where it comes from: your Notion pages or the videos you shared.

const PLAYBOOK = 'https://app.notion.com/p/1de7d61fe5f24efaa1fe3db1345e7bbc';
const LOOP = 'https://app.notion.com/p/381da0eb6b0e81bdb5ebf8d048133d3d';

function Src({ children }: { children: React.ReactNode }) {
  return <span className="muted small"> · {children}</span>;
}

export function HowTo({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← Today</button>
      <h1>How to study</h1>
      <p className="small">
        One route, every day, about 30 minutes. The app tracks each step. A day counts once steps 1 and 3 are done.
      </p>

      <h2>Before anything: a focus</h2>
      <div className="panel">
        <p className="small" style={{ marginTop: 0 }}>
          Choose one or two concepts you need now, and write why: a class this week, a carousel, a student's question.
          New cards come only from your focus, so what you learn is what you'll use.
          <Src>your loop, step 0: “what problem is this helping me solve?”</Src>
        </p>
        <p className="small" style={{ marginBottom: 0 }}>
          Study it from your notes before you drill it, then stop gathering. More information past the point where you
          can try is procrastination with better branding.
          <Src>your loop, Stop rule · Learn to Learn: limit information</Src>
        </p>
      </div>

      <h2>Every day</h2>
      <ol className="plan panel">
        <li>
          <span className="num-dot">1</span>
          <div>
            <h3>Recall, 10 min</h3>
            <p className="small">
              Close your notes and explain the concept out loud or in writing: what causes what, how you'd cue it.
              Then tick the cards you covered. This is free recall, the kind that builds connected knowledge; flashcards only
              test single facts. Afterwards, be honest: did you connect ideas, or list facts?
              <Src>Playbook: free recall first · Justin Sung: reconstructive before reproductive · Learn to Learn: watch for isolated vs integrated</Src>
            </p>
          </div>
        </li>
        <li>
          <span className="num-dot">2</span>
          <div>
            <h3>Patch the holes, 10 min</h3>
            <p className="small">
              Reread only what your recall missed, and find where each piece connects to what you did remember.
              <Src>Playbook: patch holes after recall</Src>
            </p>
          </div>
        </li>
        <li>
          <span className="num-dot">3</span>
          <div>
            <h3>Reviews, in bursts</h3>
            <p className="small">
              Clear what's due in bursts of 5: waiting in line, between classes, before bed. Say the answer before you
              flip; recognizing it isn't knowing it. On a backlog day, 50 is enough.
              <Src>Ali Abdaal and Justin Sung: micro-sessions · College Info Geek: answer out loud</Src>
            </p>
          </div>
        </li>
        <li>
          <span className="num-dot">4</span>
          <div>
            <h3>Close, 2 min</h3>
            <p className="small">
              One cue, one question for the topic page, one thing to do differently tomorrow.
              <Src>your loop: every session closes with three outputs · Learn to Learn: monitor, then adjust</Src>
            </p>
          </div>
        </li>
      </ol>

      <h2>Spacing</h2>
      <div className="panel">
        <p className="small" style={{ margin: 0 }}>
          The app brings each concept back for recall 1 day, 7 days, then 30 days after your last dump. Cards follow their own
          schedule (FSRS).
          <Src>Playbook: 24 hours → 1 week → 1 month · your loop, step 7</Src>
        </p>
      </div>

      <h2>Every Sunday</h2>
      <div className="panel">
        <p className="small" style={{ marginTop: 0 }}><b>Go deeper.</b> Cards missed 3 times in a row: add a hook, split them, fix them in Notion, or let them go.</p>
        <p className="small"><b>Upgrade.</b> Cards right 3 times in a row: write a harder card that joins two of them (compare, predict, what breaks if).</p>
        <p className="small"><b>Consolidate and preview.</b> Dump what you studied this week; skim what's next.</p>
        <p className="small" style={{ marginBottom: 0 }}>
          <b>Keep or change your focus.</b> Look at your week's days and how many dumps were connected.
          <Src>Justin Sung: targeted review · the Ultimate Flashcard Tutorial: rule of three</Src>
        </p>
      </div>

      <h2>Making good cards</h2>
      <div className="panel">
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Group first. One card can cover a group when the group is what you need.</li>
          <li>One fact per card otherwise. A long list on the back is a bad card: you'll remember some and think you know it.</li>
          <li>Put context on the back: where it comes from, how it connects. Add your own hook.</li>
          <li>Only card what you'll forget even after you understand it. Fewer cards, more understanding.</li>
        </ul>
        <p className="small" style={{ marginBottom: 0 }}>
          <Src>the Ultimate Flashcard Tutorial · College Info Geek · Ali Abdaal · Justin Sung</Src>
        </p>
      </div>

      <p className="small">
        <a href={PLAYBOOK} target="_blank" rel="noreferrer">Study Playbook ↗</a> ·{' '}
        <a href={LOOP} target="_blank" rel="noreferrer">Study → Create → Teach → Audit ↗</a>
      </p>
    </div>
  );
}
