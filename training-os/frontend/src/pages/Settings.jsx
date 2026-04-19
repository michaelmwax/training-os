import { useEffect, useState } from 'react';
import {
  Key, User, Dumbbell, Activity, Calendar, Plus, Trash2, Save, TrendingUp
} from 'lucide-react';
import { api, getSecret, setSecret } from '../lib/api.js';
import { formatDate, confidenceColor } from '../lib/utils.js';
import { PageHeader, Section, Card, Spinner, Flag, Divider, Empty } from '../components/ui.jsx';

export default function Settings() {
  return (
    <div>
      <PageHeader title="Settings" subtitle="Athlete data, equipment, sport load, events." />

      <div className="space-y-6">
        <SecretSection />
        <AthleteSection />
        <PlatesSection />
        <SportLoadSection />
        <EventsSection />
        <E1RMSection />
      </div>
    </div>
  );
}

// ----- Secret -----
function SecretSection() {
  const [secret, setSecretLocal] = useState(getSecret());
  const [saved, setSaved] = useState(false);

  function save() {
    setSecret(secret);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Key className="w-4 h-4 text-zinc-500" />
        <h3 className="font-medium">API secret</h3>
      </div>
      <p className="text-sm text-zinc-500 mb-4">
        Shared-secret auth. Must match the backend's <span className="mono">ATHLETE_SECRET</span> env var.
        Stored in this browser only.
      </p>
      <div className="flex items-center gap-2">
        <input
          type="password" value={secret} onChange={(e) => setSecretLocal(e.target.value)}
          className="input flex-1" placeholder="Paste your secret"
        />
        <button onClick={save} className="btn-primary">
          <Save className="w-4 h-4" /> Save
        </button>
      </div>
      {saved && <div className="mt-3"><Flag severity="ok" message="Saved to local storage." /></div>}
    </Card>
  );
}

