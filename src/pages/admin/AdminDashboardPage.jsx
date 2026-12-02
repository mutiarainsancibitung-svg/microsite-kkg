import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService, downloadJson, getAccessibleClasses } from '../../services/apiService';
import { AdminLayout } from '../../layouts/AdminLayout';
import { LoginPage } from './LoginPage';
import { OverviewPage } from './OverviewPage';
import { RegistrationsPage } from './RegistrationsPage';
import { DirectoryPage } from './DirectoryPage';
import { ClassesPage } from './ClassesPage';
import { UsersAccessPage } from './UsersAccessPage';
import { SubjectsPage } from './SubjectsPage';
import { ButtonsPage } from './ButtonsPage';
import { HtmlBuilderPage } from './HtmlBuilderPage';
import { BackupRecoveryPage } from './BackupRecoveryPage';
import { SettingsPage } from './SettingsPage';

export function AdminDashboardPage({ initialAuthMode = 'login' }) {
  const { session, isAuthenticated, isSuperAdmin } = useAuth();
  const { adminData, loadingAdmin } = useAppData();
  const { toast } = useToast();

  const [section, setSection] = useState('overview');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');

  const newClassRef = useRef(null);
  const newSubjectRef = useRef(null);
  const newButtonRef = useRef(null);

  const classes = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);

  useEffect(() => {
    if (!classes.length) {
      setSelectedClassId('');
      setSelectedSubjectId('');
      return;
    }
    const validClass = classes.find((c) => c.id === selectedClassId) || classes[0];
    if (validClass.id !== selectedClassId) setSelectedClassId(validClass.id);
    const subs = validClass.subjects || [];
    const validSub = subs.find((s) => s.id === selectedSubjectId) || subs[0];
    if ((validSub?.id || '') !== selectedSubjectId) setSelectedSubjectId(validSub?.id || '');
  }, [classes, selectedClassId, selectedSubjectId]);

  useEffect(() => {
    if (!isSuperAdmin && ['registrations', 'directory', 'teachers', 'data'].includes(section)) {
      setSection('overview');
    }
  }, [isSuperAdmin, section]);

  if (!isAuthenticated) {
    return <LoginPage initialMode={initialAuthMode} />;
  }

  if (loadingAdmin && !adminData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F5FAF8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#0E8A8D]" />
        <p className="text-sm font-semibold text-slate-600">Memuat Dashboard Pengelola...</p>
      </div>
    );
  }

  const handleQuickAction = async (actionId) => {
    if (actionId === 'add-directory') setSection('directory');
    else if (actionId === 'add-class') {
      setSection('classes');
      setTimeout(() => newClassRef.current?.(), 60);
    } else if (actionId === 'map-access') setSection('teachers');
    else if (actionId === 'add-subject') {
      setSection('subjects');
      setTimeout(() => newSubjectRef.current?.(), 60);
    } else if (actionId === 'add-button') {
      setSection('buttons');
      setTimeout(() => newButtonRef.current?.(), 60);
    } else if (actionId === 'export') {
      try {
        const res = await apiService.exportBackup(session.token, false);
        downloadJson(res.backup || res, `kelaslink-backup-${new Date().toISOString().slice(0, 10)}.json`);
        toast('Backup JSON berhasil diunduh.', 'success');
      } catch (err) {
        toast(err.message || 'Gagal mengunduh backup.', 'danger');
      }
    }
  };

  const quickMeta = (() => {
    if (section === 'classes' && isSuperAdmin) return { label: 'Tambah Kelas', fn: () => newClassRef.current?.() };
    if (section === 'subjects') return { label: 'Tambah Mapel', fn: () => newSubjectRef.current?.(), disabled: !selectedClassId };
    if (section === 'buttons') return { label: 'Tambah Tombol', fn: () => newButtonRef.current?.(), disabled: !selectedSubjectId };
    return { label: '', fn: null };
  })();

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      selectedClassId={selectedClassId}
      quickAddLabel={quickMeta.label}
      quickAddDisabled={quickMeta.disabled}
      onQuickAdd={quickMeta.fn}
    >
      {section === 'overview' && (
        <OverviewPage
          onNavigate={setSection}
          onSelectClass={setSelectedClassId}
          onQuickAction={handleQuickAction}
        />
      )}
      {section === 'registrations' && isSuperAdmin && (
        <RegistrationsPage onNavigate={setSection} />
      )}
      {section === 'directory' && isSuperAdmin && (
        <DirectoryPage onNavigateToUsers={() => setSection('teachers')} />
      )}
      {section === 'classes' && (
        <ClassesPage
          triggerNewClassRef={newClassRef}
          onSelectClassAndGo={(cid, sec) => {
            setSelectedClassId(cid);
            setSection(sec);
          }}
        />
      )}
      {section === 'teachers' && isSuperAdmin && <UsersAccessPage />}
      {section === 'subjects' && (
        <SubjectsPage
          selectedClassId={selectedClassId}
          onSelectClass={setSelectedClassId}
          triggerNewSubjectRef={newSubjectRef}
          onManageButtons={(cid, sid) => {
            setSelectedClassId(cid);
            setSelectedSubjectId(sid);
            setSection('buttons');
          }}
        />
      )}
      {section === 'buttons' && (
        <ButtonsPage
          selectedClassId={selectedClassId}
          selectedSubjectId={selectedSubjectId}
          onSelectClass={setSelectedClassId}
          onSelectSubject={setSelectedSubjectId}
          triggerNewButtonRef={newButtonRef}
        />
      )}
      {section === 'html' && <HtmlBuilderPage />}
      {section === 'data' && isSuperAdmin && <BackupRecoveryPage />}
      {section === 'settings' && <SettingsPage />}
    </AdminLayout>
  );
}
