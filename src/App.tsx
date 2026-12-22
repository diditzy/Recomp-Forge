import { useState } from 'react';
import { RestTimerBar } from './components/gym/RestTimerBar';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { ExerciseDetailDrawer } from './components/program/ExerciseDetailDrawer';
import { ProgramPage } from './components/program/ProgramPage';
import { ProgressPage } from './components/progress/ProgressPage';
import { TodayPage } from './components/today/TodayPage';
import { ToolsPage } from './components/tools/ToolsPage';
import { useAppData } from './hooks/useAppData';
import { useRestTimer } from './hooks/useRestTimer';
import { useSync } from './hooks/useSync';
import { useTheme } from './hooks/useTheme';
import type { Exercise } from './types/domain';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [programSubTab, setProgramSubTab] = useState<'calendar' | 'schedule' | 'catalog'>('calendar');
  const [toolsSubTab, setToolsSubTab] = useState<'account' | 'calculators'>('account');
  const [viewingActiveSession, setViewingActiveSession] = useState(false);
  const [detailExercise, setDetailExercise] = useState<Exercise | null>(null);

  const { theme, toggleTheme } = useTheme();
  const {
    ready,
    profile,
    exercises,
    templates,
    templateExercises,
    sessions,
    sets,
    bodyMetrics,
    sessionPhotos,
    pendingSyncCount,
    lastSyncedAt,
  } = useAppData();

  const sync = useSync(pendingSyncCount, lastSyncedAt);
  const { timer, startTimer, adjustTimer, resetTimer, stopTimer, dismissNotice } = useRestTimer(
    profile.soundEnabled,
    profile.vibrationEnabled,
  );

  const hasActiveSession = sessions.some((s) => s.status === 'in_progress');
  const isFullscreenGymView = activeTab === 'today' && hasActiveSession && viewingActiveSession;

  const handleOpenAccountSync = () => {
    setToolsSubTab('account');
    setActiveTab('tools');
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={toggleTheme}
        syncStatus={sync.status}
        pendingCount={sync.pendingCount}
        lastSyncedAt={sync.lastSyncedAt}
        onSyncClick={sync.syncNow}
        onOpenAccountSync={handleOpenAccountSync}
        isDeloadActive={profile.isDeloadActive}
        hideMobileBottomNav={isFullscreenGymView}
      >
      {!ready ? (
        <div className="surface-card rounded-2xl p-8 text-center text-sm text-secondary">
          Menyiapkan penyimpanan lokal &amp; jadwal ULPPL...
        </div>
      ) : (
        <>
          {activeTab === 'today' && (
            <TodayPage
              profile={profile}
              exercises={exercises}
              templates={templates}
              templateExercises={templateExercises}
              sessions={sessions}
              sets={sets}
              bodyMetrics={bodyMetrics}
              sessionPhotos={sessionPhotos}
              viewingActiveSession={viewingActiveSession}
              onSetViewingActiveSession={setViewingActiveSession}
              onStartRestTimer={startTimer}
              onStopRestTimer={stopTimer}
              onOpenExerciseDetail={setDetailExercise}
              onOpenProgramTab={() => {
                setProgramSubTab('schedule');
                setActiveTab('program');
              }}
              onOpenCalendarTab={() => {
                setProgramSubTab('calendar');
                setActiveTab('program');
              }}
            />
          )}

          {activeTab === 'program' && (
            <ProgramPage
              profile={profile}
              exercises={exercises}
              templates={templates}
              templateExercises={templateExercises}
              sessions={sessions}
              sets={sets}
              sessionPhotos={sessionPhotos}
              activeSubTab={programSubTab}
              onChangeSubTab={setProgramSubTab}
              hasActiveSession={hasActiveSession}
              onStartSessionFromTemplate={() => {
                setViewingActiveSession(true);
                setActiveTab('today');
              }}
              onOpenExerciseDetail={setDetailExercise}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressPage
              profile={profile}
              exercises={exercises}
              sessions={sessions}
              sets={sets}
              bodyMetrics={bodyMetrics}
              sessionPhotos={sessionPhotos}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsPage
              profile={profile}
              theme={theme}
              onToggleTheme={toggleTheme}
              syncStatus={sync.status}
              pendingCount={sync.pendingCount}
              user={sync.user}
              lastError={sync.lastError}
              schemaMigrationNeeded={sync.schemaMigrationNeeded}
              activeSubTab={toolsSubTab}
              onChangeSubTab={setToolsSubTab}
              onSyncNow={sync.syncNow}
              onSupabaseConfigChanged={sync.bumpConfigVersion}
            />
          )}
        </>
      )}
      </AppShell>

      <RestTimerBar
        timer={timer}
        bottomNavVisible={!isFullscreenGymView}
        onAdjust={adjustTimer}
        onReset={resetTimer}
        onSkip={stopTimer}
        onDismissNotice={dismissNotice}
      />

      {detailExercise && (
        <ExerciseDetailDrawer
          exercise={detailExercise}
          allExercises={exercises}
          sessions={sessions}
          sets={sets}
          onClose={() => setDetailExercise(null)}
          onSelectExercise={setDetailExercise}
        />
      )}
    </>
  );
}

export default App;
