import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiService, normalizeAppData } from '../services/apiService';
import { syncAppBranding } from '../services/faviconService';
import { getBackendMode, getGasUrl, setGasUrl } from '../services/gasClient';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const { session, clearSession } = useAuth();
  const { toast } = useToast();

  const [publicData, setPublicData] = useState(() => normalizeAppData({}));
  const [adminData, setAdminData] = useState(null);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [backendMode, setBackendMode] = useState(() => getBackendMode());
  const [gasUrlState, setGasUrlState] = useState(() => getGasUrl());

  const reloadPublic = useCallback(async () => {
    const mode = getBackendMode();
    setBackendMode(mode);
    setGasUrlState(getGasUrl());
    if (mode === 'unconfigured') {
      setPublicData(normalizeAppData({}));
      setLoadingPublic(false);
      return;
    }
    setLoadingPublic(true);
    try {
      const res = await apiService.getPublicData();
      setPublicData(normalizeAppData(res));
    } catch (err) {
      toast(err.message || 'Gagal memuat data portal publik.', 'danger');
    } finally {
      setLoadingPublic(false);
    }
  }, [toast]);

  const reloadAdmin = useCallback(async () => {
    if (!session?.token) {
      setAdminData(null);
      return null;
    }
    setLoadingAdmin(true);
    try {
      const res = await apiService.getAdminData(session.token);
      const normalized = normalizeAppData(res.data || {});
      setAdminData(normalized);
      return normalized;
    } catch (err) {
      if (/sesi|login|aktif/i.test(err.message || '')) {
        clearSession();
        setAdminData(null);
        toast('Sesi berakhir. Silakan login kembali.', 'warning');
      } else {
        toast(err.message || 'Gagal memuat data dashboard.', 'danger');
      }
      return null;
    } finally {
      setLoadingAdmin(false);
    }
  }, [session, clearSession, toast]);

  const saveAdminData = useCallback(
    async (nextData, successMessage) => {
      if (!session?.token) throw new Error('Sesi login tidak ditemukan.');
      setSaving(true);
      try {
        const res = await apiService.saveData(session.token, nextData);
        const normalized = normalizeAppData(res.data || nextData);
        setAdminData(normalized);
        await reloadPublic();
        if (successMessage) toast(successMessage, 'success');
        return normalized;
      } catch (err) {
        if (/sesi|login|aktif/i.test(err.message || '')) {
          clearSession();
          setAdminData(null);
        }
        toast(err.message || 'Perubahan gagal disimpan.', 'danger');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [session, clearSession, reloadPublic, toast]
  );

  const updateGasConnection = useCallback(
    async (newUrl) => {
      setGasUrl(newUrl);
      setGasUrlState(getGasUrl());
      setBackendMode(getBackendMode());
      clearSession();
      setAdminData(null);
      await reloadPublic();
    },
    [clearSession, reloadPublic]
  );

  useEffect(() => {
    reloadPublic();
  }, [reloadPublic]);

  useEffect(() => {
    if (session?.token) {
      reloadAdmin();
    } else {
      setAdminData(null);
    }
  }, [session?.token, reloadAdmin]);

  useEffect(() => {
    const activeApp = adminData?.app || publicData?.app;
    if (activeApp) {
      syncAppBranding(activeApp);
    }
  }, [adminData?.app, publicData?.app]);

  return (
    <AppDataContext.Provider
      value={{
        publicData,
        adminData,
        setAdminData,
        loadingPublic,
        loadingAdmin,
        saving,
        backendMode,
        gasUrl: gasUrlState,
        reloadPublic,
        reloadAdmin,
        saveAdminData,
        updateGasConnection
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
