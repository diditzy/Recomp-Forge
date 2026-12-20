import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Calculator,
  Cloud,
  Database,
  Disc,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  clearUserOwnedDataOnSignOut,
  loadDemoData3Weeks,
  resetAllData,
  saveProfile,
} from '../../db/repository';
import type { ThemeMode } from '../../hooks/useTheme';
import {
  exportBodyMetricsCsv,
  exportFullBackupJson,
  exportWorkoutLogsCsv,
  importBackupJson,
  MAX_BACKUP_BYTES,
  parseAndValidateBackupJson,
  triggerFileDownload,
  type RecompForgeBackupV1,
} from '../../lib/backup';
import {
  calculatePlatesPerSide,
  calculateRecompNutrition,
} from '../../lib/calculators';
import { getLocalDateString } from '../../lib/date';
import { buildRepZoneTable, calculateEpley1RM } from '../../lib/progression';
import {
  getSavedSupabaseConfig,
  getSupabaseClient,
  hasEnvSupabaseConfig,
  saveSupabaseConfig,
} from '../../lib/supabase';
import type { GoalType, SexType, SyncStatusKind, UserProfile } from '../../types/domain';

interface ToolsPageProps {
  profile: UserProfile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  syncStatus: SyncStatusKind;
  pendingCount: number;
  user: User | null;
  lastError: string | null;
  onSyncNow: () => Promise<void>;
  onSupabaseConfigChanged: () => void;
}

