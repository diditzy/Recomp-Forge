import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Calculator,
  Cloud,
  Database,
  Disc,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trophy,
  Upload,
  UserPlus,
  Vibrate,
  Volume2,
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
  schemaMigrationNeeded?: boolean;
  activeSubTab?: 'account' | 'calculators';
  onChangeSubTab?: (tab: 'account' | 'calculators') => void;
  onSyncNow: () => Promise<void>;
  onSupabaseConfigChanged: () => void;
}

const STANDARD_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

function translateSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email belum terdaftar atau password salah. Jika baru pertama kali memakai aplikasi ini, pilih tab "Daftar Baru" dulu.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Buka link verifikasi di inbox email kamu (atau matikan Confirm Email di Supabase Dashboard).';
  }
  if (lower.includes('user already registered')) {
    return 'Email ini sudah terdaftar. Silakan pindah ke tab "Masuk".';
  }
  if (lower.includes('password should be at least')) {
    return 'Password minimal 6 karakter.';
  }
  return message;
}

function formatSyncStatusLabel(status: SyncStatusKind): string {
  switch (status) {
    case 'synced':
      return 'Tersinkron';
    case 'syncing':
      return 'Menyinkronkan...';
    case 'offline':
      return 'Offline';
    case 'error':
      return 'Gagal Sync';
    default:
      return 'Lokal Saja';
  }
}

