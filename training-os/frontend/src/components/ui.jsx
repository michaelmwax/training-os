import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-start justify-between mb-6 pb-5 border-b border-zinc-900">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-zinc-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, action, children, className = '' }) {
  return (
    <section className={className}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-3">
          {title && <h2 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ children, className = '', padded = true }) {
  return (
    <div className={`card ${padded ? 'p-5' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, className = '' }) {
  return (
    <div className={`card p-4 ${className}`}>
      <div className="label">{label}</div>
      <div className="text-2xl font-semibold mt-1 mono">{value}</div>
      {sub && <div className="text-xs text-zinc-500 mt-1">{sub}</div>}
    </div>
  );
}

export function Flag({ severity = 'info', message, context }) {
  const cfg = {
    info:  { Icon: Info,           cls: 'border-sky-900/50 bg-sky-950/30 text-sky-300' },
    warn:  { Icon: AlertTriangle,  cls: 'border-amber-900/50 bg-amber-950/30 text-amber-300' },
    stop:  { Icon: XCircle,        cls: 'border-red-900/50 bg-red-950/30 text-red-300' },
    ok:    { Icon: CheckCircle2,   cls: 'border-emerald-900/50 bg-emerald-950/30 text-emerald-300' }
  }[severity] || { Icon: Info, cls: 'border-zinc-800 bg-zinc-900 text-zinc-300' };

  const { Icon, cls } = cfg;
  return (
    <div className={`flex gap-3 px-4 py-3 rounded-md border ${cls}`}>
      <Icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
      <div className="text-sm">
        <div>{message}</div>
        {context && <div className="text-xs opacity-60 mt-1 mono">{context}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, description, action }) {
  return (
    <div className="card p-8 text-center">
      <div className="text-zinc-400 font-medium">{title}</div>
      {description && <div className="text-sm text-zinc-500 mt-1">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 4 }) {
  return (
    <div
      className={`inline-block border-2 border-zinc-700 border-t-accent rounded-full animate-spin`}
      style={{ width: `${size * 0.25}rem`, height: `${size * 0.25}rem` }}
    />
  );
}

export function Divider() {
  return <div className="border-t border-zinc-900 my-4" />;
}