// ----- Athlete -----
function AthleteSection() {
  const [a, setA] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { api.get('/athlete').then(setA).catch(() => {}); }, []);

  if (!a) {
    return (
      <Card>
        <div className="flex items-center gap-2 text-zinc-500"><Spinner /> Loading athlete…</div>
      </Card>
    );
  }

  async function save() {
    await api.patch('/athlete', {
      bodyweight_kg: Number(a.bodyweight_kg),
      body_fat_pct: a.body_fat_pct ? Number(a.body_fat_pct) : null,
      lean_mass_kg: a.lean_mass_kg ? Number(a.lean_mass_kg) : null,
      age: a.age ? Number(a.age) : null,
      long_term_goal: a.long_term_goal
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const field = (k) => (v) => setA((cur) => ({ ...cur, [k]: v }));

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <User className="w-4 h-4 text-zinc-500" />
        <h3 className="font-medium">Athlete</h3>
      </div>
      <div className="grid grid-cols-4 gap-3">
        <Field label="Bodyweight (kg)" type="number" step="0.1"
          value={a.bodyweight_kg} onChange={field('bodyweight_kg')} />
        <Field label="Body fat %" type="number" step="0.1"
          value={a.body_fat_pct ?? ''} onChange={field('body_fat_pct')} />
        <Field label="Lean mass (kg)" type="number" step="0.1"
          value={a.lean_mass_kg ?? ''} onChange={field('lean_mass_kg')} />
        <Field label="Age" type="number"
          value={a.age ?? ''} onChange={field('age')} />
      </div>
      <div className="mt-3">
        <label className="label block mb-1">Long-term goal</label>
        <textarea
          className="input w-full" rows={2}
          value={a.long_term_goal ?? ''}
          onChange={(e) => field('long_term_goal')(e.target.value)}
        />
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        {saved && <span className="text-xs text-emerald-400">✓ Saved</span>}
        <button onClick={save} className="btn-primary"><Save className="w-4 h-4" /> Save</button>
      </div>
    </Card>
  );
}

function Field({ label, ...props }) {
  const { value, onChange, ...rest } = props;
  return (
    <div>
      <label className="label block mb-1">{label}</label>
      <input
        {...rest}
        className="input w-full"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// ----- Plates -----
function PlatesSection() {
  const [plates, setPlates] = useState([]);
  const [saved, setSaved] = useState(false);

  async function refresh() { setPlates(await api.get('/plates')); }
  useEffect(() => { refresh().catch(() => {}); }, []);

  function update(i, patch) {
    setPlates((cur) => cur.map((p, idx) => idx === i ? { ...p, ...patch } : p));
  }
  function remove(i) {
    setPlates((cur) => cur.filter((_, idx) => idx !== i));
  }
  function add() {
    setPlates((cur) => [...cur, { equipment: 'LH', plate_kg: 2.5, pair_count: 2 }]);
  }
  async function save() {
    await api.put('/plates', { plates });
    setSaved(true); setTimeout(() => setSaved(false), 2000);
    refresh();
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4 text-zinc-500" />
          <h3 className="font-medium">Plate inventory</h3>
        </div>
        <button onClick={add} className="btn-ghost text-xs">
          <Plus className="w-3.5 h-3.5" /> Add plate
        </button>
      </div>
      <p className="text-sm text-zinc-500 mb-4">
        Used for load-snapping AI-prescribed weights to what you can actually build on the bar.
      </p>

      {plates.length === 0 ? (
        <Empty title="No plates configured" description="Add plates to enable load-snapping." />
      ) : (
        <div className="space-y-2">
          {plates.map((p, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <select
                className="input col-span-3"
                value={p.equipment}
                onChange={(e) => update(i, { equipment: e.target.value })}
              >
                <option value="LH">LH · Langhantel</option>
                <option value="SZ">SZ · SZ-Stange</option>
                <option value="KH">KH · Kurzhantel</option>
                <option value="Machine">Machine</option>
              </select>
              <input
                type="number" step="0.25" placeholder="kg"
                className="input col-span-4"
                value={p.plate_kg}
                onChange={(e) => update(i, { plate_kg: Number(e.target.value) })}
              />
              <input
                type="number" min="1" placeholder="pairs"
                className="input col-span-4"
                value={p.pair_count}
                onChange={(e) => update(i, { pair_count: Number(e.target.value) })}
              />
              <button onClick={() => remove(i)} className="btn-ghost col-span-1">
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-end gap-3">
        {saved && <span className="text-xs text-emerald-400">✓ Saved</span>}
        <button onClick={save} className="btn-primary"><Save className="w-4 h-4" /> Save inventory</button>
      </div>
    </Card>
  );
}

// ----- Sport load -----
function SportLoadSection() {
  const [weeks, setWeeks] = useState([]);
  const [neuroHours, setNeuroHours] = useState('');
  const [aerobicHours, setAerobicHours] = useState('');
  const [notes, setNotes] = useState('');

  async function refresh() { setWeeks(await api.get('/sport-load')); }
  useEffect(() => { refresh().catch(() => {}); }, []);

  // Monday of current week
  const monday = (() => {
    const d = new Date();
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - (day - 1));
    return d.toISOString().slice(0, 10);
  })();

  async function logWeek() {
    await api.post('/sport-load', {
      week_start: monday,
      neuromuscular_hours: Number(neuroHours || 0),
      aerobic_hours: Number(aerobicHours || 0),
      notes
    });
    setNeuroHours(''); setAerobicHours(''); setNotes('');
    refresh();
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-4 h-4 text-zinc-500" />
        <h3 className="font-medium">Sport load</h3>
      </div>
      <p className="text-sm text-zinc-500 mb-4">
        Weekly hours split by interference profile. Neuromuscular = MTB descents, tennis, trail running, overhead surf.
        Aerobic = road cycling, Z2 running, flat paddling.
      </p>

      <div className="grid grid-cols-12 gap-2 mb-4">
        <div className="col-span-3">
          <label className="label block mb-1">Neuromuscular hrs</label>
          <input type="number" step="0.5" className="input w-full"
            value={neuroHours} onChange={(e) => setNeuroHours(e.target.value)} placeholder="3.0" />
        </div>
        <div className="col-span-3">
          <label className="label block mb-1">Aerobic hrs</label>
          <input type="number" step="0.5" className="input w-full"
            value={aerobicHours} onChange={(e) => setAerobicHours(e.target.value)} placeholder="3.0" />
        </div>
        <div className="col-span-4">
          <label className="label block mb-1">Notes</label>
          <input className="input w-full" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="col-span-2 flex items-end">
          <button onClick={logWeek} className="btn-primary w-full justify-center">Log week</button>
        </div>
      </div>

      <Divider />

      {weeks.length === 0 ? (
        <div className="text-xs text-zinc-500">No weeks logged yet.</div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
              <th className="text-left py-2">Week</th>
              <th className="text-center py-2">Neuro</th>
              <th className="text-center py-2">Aerobic</th>
              <th className="text-center py-2">Total</th>
              <th className="text-left py-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {weeks.slice(0, 8).map((w) => (
              <tr key={w.id} className="border-b border-zinc-900/60">
                <td className="py-2 mono text-zinc-400">{formatDate(w.week_start)}</td>
                <td className="text-center mono">{Number(w.neuromuscular_hours).toFixed(1)}h</td>
                <td className="text-center mono">{Number(w.aerobic_hours).toFixed(1)}h</td>
                <td className="text-center mono text-zinc-300">
                  {(Number(w.neuromuscular_hours) + Number(w.aerobic_hours)).toFixed(1)}h
                </td>
                <td className="text-xs text-zinc-500 py-2">{w.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

// ----- Events -----
function EventsSection() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({
    name: '', start_date: '', end_date: '', priority: 'B', event_type: 'surf'
  });

  async function refresh() { setEvents(await api.get('/events')); }
  useEffect(() => { refresh().catch(() => {}); }, []);

  async function add() {
    if (!form.name || !form.start_date) return;
    await api.post('/events', form);
    setForm({ name: '', start_date: '', end_date: '', priority: 'B', event_type: 'surf' });
    refresh();
  }

  async function remove(id) {
    await api.del(`/events/${id}`);
    refresh();
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Calendar className="w-4 h-4 text-zinc-500" />
        <h3 className="font-medium">Events</h3>
      </div>
      <p className="text-sm text-zinc-500 mb-4">
        Sport events and travel. The Mills surf framework auto-activates if a surf event is within 4 weeks.
      </p>

      <div className="grid grid-cols-12 gap-2 mb-4">
        <input className="input col-span-3" placeholder="Event name"
          value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input type="date" className="input col-span-2"
          value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
        <input type="date" className="input col-span-2"
          value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
        <select className="input col-span-2" value={form.event_type}
          onChange={(e) => setForm({ ...form, event_type: e.target.value })}>
          <option value="surf">surf</option>
          <option value="mtb">mtb</option>
          <option value="road">road</option>
          <option value="tennis">tennis</option>
          <option value="cycling_event">cycling event</option>
          <option value="travel_recovery">travel (recovery)</option>
          <option value="other">other</option>
        </select>
        <select className="input col-span-1" value={form.priority}
          onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          <option value="A">A</option>
          <option value="B">B</option>
          <option value="C">C</option>
        </select>
        <button onClick={add} className="btn-primary col-span-2 justify-center">Add</button>
      </div>

      {events.length === 0 ? (
        <div className="text-xs text-zinc-500">No upcoming events.</div>
      ) : (
        <table className="w-full text-sm">
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-b border-zinc-900/60">
                <td className="py-2">{e.name}</td>
                <td className="py-2 text-xs text-zinc-500 mono">
                  {formatDate(e.start_date)}{e.end_date && ` – ${formatDate(e.end_date)}`}
                </td>
                <td className="py-2"><span className="chip text-[10px]">{e.event_type}</span></td>
                <td className="py-2"><span className="chip text-[10px]">Priority {e.priority}</span></td>
                <td className="text-right">
                  <button onClick={() => remove(e.id)} className="btn-ghost">
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

// ----- e1RMs -----
function E1RMSection() {
  const [e1rms, setE1rms] = useState([]);
  useEffect(() => { api.get('/e1rms').then(setE1rms).catch(() => {}); }, []);

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4 text-zinc-500" />
        <h3 className="font-medium">Estimated 1RMs</h3>
      </div>
      <p className="text-sm text-zinc-500 mb-4">
        Auto-computed via Epley (+ Brzycki when reps ≤ 6). Refreshed after each session.
      </p>

      {e1rms.length === 0 ? (
        <Empty title="No estimates yet" description="Log some sessions to populate e1RMs." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
              <th className="text-left py-2">Exercise</th>
              <th className="text-right py-2">e1RM</th>
              <th className="text-center py-2">Confidence</th>
              <th className="text-left py-2">Based on</th>
            </tr>
          </thead>
          <tbody>
            {e1rms.map((e) => (
              <tr key={e.id} className="border-b border-zinc-900/60">
                <td className="py-2">{e.exercise_name}</td>
                <td className="text-right mono font-semibold">{Number(e.e1rm_kg).toFixed(1)} kg</td>
                <td className={`text-center text-[10px] uppercase tracking-wider ${confidenceColor(e.confidence)}`}>
                  {e.confidence}
                </td>
                <td className="text-xs text-zinc-500 mono py-2">{e.based_on_desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