const STANDARD_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function ToolsPage({
  profile,
  theme,
  onToggleTheme,
  syncStatus,
  pendingCount,
  user,
  lastError,
  onSyncNow,
  onSupabaseConfigChanged,
}: ToolsPageProps) {
  // Kalkulator Recomp
  const [calcWeight, setCalcWeight] = useState(profile.weightKg);
  const [calcHeight, setCalcHeight] = useState(profile.heightCm);
  const [calcAge, setCalcAge] = useState(profile.age);
  const [calcSex, setCalcSex] = useState<SexType>(profile.sex);
  const [calcActivity, setCalcActivity] = useState(profile.activityMultiplier);
  const [calcBf, setCalcBf] = useState<string>(profile.bodyFatPct ? String(profile.bodyFatPct) : '');
  const [calcGoal, setCalcGoal] = useState<GoalType>(profile.goal);
  const [appliedBanner, setAppliedBanner] = useState(false);

  useEffect(() => {
    setCalcWeight(profile.weightKg);
    setCalcHeight(profile.heightCm);
    setCalcAge(profile.age);
    setCalcSex(profile.sex);
    setCalcActivity(profile.activityMultiplier);
    setCalcBf(profile.bodyFatPct ? String(profile.bodyFatPct) : '');
    setCalcGoal(profile.goal);
  }, [
    profile.weightKg,
    profile.heightCm,
    profile.age,
    profile.sex,
    profile.activityMultiplier,
    profile.bodyFatPct,
    profile.goal,
  ]);

  const nutrition = useMemo(
    () =>
      calculateRecompNutrition({
        weightKg: calcWeight,
        heightCm: calcHeight,
        age: calcAge,
        sex: calcSex,
        activityMultiplier: calcActivity,
        bodyFatPct: calcBf ? Number(calcBf) : null,
        goal: calcGoal,
      }),
    [calcWeight, calcHeight, calcAge, calcSex, calcActivity, calcBf, calcGoal],
  );

  // Kalkulator 1RM
  const [rmWeight, setRmWeight] = useState('80');
  const [rmReps, setRmReps] = useState('8');
  const est1RM = useMemo(
    () => calculateEpley1RM(Math.max(0, Number(rmWeight) || 0), Math.max(0, Number(rmReps) || 0)),
    [rmWeight, rmReps],
  );
  const repZones = useMemo(() => buildRepZoneTable(est1RM), [est1RM]);

  // Plate Calculator Standalone
  const [plateTargetDraft, setPlateTargetDraft] = useState('80');
  const plateResult = useMemo(
    () =>
      calculatePlatesPerSide(
        Math.max(0, Number(plateTargetDraft) || 0),
        profile.barbellWeightKg,
        profile.availablePlates,
      ),
    [plateTargetDraft, profile.barbellWeightKg, profile.availablePlates],
  );

  // Supabase Auth & Config
  const envLocked = hasEnvSupabaseConfig();
  const savedCfg = getSavedSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(savedCfg.url);
  const [sbKey, setSbKey] = useState(savedCfg.anonKey);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  // Backup & Destructive Confirmations
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<RecompForgeBackupV1 | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleApplyNutritionToProfile = async () => {
    await saveProfile({
      weightKg: calcWeight,
      heightCm: calcHeight,
      age: calcAge,
      sex: calcSex,
      activityMultiplier: calcActivity,
      bodyFatPct: calcBf ? Number(calcBf) : null,
      goal: calcGoal,
      calorieTarget: nutrition.targetCalories,
      proteinTargetG: nutrition.proteinTargetG,
    });
    setAppliedBanner(true);
    setTimeout(() => setAppliedBanner(false), 2500);
  };

  const handleSaveSupabaseConfig = () => {
    const res = saveSupabaseConfig(sbUrl, sbKey);
    if (!res.ok) {
      setAuthMsg(res.error ?? 'Konfigurasi Supabase tidak valid.');
      return;
    }
    onSupabaseConfigChanged();
    setAuthMsg('Konfigurasi Supabase tervalidasi dan disimpan di browser ini.');
  };

  const handleAuthSubmit = async (mode: 'signin' | 'signup') => {
    const client = getSupabaseClient();
    if (!client) {
      setAuthMsg('Isi URL & Anon Key Supabase yang valid terlebih dahulu.');
      return;
    }
    setAuthMsg(null);
    const fn =
      mode === 'signin'
        ? client.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        : client.auth.signUp({ email: authEmail.trim(), password: authPassword });
    const { error } = await fn;
    setAuthPassword('');
    if (error) {
      setAuthMsg(error.message);
    } else {
      setAuthMsg(
        mode === 'signup'
          ? 'Pendaftaran berhasil! Cek email verifikasi bila diaktifkan di Supabase.'
          : 'Berhasil masuk. Sinkronisasi berjalan otomatis.',
      );
    }
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    await clearUserOwnedDataOnSignOut();
    setAuthPassword('');
    setAuthMsg('Keluar dari akun cloud. Data lokal akun dibersihkan untuk keamanan.');
  };

  const handleExportJson = async () => {
    const data = await exportFullBackupJson();
    const dateTag = getLocalDateString();
    triggerFileDownload(
      `recompforge-backup-${dateTag}.json`,
      JSON.stringify(data, null, 2),
      'application/json',
    );
    setBackupFeedback('Backup JSON berhasil diunduh.');
  };

  const handleExportWorkoutsCsv = async () => {
    const csv = await exportWorkoutLogsCsv();
    triggerFileDownload(
      `recompforge-workouts-${getLocalDateString()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  };

  const handleExportMetricsCsv = async () => {
    const csv = await exportBodyMetricsCsv();
    triggerFileDownload(
      `recompforge-metrics-${getLocalDateString()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupFeedback(null);
    try {
      if (file.size > MAX_BACKUP_BYTES) {
        throw new Error('Ukuran file backup melebihi batas 10 MB.');
      }
      const text = await file.text();
      const validated = parseAndValidateBackupJson(text);
      setPendingBackup(validated);
    } catch (err) {
      setBackupFeedback(err instanceof Error ? err.message : 'Gagal membaca file backup.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async (mode: 'merge' | 'replace') => {
    if (!pendingBackup) return;
    await importBackupJson(pendingBackup, mode);
    setPendingBackup(null);
    setBackupFeedback(`Restore backup (${mode}) berhasil diterapkan.`);
  };

  const togglePlate = async (plate: number) => {
    const exists = profile.availablePlates.includes(plate);
    const next = exists
      ? profile.availablePlates.filter((p) => p !== plate)
      : [...profile.availablePlates, plate].sort((a, b) => b - a);
    if (next.length === 0) return;
    await saveProfile({ availablePlates: next });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Alat, Profil &amp; Backup</h1>
        <p className="text-sm text-secondary mt-0.5">
          Kalkulator nutrisi recomp, estimator 1RM, pengaturan barbel, sinkronisasi Supabase, dan backup lokal.
        </p>
      </div>

      {/* Grid Kalkulator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Kalkulator TDEE & Makro Recomp */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Kalkulator TDEE &amp; Makro Recomp</span>
            </h2>
            <span className="text-[11px] text-secondary">{nutrition.formulaUsed}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="calc-weight" className="block text-[11px] text-secondary mb-1">
                BB (kg)
              </label>
              <input
                id="calc-weight"
                type="number"
                step="0.5"
                value={calcWeight}
                onChange={(e) => setCalcWeight(Number(e.target.value) || 0)}
                className="w-full min-h-[42px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="calc-height" className="block text-[11px] text-secondary mb-1">
                Tinggi (cm)
              </label>
              <input
                id="calc-height"
                type="number"
                value={calcHeight}
                onChange={(e) => setCalcHeight(Number(e.target.value) || 0)}
                className="w-full min-h-[42px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="calc-age" className="block text-[11px] text-secondary mb-1">
                Usia
              </label>
              <input
                id="calc-age"
                type="number"
                value={calcAge}
                onChange={(e) => setCalcAge(Number(e.target.value) || 20)}
                className="w-full min-h-[42px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="calc-sex" className="block text-[11px] text-secondary mb-1">
                Jenis Kelamin
              </label>
              <select
                id="calc-sex"
                value={calcSex}
                onChange={(e) => setCalcSex(e.target.value as SexType)}
                className="w-full min-h-[42px] px-2 rounded-xl elevated-card text-xs font-semibold"
              >
                <option value="male">Laki-laki</option>
                <option value="female">Perempuan</option>
              </select>
            </div>
            <div>
              <label htmlFor="calc-activity" className="block text-[11px] text-secondary mb-1">
                Aktivitas
              </label>
              <select
                id="calc-activity"
                value={calcActivity}
                onChange={(e) => setCalcActivity(Number(e.target.value))}
                className="w-full min-h-[42px] px-2 rounded-xl elevated-card text-xs font-semibold"
              >
                <option value={1.35}>Ringan (1.35)</option>
                <option value={1.55}>Sedang (1.55)</option>
                <option value={1.72}>Aktif (1.72)</option>
              </select>
            </div>
            <div>
              <label htmlFor="calc-bf" className="block text-[11px] text-secondary mb-1">
                Body Fat % (Opsional)
              </label>
              <input
                id="calc-bf"
                type="number"
                step="0.5"
                value={calcBf}
                onChange={(e) => setCalcBf(e.target.value)}
                placeholder="mis. 18"
                className="w-full min-h-[42px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['recomp', 'Body Recomp'],
                ['cut', 'Cutting'],
                ['lean_bulk', 'Lean Bulk'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={calcGoal === val}
                onClick={() => setCalcGoal(val)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold ${
                  calcGoal === val
                    ? 'bg-[var(--btn-primary-bg)] text-white'
                    : 'elevated-card text-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="elevated-card rounded-xl p-3">
              <div className="text-[11px] text-secondary">TDEE</div>
              <div className="font-mono-num text-sm font-bold mt-0.5">{nutrition.tdee} kkal</div>
            </div>
            <div className="elevated-card rounded-xl p-3">
              <div className="text-[11px] text-secondary">Target Kalori</div>
              <div className="font-mono-num text-sm font-bold text-[var(--ink-blue)] mt-0.5">
                {nutrition.targetCalories} kkal
              </div>
            </div>
            <div className="elevated-card rounded-xl p-3">
              <div className="text-[11px] text-secondary">Protein</div>
              <div className="font-mono-num text-sm font-bold text-[var(--ink-emerald)] mt-0.5">
                {nutrition.proteinTargetG} g
              </div>
              <div className="text-[10px] text-secondary font-mono-num">
                ({nutrition.proteinMinG}–{nutrition.proteinMaxG} g)
              </div>
            </div>
            <div className="elevated-card rounded-xl p-3">
              <div className="text-[11px] text-secondary">Lemak / Karbo</div>
              <div className="font-mono-num text-xs font-bold mt-0.5">
                {nutrition.fatTargetG}g L · {nutrition.carbsTargetG}g K
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-emerald)] font-medium">
              {appliedBanner ? 'Target berhasil diterapkan ke profil!' : ''}
            </span>
            <button
              type="button"
              onClick={handleApplyNutritionToProfile}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold"
            >
              Terapkan ke Target Profil
            </button>
          </div>
        </section>

        {/* Kalkulator 1RM & Plate Calculator */}
        <div className="space-y-5">
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold">Kalkulator Estimator 1RM (Rumus Epley)</h2>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="rm-weight" className="block text-[11px] text-secondary mb-1">
                  Beban (kg)
                </label>
                <input
                  id="rm-weight"
                  type="number"
                  step="2.5"
                  value={rmWeight}
                  onChange={(e) => setRmWeight(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
                />
              </div>
              <div>
                <label htmlFor="rm-reps" className="block text-[11px] text-secondary mb-1">
                  Repetisi
                </label>
                <input
                  id="rm-reps"
                  type="number"
                  min="1"
                  max="15"
                  value={rmReps}
                  onChange={(e) => setRmReps(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl elevated-card font-mono-num text-sm font-bold"
                />
              </div>
              <div className="elevated-card rounded-xl p-2.5 flex flex-col justify-center">
                <span className="text-[11px] text-secondary">Est. 1RM</span>
                <span className="font-mono-num text-base font-extrabold text-[var(--ink-emerald)]">
                  {est1RM} kg
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {repZones.map((row) => (
                <div key={row.reps} className="elevated-card rounded-xl p-2 text-center">
                  <div className="text-[11px] text-secondary">{row.reps} rep</div>
                  <div className="font-mono-num text-xs font-bold mt-0.5">
                    {row.estimatedWeightKg} kg
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Disc className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Kalkulator Piringan Barbel Cepat</span>
            </h2>
            <div className="flex items-center gap-3">
              <input
                type="number"
                step="2.5"
                aria-label="Target beban barbel (kg)"
                value={plateTargetDraft}
                onChange={(e) => setPlateTargetDraft(e.target.value)}
                className="w-28 min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-bold"
              />
              <div className="text-xs text-secondary">
                Bar {profile.barbellWeightKg} kg · Per sisi:{' '}
                <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                  {plateResult.perSide.length > 0
                    ? plateResult.perSide.map((p) => `${p.count}×${p.weight}kg`).join(' + ')
                    : 'Bar kosong'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {STANDARD_PLATES.map((p) => {
                const active = profile.availablePlates.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePlate(p)}
                    className={`min-h-[40px] px-3 rounded-lg font-mono-num text-xs font-semibold border ${
                      active
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[var(--ink-blue)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-secondary'
                    }`}
                  >
                    {p} kg
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Pengaturan Gym & Tema */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">Preferensi Timer &amp; Tampilan</h2>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] px-3.5 rounded-xl elevated-card text-xs font-bold"
          >
            Tema: {theme === 'dark' ? 'Gelap (Default Gym)' : 'Terang'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pref-barbell" className="block text-xs text-secondary mb-1">
              Berat Barbel Standar (kg)
            </label>
            <input
              id="pref-barbell"
              type="number"
              step="2.5"
              value={profile.barbellWeightKg}
              onChange={(e) =>
                saveProfile({ barbellWeightKg: Math.max(0, Math.min(100, Number(e.target.value) || 20)) })
              }
              className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-bold"
            />
          </div>
          <div>
            <label htmlFor="pref-deload-weeks" className="block text-xs text-secondary mb-1">
              Interval Pengingat Deload (minggu)
            </label>
            <input
              id="pref-deload-weeks"
              type="number"
              min="4"
              max="12"
              value={profile.deloadIntervalWeeks}
              onChange={(e) =>
                saveProfile({
                  deloadIntervalWeeks: Math.max(4, Math.min(12, Number(e.target.value) || 6)),
                })
              }
              className="w-full min-h-[44px] px-3 rounded-xl elevated-card font-mono-num text-sm font-bold"
            />
          </div>
          <div className="flex items-end gap-4">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={profile.soundEnabled}
                onChange={(e) => saveProfile({ soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <span>Bunyi Timer</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={profile.vibrationEnabled}
                onChange={(e) => saveProfile({ vibrationEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <span>Getar HP</span>
            </label>
          </div>
        </div>
      </section>

      {/* Cloud Sync (Supabase) & Backup Lokal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Sinkronisasi Cloud (Supabase)</span>
            </h2>
            <span className="text-xs font-mono-num text-secondary">
              {pendingCount} pending · {syncStatus}
            </span>
          </div>

          <p className="text-xs text-secondary leading-relaxed">
            Jalankan file <code className="font-mono-num">supabase/schema.sql</code> di SQL Editor proyek Supabase Anda, lalu masukkan URL &amp; Anon Public Key di bawah (atau lewat <code className="font-mono-num">.env</code>).
          </p>

          {!envLocked && (
            <div className="space-y-2.5">
              <input
                type="url"
                aria-label="Supabase Project URL"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card text-xs font-mono-num"
              />
              <input
                type="password"
                aria-label="Supabase Anon Public Key"
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="Supabase Anon Public Key"
                className="w-full min-h-[44px] px-3 rounded-xl elevated-card text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={handleSaveSupabaseConfig}
                className="min-h-[44px] px-4 rounded-xl elevated-card text-xs font-bold hover:border-[#3B82F6]/60"
              >
                Simpan Kredensial Supabase
              </button>
            </div>
          )}

          {user ? (
            <div className="elevated-card rounded-xl p-3.5 space-y-3">
              <div className="text-xs">
                Masuk sebagai: <span className="font-bold">{user.email}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[44px] px-4 rounded-xl surface-card text-xs font-semibold"
                >
                  Keluar Akun
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAuthSubmit('signin');
              }}
              className="elevated-card rounded-xl p-3.5 space-y-2.5"
            >
              <div className="text-xs font-bold">Masuk / Daftar Akun Pribadi</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="email"
                  autoComplete="email"
                  aria-label="Email akun Supabase"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email pribadi"
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                />
                <input
                  type="password"
                  autoComplete="current-password"
                  aria-label="Password akun Supabase"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold"
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => handleAuthSubmit('signup')}
                  className="min-h-[44px] px-4 rounded-xl surface-card text-xs font-bold"
                >
                  Daftar Baru
                </button>
              </div>
            </form>
          )}

          {(authMsg || lastError) && (
            <p role="status" className="text-xs text-[var(--ink-amber)] font-medium">
              {authMsg ?? lastError}
            </p>
          )}
        </section>

        {/* Backup & Restore Lokal */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--ink-emerald)]" />
            <span>Backup &amp; Restore Lokal di HP</span>
          </h2>
          <p className="text-xs text-secondary leading-relaxed">
            Simpan salinan penuh database lokal Anda dalam format JSON ke memori HP sebagai jaring pengaman offline atau pindah perangkat.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--btn-emerald-bg)] hover:bg-[var(--btn-emerald-hover)] text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Export Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl elevated-card hover:border-[#3B82F6]/60 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Import / Restore JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              aria-label="Pilih file backup JSON"
              onChange={handleSelectBackupFile}
              className="hidden"
            />
          </div>

          {pendingBackup && (
            <div className="elevated-card rounded-xl p-3.5 space-y-2.5 border-[#3B82F6]/50">
              <div className="text-xs font-bold">
                Pratinjau Backup ({pendingBackup.exportedAt.slice(0, 10)})
              </div>
              <div className="text-xs text-secondary font-mono-num">
                {pendingBackup.data.workout_sessions.length} sesi ·{' '}
                {pendingBackup.data.workout_sets.length} set ·{' '}
                {pendingBackup.data.body_metrics.length} log metrik
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmImport('merge')}
                  className="min-h-[40px] px-3 rounded-lg bg-[var(--btn-primary-bg)] text-white text-xs font-bold"
                >
                  Gabungkan (Merge)
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmImport('replace')}
                  className="min-h-[40px] px-3 rounded-lg bg-[#F59E0B] text-slate-950 text-xs font-bold"
                >
                  Timpa Penuh (Replace)
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="min-h-[40px] px-3 rounded-lg surface-card text-xs font-semibold"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleExportWorkoutsCsv}
              className="min-h-[44px] px-3 rounded-xl elevated-card text-xs font-semibold"
            >
              Export Log Latihan (CSV)
            </button>
            <button
              type="button"
              onClick={handleExportMetricsCsv}
              className="min-h-[44px] px-3 rounded-xl elevated-card text-xs font-semibold"
            >
              Export Metrik Tubuh (CSV)
            </button>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                if (!confirmDemo) {
                  setConfirmDemo(true);
                  setConfirmReset(false);
                  return;
                }
                await loadDemoData3Weeks();
                setConfirmDemo(false);
                setBackupFeedback('Data contoh 3 minggu dimuat.');
              }}
              className="min-h-[44px] px-3 rounded-xl elevated-card text-xs font-semibold flex items-center gap-1.5"
            >
              <Database className="w-3.5 h-3.5 text-[var(--ink-blue)]" />
              <span>{confirmDemo ? 'Ketuk lagi: Timpa dgn Demo?' : 'Muat Contoh 3 Minggu'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!confirmReset) {
                  setConfirmReset(true);
                  setConfirmDemo(false);
                  return;
                }
                await resetAllData();
                setConfirmReset(false);
                setBackupFeedback('Seluruh data direset ke jadwal ULPPL awal.');
              }}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border ${
                confirmReset
                  ? 'bg-[#F43F5E]/15 border-[#F43F5E]/50 text-[var(--ink-rose)]'
                  : 'elevated-card text-[var(--ink-rose)]'
              }`}
            >
              {confirmReset ? 'Ketuk lagi: Konfirmasi Reset Semua!' : 'Reset ke Jadwal Kosong'}
            </button>
          </div>

          {backupFeedback && (
            <p role="status" className="text-xs text-[var(--ink-emerald)] font-medium">
              {backupFeedback}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
