import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp, Calendar, Target, HeartPulse, Sparkles, ChevronRight, Dumbbell
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatRelative, formatDate, confidenceColor } from '../lib/utils.js';
import { PageHeader, Section, Card, Stat, Empty, Spinner } from '../components/ui.jsx';

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([
      api.get('/sessions?limit=5'),
      api.get('/checkins/needed'),
      api.get('/goals'),
      api.get('/e1rms'),
      api.get('/events'),
      api.get('/plans')
    ]).then(([sessions, checkinNeeded, goals, e1rms, events, plans]) =>
      setData({ sessions, checkinNeeded, goals, e1rms, events, plans })
    ).catch((e) => setData({ error: e.message }));
  }, []);

  if (!data) return <div className="flex items-center gap-2 text-zinc-500"><Spinner /> Loading…</div>;
  if (data.error) return <div className="text-red-400">Error: {data.error}. Set your secret in Settings.</div>;

  const { sessions, checkinNeeded, goals, e1rms, events, plans } = data;
  const activeGoals = goals.filter((g) => g.status === 'active' || g.status === 'proposed');
  const lastSession = sessions[0];
  const activePlans = plans.filter((p) => p.is_active);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Training state at a glance."
      />

      {checkinNeeded?.needed && (
        <div className="mb-6 card p-4 border-accent/40 bg-accent/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <HeartPulse className="w-5 h-5 text-accent" />
              <div>
                <div className="font-medium text-zinc-100">Check-in due</div>
                <div className="text-sm text-zinc-400">
                  {checkinNeeded.sessionsSince} sessions since your last check-in. 30 seconds.
                </div>
              </div>
            </div>
            <Link to="/checkin" className="btn-primary">
              Start check-in <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-4 gap-3 mb-8">
        <Stat
          label="Last session"
          value={lastSession ? formatRelative(lastSession.session_date) : '—'}
          sub={lastSession?.plan_name || ''}
        />
        <Stat
          label="Active plans"
          value={activePlans.length}
          sub={activePlans[0]?.name || 'none'}
        />
        <Stat
          label="Active goals"
          value={activeGoals.length}
          sub={`${goals.filter(g => g.status === 'achieved').length} achieved`}
        />
        <Stat
          label="Tracked lifts"
          value={e1rms.length}
          sub="with e1RM estimates"
        />
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Recent sessions */}
        <Section
          title="Recent sessions"
          action={<Link to="/session" className="btn-ghost text-xs"><Dumbbell className="w-3.5 h-3.5" /> New</Link>}
        >
          {sessions.length === 0 ? (
            <Empty
              title="No sessions logged yet"
              description="Start by uploading a plan or logging a session."
              action={<Link to="/plans" className="btn-primary">Upload a plan</Link>}
            />
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-zinc-900">
                {sessions.map((s) => (
                  <li key={s.id} className="px-4 py-3 hover:bg-zinc-900/50 transition-colors">
                    <Link to={`/session?resume=${s.id}`} className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium">{s.plan_name || 'Ad-hoc session'}</div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          {formatDate(s.session_date)} · {s.set_count} sets
                          {s.session_rpe && ` · RPE ${s.session_rpe}`}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Section>

        {/* Top e1RMs */}
        <Section
          title="Estimated 1RMs"
          action={<Link to="/settings" className="btn-ghost text-xs"><TrendingUp className="w-3.5 h-3.5" /> View all</Link>}
        >
          {e1rms.length === 0 ? (
            <Empty title="No estimates yet" description="Log a session and Epley does the rest." />
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-zinc-900">
                {e1rms.slice(0, 6).map((e) => (
                  <li key={e.id} className="px-4 py-3 flex items-center justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm truncate">{e.exercise_name}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 mono truncate">{e.based_on_desc}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold mono">{Number(e.e1rm_kg).toFixed(1)} kg</div>
                      <div className={`text-[10px] uppercase tracking-wider ${confidenceColor(e.confidence)}`}>
                        {e.confidence}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Section>

        {/* Goals */}
        <Section
          title="Active goals"
          action={<Target className="w-4 h-4 text-zinc-600" />}
        >
          {activeGoals.length === 0 ? (
            <Empty title="No active goals" description="The AI coach will propose some." />
          ) : (
            <div className="space-y-2">
              {activeGoals.slice(0, 4).map((g) => (
                <Card key={g.id} padded={false} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{g.text}</div>
                      {g.target_value && (
                        <div className="text-xs text-zinc-500 mt-0.5 mono">→ {g.target_value}</div>
                      )}
                    </div>
                    {g.target_date && (
                      <span className="chip whitespace-nowrap">
                        <Calendar className="w-3 h-3" /> {formatDate(g.target_date)}
                      </span>
                    )}
                  </div>
                  {g.status === 'proposed' && (
                    <div className="text-[10px] uppercase tracking-wider text-amber-400 mt-2">Proposed by AI coach</div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </Section>

        {/* Upcoming events */}
        <Section
          title="Upcoming events"
          action={<Calendar className="w-4 h-4 text-zinc-600" />}
        >
          {events.length === 0 ? (
            <Empty title="Nothing on the horizon" description="Add sport events in Settings." />
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-zinc-900">
                {events.slice(0, 5).map((e) => (
                  <li key={e.id} className="px-4 py-3 flex items-center justify-between">
                    <div>
                      <div className="text-sm">{e.name}</div>
                      <div className="text-xs text-zinc-500 mt-0.5 mono">
                        {formatDate(e.start_date)}{e.end_date && ` – ${formatDate(e.end_date)}`}
                      </div>
                    </div>
                    <span className="chip text-[10px]">{e.event_type}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Section>
      </div>

      {/* CTA band */}
      <div className="mt-8">
        <Card className="flex items-center justify-between bg-gradient-to-r from-zinc-900 to-zinc-900/40">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-md bg-accent/15 border border-accent/40 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-accent" />
            </div>
            <div>
              <div className="font-medium">Ready for the coach?</div>
              <div className="text-sm text-zinc-400">Get set-by-set progression based on your recent sessions.</div>
            </div>
          </div>
          <Link to="/coach" className="btn-primary">Open AI Coach</Link>
        </Card>
      </div>
    </div>
  );
}
