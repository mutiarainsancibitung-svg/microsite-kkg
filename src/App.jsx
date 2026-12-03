import React from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { AppDataProvider } from './context/AppDataContext';
import { HomePage } from './pages/public/HomePage';
import { ClassMicrositePage } from './pages/public/ClassMicrositePage';
import { SitePageView } from './pages/public/SitePageView';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <AppDataProvider>
            <HashRouter>
              <ErrorBoundary>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/class" element={<ClassMicrositePage />} />
                  <Route path="/class/:classId" element={<ClassMicrositePage />} />
                  <Route path="/class/:classId/:subjectSlug" element={<ClassMicrositePage />} />
                  <Route path="/home/:homeSlug" element={<ClassMicrositePage />} />
                  <Route path="/site/:slug" element={<SitePageView />} />
                  <Route path="/admin" element={<AdminDashboardPage initialAuthMode="login" />} />
                  <Route path="/register" element={<AdminDashboardPage initialAuthMode="register" />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </ErrorBoundary>
            </HashRouter>
          </AppDataProvider>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