export function ToolsPage({
  profile,
  theme,
  onToggleTheme,
  syncStatus,
  pendingCount,
  user,
  lastError,
  schemaMigrationNeeded = false,
  activeSubTab,
  onChangeSubTab,
  onSyncNow,
  onSupabaseConfigChanged,
}: ToolsPageProps) {
  const [localSubTab, setLocalSubTab] = useState<'account' | 'calculators'>('account');
  const subTab = activeSubTab ?? localSubTab;
  const setSubTab = (tab: 'account' | 'calculators') => {
    setLocalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [authTone, setAuthTone] = useState<'success' | 'error' | 'info'>('info');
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
      setAuthTone('error');
      setAuthMsg(res.error ?? 'Konfigurasi Supabase tidak valid.');
      return;
    }
    if (res.normalizedUrl && res.normalizedUrl !== sbUrl) {
      setSbUrl(res.normalizedUrl);
    }
    onSupabaseConfigChanged();
    setAuthTone('success');
    setAuthMsg('Proyek Supabase tersambung! Lanjut ke Langkah 2 untuk Daftar Baru atau Masuk.');
  };

  const handleAuthSubmit = async (mode: 'signin' | 'signup') => {
    // Auto-simpan kredensial bila user mengisi URL & Key valid tapi lupa menekan tombol simpan
    let client = getSupabaseClient();
    if (!client && sbUrl.trim() && sbKey.trim()) {
      const saveRes = saveSupabaseConfig(sbUrl, sbKey);
      if (!saveRes.ok) {
        setAuthTone('error');
        setAuthMsg(saveRes.error ?? 'Periksa kembali URL & Anon Key Supabase.');
        return;
      }
      if (saveRes.normalizedUrl && saveRes.normalizedUrl !== sbUrl) {
        setSbUrl(saveRes.normalizedUrl);
      }
      onSupabaseConfigChanged();
      client = getSupabaseClient();
    }
    if (!client) {
      setAuthTone('error');
      setAuthMsg('Selesaikan Langkah 1 dulu: isi Project URL & Anon Key Supabase yang valid.');
      return;
    }
    if (!authEmail.trim() || !authPassword) {
      setAuthTone('error');
      setAuthMsg('Isi email dan password terlebih dahulu.');
      return;
    }
    setAuthMsg(null);
    const fn =
      mode === 'signin'
        ? client.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        : client.auth.signUp({ email: authEmail.trim(), password: authPassword });
    const { error } = await fn;
    if (error) {
      setAuthTone('error');
      setAuthMsg(translateSupabaseAuthError(error.message));
    } else {
      setAuthPassword('');
      setAuthTone('success');
      setAuthMsg(
        mode === 'signup'
          ? 'Pendaftaran berhasil! Cek email verifikasi bila Confirm Email aktif di Supabase.'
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
    setAuthTone('info');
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
        throw new Error('Ukuran file backup melebihi batas 25 MB.');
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/35 flex items-center justify-center text-[var(--ink-blue)] shrink-0 mt-0.5">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Setelan, Akun &amp; Alat</h1>
            <p className="text-sm text-secondary mt-0.5">
              Tema, timer, sinkronisasi Supabase, backup offline, dan kalkulator latihan.
            </p>
          </div>
        </div>

        <div className="elevated-card p-1 rounded-xl flex items-center gap-1">
          <button
            type="button"
            aria-pressed={subTab === 'account'}
            onClick={() => setSubTab('account')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              subTab === 'account' ? 'bg-[var(--btn-primary-bg)] text-white' : 'text-secondary'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Setelan &amp; Akun</span>
          </button>
          <button
            type="button"
            aria-pressed={subTab === 'calculators'}
            onClick={() => setSubTab('calculators')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              subTab === 'calculators' ? 'bg-[var(--btn-primary-bg)] text-white' : 'text-secondary'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Kalkulator</span>
          </button>
        </div>
      </div>

      {/* Grid Kalkulator */}
      <div className={subTab === 'calculators' ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : 'hidden'}>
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
            <h2 className="text-base font-bold flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--ink-amber)]" />
              <span>Kalkulator Estimator 1RM (Rumus Epley)</span>
            </h2>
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

      {/* Pengaturan Gym & Tema (langsung tampil di Setelan & Akun) */}
      <section className={subTab === 'account' ? 'surface-card rounded-2xl p-5 space-y-4' : 'hidden'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[var(--ink-blue)]" />
            <span>Preferensi Timer &amp; Tampilan</span>
          </h2>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] px-3.5 rounded-xl elevated-card text-xs font-bold inline-flex items-center gap-2 hover:border-[#3B82F6]/60"
          >
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[var(--ink-blue)]" />
            ) : (
              <Sun className="w-4 h-4 text-[var(--ink-amber)]" />
            )}
            <span>Tema: {theme === 'dark' ? 'Gelap (Slate Cerah)' : 'Terang'}</span>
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
              <Volume2 className="w-4 h-4 text-[var(--ink-blue)] shrink-0" />
              <span>Bunyi Timer</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={profile.vibrationEnabled}
                onChange={(e) => saveProfile({ vibrationEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <Vibrate className="w-4 h-4 text-[var(--ink-emerald)] shrink-0" />
              <span>Getar HP</span>
            </label>
          </div>
        </div>
      </section>

      {/* Cloud Sync (Supabase) & Backup Lokal */}
      <div className={subTab === 'account' ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : 'hidden'}>
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--ink-blue)]" />
              <span>Sinkronisasi Cloud (Supabase)</span>
            </h2>
            <span className="text-xs font-semibold text-secondary">
              {formatSyncStatusLabel(syncStatus)}
              {pendingCount > 0 ? ` · ${pendingCount} antrean` : ''}
            </span>
          </div>

          {schemaMigrationNeeded && (
            <div className="rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-3 py-2.5 text-xs text-[var(--ink-amber)] leading-relaxed">
              Data latihan utama tetap tersinkron aman. Untuk ikut menyinkronkan <strong>Kalender &amp; Foto Bukti</strong> ke cloud, jalankan file <code className="font-mono-num">supabase/migration_v2_calendar_photos.sql</code> di SQL Editor Supabase.
            </div>
          )}

          {!envLocked && (
            <div className="elevated-card rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold">Langkah 1 — Hubungkan Proyek Supabase</div>
                {Boolean(getSupabaseClient()) && (
                  <span className="text-[11px] font-bold text-[var(--ink-emerald)]">Tersambung ✓</span>
                )}
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Ambil dari <strong>Supabase Dashboard → Project Settings → API Keys / Data API</strong> (gunakan <em>anon public</em> atau <em>Publishable key</em>, bukan <em>secret</em>).
              </p>
              <div className="space-y-1">
                <label htmlFor="sb-project-url" className="block text-[11px] text-secondary font-semibold">
                  Project URL
                </label>
                <input
                  id="sb-project-url"
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://abcd1234.supabase.co"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono-num"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sb-anon-key" className="block text-[11px] text-secondary font-semibold">
                  Anon Public / Publishable Key
                </label>
                <input
                  id="sb-anon-key"
                  type="password"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="Tempel anon public key di sini"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono-num"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveSupabaseConfig}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold hover:border-[#3B82F6]/60"
              >
                Simpan Koneksi Proyek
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
                  className="min-h-[44px] px-4 rounded-xl surface-card text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAuthSubmit(authMode);
              }}
              className="elevated-card rounded-xl p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold">
                  {envLocked ? 'Akun Pribadi (Cloud Sync)' : 'Langkah 2 — Akun Pribadi'}
                </div>
                <div className="flex items-center gap-1 bg-[var(--bg-surface)] p-0.5 rounded-lg border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    aria-pressed={authMode === 'signup'}
                    onClick={() => setAuthMode('signup')}
                    className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-bold ${
                      authMode === 'signup' ? 'bg-[var(--btn-primary-bg)] text-white' : 'text-secondary'
                    }`}
                  >
                    Daftar Baru
                  </button>
                  <button
                    type="button"
                    aria-pressed={authMode === 'signin'}
                    onClick={() => setAuthMode('signin')}
                    className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-bold ${
                      authMode === 'signin' ? 'bg-[var(--btn-primary-bg)] text-white' : 'text-secondary'
                    }`}
                  >
                    Masuk
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-secondary leading-relaxed">
                {authMode === 'signup'
                  ? 'Baru pertama kali di proyek ini? Buat akun pribadi dengan email & password (minimal 6 karakter). Ini terpisah dari akun login dashboard Supabase.'
                  : 'Sudah pernah mendaftar? Masukkan email & password akun sinkronisasi kamu.'}
              </p>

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
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  aria-label="Password akun Supabase"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password (min. 6 karakter)"
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {authMode === 'signup' ? (
                  <UserPlus className="w-4 h-4" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{authMode === 'signup' ? 'Daftar Akun Baru' : 'Masuk ke Akun'}</span>
              </button>
            </form>
          )}

          {(authMsg || lastError) && (
            <p
              role="status"
              className={`text-xs font-medium ${
                authMsg
                  ? authTone === 'success'
                    ? 'text-[var(--ink-emerald)]'
                    : authTone === 'error'
                      ? 'text-[var(--ink-rose)]'
                      : 'text-[var(--ink-blue)]'
                  : 'text-[var(--ink-rose)]'
              }`}
            >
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
              className="min-h-[44px] px-3 rounded-xl elevated-card text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--ink-emerald)]" />
              <span>Export Log Latihan (CSV)</span>
            </button>
            <button
              type="button"
              onClick={handleExportMetricsCsv}
              className="min-h-[44px] px-3 rounded-xl elevated-card text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--ink-blue)]" />
              <span>Export Metrik Tubuh (CSV)</span>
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
              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
                confirmReset
                  ? 'bg-[#F43F5E]/15 border-[#F43F5E]/50 text-[var(--ink-rose)]'
                  : 'elevated-card text-[var(--ink-rose)]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{confirmReset ? 'Ketuk lagi: Konfirmasi Reset Semua!' : 'Reset ke Jadwal Kosong'}</span>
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
