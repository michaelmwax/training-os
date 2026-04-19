import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Upload, FileSpreadsheet, FileText, Image as ImageIcon, Plus,
  ChevronRight, Archive, CheckCircle2, AlertTriangle, X
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatRelative, phaseLabel } from '../lib/utils.js';
import { PageHeader, Section, Card, Empty, Spinner, Flag } from '../components/ui.jsx';

export default function Plans() {
  const [plans, setPlans] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [parsed, setParsed] = useState(null);  // result from /plans/upload-parse
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  async function refresh() {
    const list = await api.get('/plans');
    setPlans(list);
  }

  useEffect(() => { refresh().catch((e) => setError(e.message)); }, []);

  async function onFilePicked(file) {
    if (!file) return;
    setUploading(true);
    setError(null);
    setParsed(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const result = await api.upload('/plans/upload-parse', fd);
      setParsed(result);
    } catch (e) {
      setError(e.body?.error || e.message);
    } finally {
      setUploading(false);
    }
  }

  async function confirmParsed() {
    try {
      await api.post('/plans/confirm-parsed', {
        parsed: parsed.parsed,
        fileId: parsed.fileId
      });
      setParsed(null);
      setShowUpload(false);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!plans) return <div className="flex items-center gap-2 text-zinc-500"><Spinner /> Loading…</div>;

  const active = plans.filter((p) => p.is_active);
  const archived = plans.filter((p) => !p.is_active);

  return (
    <div>
      <PageHeader
        title="Plans"
        subtitle="Training blocks from coaches or the AI."
        actions={
          <button
            onClick={() => { setShowUpload(true); setParsed(null); setError(null); }}
            className="btn-primary"
          >
            <Upload className="w-4 h-4" /> Upload coach plan
          </button>
        }
      />

      {error && <div className="mb-4"><Flag severity="stop" message={error} /></div>}

      {showUpload && !parsed && (
        <Card className="mb-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="font-medium">Upload a plan</h3>
              <p className="text-sm text-zinc-500 mt-1">
                Excel (Trigonum), PDF, Word, or a photo of a printed plan. Claude will parse it — you review before saving.
              </p>
            </div>
            <button onClick={() => setShowUpload(false)} className="btn-ghost">
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.pdf,.docx,image/*"
            className="hidden"
            onChange={(e) => onFilePicked(e.target.files?.[0])}
          />

          <div
            className="border-2 border-dashed border-zinc-800 rounded-lg p-10 text-center hover:border-zinc-700 cursor-pointer transition-colors"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onFilePicked(e.dataTransfer.files?.[0]);
            }}
          >
            {uploading ? (
              <div className="flex items-center justify-center gap-3 text-zinc-400">
                <Spinner size={5} /> Parsing with Claude…
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 mx-auto text-zinc-600 mb-3" />
                <div className="text-sm text-zinc-300">Drop a file or click to browse</div>
                <div className="flex items-center justify-center gap-3 mt-3 text-xs text-zinc-500">
                  <span className="flex items-center gap-1"><FileSpreadsheet className="w-3 h-3" /> xlsx</span>
                  <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> pdf / docx</span>
                  <span className="flex items-center gap-1"><ImageIcon className="w-3 h-3" /> image</span>
                </div>
              </>
            )}
          </div>
        </Card>
      )}

      {parsed && <ParsedPreview parsed={parsed} onConfirm={confirmParsed} onCancel={() => setParsed(null)} onEdit={setParsed} />}

      <Section title="Active">
        {active.length === 0 ? (
          <Empty
            title="No active plans"
            description="Upload a coach plan or generate one via the AI coach."
            action={
              <div className="flex items-center justify-center gap-2">
                <button onClick={() => setShowUpload(true)} className="btn-primary">
                  <Upload className="w-4 h-4" /> Upload
                </button>
                <Link to="/coach" className="btn-secondary">
                  <Plus className="w-4 h-4" /> Generate with AI
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {active.map((p) => <PlanCard key={p.id} plan={p} onChange={refresh} />)}
          </div>
        )}
      </Section>

      {archived.length > 0 && (
        <Section title="Archived" className="mt-8">
          <div className="grid grid-cols-2 gap-3">
            {archived.map((p) => <PlanCard key={p.id} plan={p} onChange={refresh} archived />)}
          </div>
        </Section>
      )}
    </div>
  );
}

function PlanCard({ plan, onChange, archived }) {
  return (
    <Link to={`/plans/${plan.id}`} className="block">
      <Card className="hover:border-zinc-700 transition-colors cursor-pointer">
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <div className="font-medium truncate">{plan.name}</div>
            <div className="flex items-center gap-2 mt-2 text-xs text-zinc-500">
              <span className="chip">{plan.source}</span>
              {plan.phase && <span className="chip-accent">Phase {plan.phase} · {phaseLabel(plan.phase)}</span>}
              <span className="mono">{plan.session_count} sessions</span>
            </div>
            {archived && <div className="text-[11px] text-zinc-600 mt-2">Archived {formatRelative(plan.archived_at)}</div>}
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-600 flex-shrink-0" />
        </div>
      </Card>
    </Link>
  );
}

function ParsedPreview({ parsed: wrapper, onConfirm, onCancel, onEdit }) {
  const p = wrapper.parsed;
  const [name, setName] = useState(p.name);
  const [phase, setPhase] = useState(p.phase || '');
  const [source, setSource] = useState(p.source || 'trigonum');

  function save() {
    onEdit({
      ...wrapper,
      parsed: { ...p, name, phase: phase ? Number(phase) : null, source }
    });
  }

  return (
    <Card className="mb-6 border-accent/30">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-accent" />
          <div>
            <h3 className="font-medium">Parsed — review before saving</h3>
            <p className="text-sm text-zinc-500 mt-0.5">
              From <span className="mono">{wrapper.filename}</span> ·
              Confidence: <span className={`ml-1 ${p.confidence === 'high' ? 'text-emerald-400' : p.confidence === 'medium' ? 'text-amber-400' : 'text-red-400'}`}>{p.confidence}</span>
            </p>
          </div>
        </div>
        <button onClick={onCancel} className="btn-ghost"><X className="w-4 h-4" /></button>
      </div>

      {p.notes?.length > 0 && (
        <div className="mb-4 space-y-2">
          {p.notes.map((n, i) => <Flag key={i} severity="warn" message={n} />)}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div>
          <label className="label block mb-1">Name</label>
          <input className="input w-full" value={name} onChange={(e) => setName(e.target.value)} onBlur={save} />
        </div>
        <div>
          <label className="label block mb-1">Phase</label>
          <select className="input w-full" value={phase} onChange={(e) => { setPhase(e.target.value); save(); }}>
            <option value="">—</option>
            <option value="1">1 · Accumulation</option>
            <option value="2">2 · Transmutation</option>
            <option value="3">3 · Realization</option>
          </select>
        </div>
        <div>
          <label className="label block mb-1">Source</label>
          <select className="input w-full" value={source} onChange={(e) => { setSource(e.target.value); save(); }}>
            <option value="trigonum">Trigonum</option>
            <option value="mtm">MTM</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {p.blocks?.map((b, bi) => (
          <div key={bi} className="border border-zinc-800 rounded-md overflow-hidden">
            <div className="bg-zinc-900/70 px-4 py-2 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Block {b.letter}</span>
                <span className="chip text-[10px]">{b.pairing}</span>
              </div>
              <span className="text-xs text-zinc-500 mono">{b.exercises?.length || 0} exercises</span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-zinc-950/50">
                <tr className="text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="text-left px-4 py-2 font-medium w-12">Slot</th>
                  <th className="text-left px-4 py-2 font-medium">Exercise</th>
                  <th className="text-center px-3 py-2 font-medium w-14">Sets</th>
                  <th className="text-center px-3 py-2 font-medium w-16">Reps</th>
                  <th className="text-center px-3 py-2 font-medium w-16">Tempo</th>
                  <th className="text-center px-3 py-2 font-medium w-14">Rest</th>
                  <th className="text-center px-3 py-2 font-medium w-20">Equip</th>
                </tr>
              </thead>
              <tbody>
                {b.exercises?.map((ex, ei) => (
                  <tr key={ei} className="border-t border-zinc-900">
                    <td className="px-4 py-2.5 mono text-zinc-400">{ex.slotLabel}</td>
                    <td className="px-4 py-2.5">
                      {ex.name}
                      {ex.cues && <div className="text-[11px] text-zinc-500 mt-0.5">{ex.cues}</div>}
                    </td>
                    <td className="text-center mono text-zinc-300">{ex.prescribedSets}</td>
                    <td className="text-center mono text-zinc-300">{ex.prescribedReps}</td>
                    <td className="text-center mono text-zinc-300">{ex.tempo || '—'}</td>
                    <td className="text-center mono text-zinc-300">{ex.restSeconds ? `${ex.restSeconds}s` : '—'}</td>
                    <td className="text-center"><span className="chip text-[10px]">{ex.equipment || '—'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-end gap-2">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button onClick={onConfirm} className="btn-primary">
          <CheckCircle2 className="w-4 h-4" /> Save plan
        </button>
      </div>
    </Card>
  );
}
