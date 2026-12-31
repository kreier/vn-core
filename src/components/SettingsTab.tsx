import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Monitor,
  Moon,
  Share2,
  Sun,
  Trash2,
  Upload,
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
  const backupCacheRef = useRef<{ json: string; dateStamp: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3600);
  };

  // Pre-build backup JSON in the background so Share runs synchronously
  // inside the tap gesture (preserving transient user activation on Android Chrome).
  useEffect(() => {
    let active = true;
    exportProgressBackup()
      .then((data) => {
        if (!active) return;
        backupCacheRef.current = {
          json: JSON.stringify(data, null, 2),
          dateStamp: new Date().toISOString().slice(0, 10),
        };
      })
      .catch(() => {
        // Fallback will fetch on demand if needed
      });
    return () => {
      active = false;
    };
  }, [meta, trackedCount]);

  const buildBackupFile = async () => {
    const data = await exportProgressBackup();
    const json = JSON.stringify(data, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    backupCacheRef.current = { json, dateStamp };
    return { json, dateStamp };
  };

  const triggerDownload = (json: string, filename: string) => {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = async () => {
    const { json, dateStamp } = await buildBackupFile();
    triggerDownload(json, `vn-core-backup-${dateStamp}.json`);
    showNotice('Backup saved as .json file.');
  };

  const handleShareBackup = () => {
    const cached = backupCacheRef.current;
    if (!cached) {
      // Cache still loading (rare); build and download once ready
      buildBackupFile()
        .then(({ json, dateStamp }) => {
          triggerDownload(json, `vn-core-backup-${dateStamp}.json`);
          showNotice('Backup prepared & saved — tap Share again anytime.');
        })
        .catch(() => showNotice('Could not export backup.'));
      return;
    }

    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    // Chrome on Android blocks application/json (.json) in Web Share API file sharing.
    // Sharing as text/plain (.txt) opens the native Android/One UI Share Sheet
    // (Quick Share, Zalo, Viber, WhatsApp, Gmail, Telegram, Drive, etc.).
    const shareFilename = `vn-core-backup-${cached.dateStamp}.txt`;
    const shareFile = new File([cached.json], shareFilename, { type: 'text/plain' });

    if (typeof nav.share !== 'function') {
      triggerDownload(cached.json, `vn-core-backup-${cached.dateStamp}.json`);
      showNotice('Web Share unavailable in this browser — saved .json instead.');
      return;
    }

    const canShareFile = typeof nav.canShare === 'function' ? nav.canShare({ files: [shareFile] }) : false;

    const sharePromise = canShareFile
      ? nav.share({
          title: 'vn-core backup',
          files: [shareFile],
        })
      : nav.share({
          title: 'vn-core backup',
          text: cached.json,
        });

    sharePromise
      .then(() => showNotice('Backup shared.'))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return; // User dismissed the share sheet
        }
        triggerDownload(cached.json, `vn-core-backup-${cached.dateStamp}.json`);
        showNotice('Share sheet unavailable — saved .json instead.');
      });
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
    <div className="space-y-2.5 pb-nav">
      <div>
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-ink dark:text-white">
          Settings
        </h1>
        <p className="text-[11px] font-medium text-muted dark:text-zinc-400">
          Customize your training & offline storage
        </p>
      </div>

      {notice && (
        <div className="animate-pop-in flex items-center gap-2 rounded-2xl border border-jade-200 bg-jade-50 px-3.5 py-2.5 text-xs font-bold text-jade-800 dark:border-jade-700/40 dark:bg-jade-900/30 dark:text-jade-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Goals & Session */}
      <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink dark:text-white">
            <span>Daily Goal</span>
            <span className="text-lacquer-600 dark:text-lacquer-200">{meta.dailyGoal} words</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 20, 30, 50].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onUpdateMeta({ dailyGoal: g })}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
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
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink dark:text-white">
            <span>Session Length</span>
            <span className="text-lacquer-600 dark:text-lacquer-200">
              {meta.sessionLength} questions
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[5, 10, 15, 20].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdateMeta({ sessionLength: n })}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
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
      <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white px-3.5 shadow-xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-obsidian-card">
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
        <div className="py-2.5">
          <div className="mb-1.5 text-xs font-bold text-ink dark:text-white">Appearance</div>
          <div className="grid grid-cols-3 gap-1.5">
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
                className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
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
      <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div className="flex items-center gap-2">
          <Database className="h-4.5 w-4.5 shrink-0 text-jade-600 dark:text-jade-400" />
          <div>
            <div className="text-xs font-bold text-ink dark:text-white">Offline Database</div>
            <div className="text-[11px] text-muted dark:text-zinc-400">
              {wordsCount.toLocaleString()} words cached · {trackedCount} tracked ·{' '}
              {storagePersisted ? 'Persistent' : 'Standard'} · {isOnline ? 'Online' : 'Offline'}
            </div>
          </div>
        </div>

        {/* Share Backup (primary on mobile: Viber, WhatsApp, Files, etc.) */}
        <button
          type="button"
          onClick={handleShareBackup}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-lacquer-600 text-xs font-extrabold text-white shadow-sm shadow-lacquer-600/20 active:scale-[0.98]"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share Backup (WhatsApp, Viber, Files…)
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex h-9.5 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-paper text-xs font-bold text-ink active:scale-95 dark:border-zinc-700 dark:bg-obsidian-elev dark:text-zinc-100"
          >
            <Download className="h-3.5 w-3.5" />
            Save File
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-9.5 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-paper text-xs font-bold text-ink active:scale-95 dark:border-zinc-700 dark:bg-obsidian-elev dark:text-zinc-100"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            onChange={handleImport}
            className="hidden"
          />
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-bold text-lacquer-600 hover:bg-lacquer-50 dark:text-lacquer-300 dark:hover:bg-lacquer-700/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset All Local Progress
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-lacquer-50 p-2 dark:bg-lacquer-700/20">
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
      <div className="rounded-2xl bg-zinc-100/80 p-3 text-[10px] leading-snug text-muted dark:bg-obsidian-card dark:text-zinc-400">
        <div className="font-bold text-ink dark:text-zinc-200">
          vn-core v1.0.0 · Open Data Attribution
        </div>
        <p className="mt-0.5">
          Frequencies from <span className="font-semibold">tabidots/vn-freqs</span> (Leipzig &
          OpenSubtitles). Definitions & IPA from{' '}
          <span className="font-semibold">Wiktionary / Kaikki.org</span> (CC BY-SA 4.0). Additional
          sentences from <span className="font-semibold">Tatoeba / ManyThings.org</span> (CC BY 2.0
          FR).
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
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div>
        <div className="text-xs font-bold text-ink dark:text-white">{label}</div>
        <div className="text-[11px] leading-tight text-muted dark:text-zinc-400">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? 'bg-lacquer-600' : 'bg-zinc-300 dark:bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}
