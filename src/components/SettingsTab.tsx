import { useRef, useState } from 'react';
import {
  Database,
  Download,
  Moon,
  Sun,
  Monitor,
  Trash2,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import type { UserMeta } from '../types';
import { exportProgressBackup, importProgressBackup, type BackupPayload } from '../lib/db';

interface SettingsTabProps {
  meta: UserMeta;
  wordsCount: number;
  trackedCount: number;
  storagePersisted: boolean;
  isOnline: boolean;
  onUpdateMeta: (patch: Partial<UserMeta>) => void;
  onDataImported: () => Promise<void>;
  onResetProgress: () => Promise<void>;
}

export function SettingsTab({
  meta,
  wordsCount,
  trackedCount,
  storagePersisted,
  isOnline,
  onUpdateMeta,
  onDataImported,
  onResetProgress,
}: SettingsTabProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3200);
  };

  const handleExport = async () => {
    const data = await exportProgressBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vn-core-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Backup downloaded to device.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await importProgressBackup(parsed);
      await onDataImported();
      showNotice('Progress restored from backup.');
    } catch {
      showNotice('Could not read backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4 pb-nav">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white">
          Settings
        </h1>
        <p className="text-xs font-medium text-muted dark:text-zinc-400">
          Customize your training & offline storage
        </p>
      </div>

      {notice && (
        <div className="animate-pop-in flex items-center gap-2 rounded-2xl border border-jade-200 bg-jade-50 px-4 py-3 text-xs font-bold text-jade-800 dark:border-jade-700/40 dark:bg-jade-900/30 dark:text-jade-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Goals & Session */}
      <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div>
          <div className="mb-2 flex items-center justify-between text-sm font-bold text-ink dark:text-white">
            <span>Daily Goal</span>
            <span className="text-lacquer-600 dark:text-lacquer-200">{meta.dailyGoal} words</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[10, 20, 30, 50].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onUpdateMeta({ dailyGoal: g })}
                className={`h-10 rounded-xl text-xs font-extrabold transition ${
                  meta.dailyGoal === g
                    ? 'bg-lacquer-600 text-white'
                    : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-sm font-bold text-ink dark:text-white">
            <span>Session Length</span>
            <span className="text-lacquer-600 dark:text-lacquer-200">
              {meta.sessionLength} questions
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[5, 10, 15, 20].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdateMeta({ sessionLength: n })}
                className={`h-10 rounded-xl text-xs font-extrabold transition ${
                  meta.sessionLength === n
                    ? 'bg-lacquer-600 text-white'
                    : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Preferences */}
      <div className="divide-y divide-zinc-100 rounded-3xl border border-zinc-200/80 bg-white px-5 shadow-xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-obsidian-card">
        <ToggleRow
          label="Auto-pronounce (TTS)"
          desc="Speak Vietnamese words using device speech"
          checked={meta.soundEnabled}
          onChange={(v) => onUpdateMeta({ soundEnabled: v })}
        />
        <ToggleRow
          label="Telex typing assist"
          desc="Convert aa→â, aw→ă, s/f/r/x/j tones on Level 3"
          checked={meta.telexAssist}
          onChange={(v) => onUpdateMeta({ telexAssist: v })}
        />
        <ToggleRow
          label="Haptic feedback"
          desc="Gentle vibration on right/wrong answers"
          checked={meta.hapticsEnabled}
          onChange={(v) => onUpdateMeta({ hapticsEnabled: v })}
        />
        <div className="py-4">
          <div className="mb-2 text-sm font-bold text-ink dark:text-white">Appearance</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['system', 'System', Monitor],
                ['light', 'Light', Sun],
                ['dark', 'Dark', Moon],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateMeta({ theme: id })}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                  meta.theme === id
                    ? 'bg-ink text-white dark:bg-white dark:text-obsidian'
                    : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Offline Database & Backup */}
      <div className="space-y-3 rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-jade-600 dark:text-jade-400" />
          <div>
            <div className="text-sm font-bold text-ink dark:text-white">Offline Database</div>
            <div className="text-xs text-muted dark:text-zinc-400">
              {wordsCount.toLocaleString()} words cached · {trackedCount} tracked ·{' '}
              {storagePersisted ? 'Persistent' : 'Standard'} · {isOnline ? 'Online' : 'Offline mode'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-paper text-xs font-bold text-ink active:scale-95 dark:border-zinc-700 dark:bg-obsidian-elev dark:text-zinc-100"
          >
            <Download className="h-4 w-4" />
            Export Backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-paper text-xs font-bold text-ink active:scale-95 dark:border-zinc-700 dark:bg-obsidian-elev dark:text-zinc-100"
          >
            <Upload className="h-4 w-4" />
            Import Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-lacquer-600 hover:bg-lacquer-50 dark:text-lacquer-300 dark:hover:bg-lacquer-700/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset All Local Progress
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-lacquer-50 p-2.5 dark:bg-lacquer-700/20">
            <span className="flex-1 text-xs font-bold text-lacquer-700 dark:text-lacquer-200">
              Clear all progress?
            </span>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResetProgress();
                setConfirmReset(false);
                showNotice('All local progress cleared.');
              }}
              className="rounded-lg bg-lacquer-600 px-2.5 py-1 text-xs font-bold text-white"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Attribution */}
      <div className="rounded-2xl bg-zinc-100/80 p-4 text-[11px] leading-relaxed text-muted dark:bg-obsidian-card dark:text-zinc-400">
        <div className="font-bold text-ink dark:text-zinc-200">Open Data Attribution</div>
        <p className="mt-1">
          Word frequencies & compound segmentation from{' '}
          <span className="font-semibold">tabidots/vn-freqs</span> (Leipzig Corpora & OpenSubtitles).
          Definitions, IPA & examples from <span className="font-semibold">Wiktionary / Kaikki.org</span>{' '}
          (CC BY-SA 4.0). Additional example sentences from{' '}
          <span className="font-semibold">Tatoeba / ManyThings.org</span> (CC BY 2.0 FR).
        </p>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-4">
      <div>
        <div className="text-sm font-bold text-ink dark:text-white">{label}</div>
        <div className="text-xs text-muted dark:text-zinc-400">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked ? 'bg-lacquer-600' : 'bg-zinc-300 dark:bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}
