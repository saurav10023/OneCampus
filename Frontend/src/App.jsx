import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./Layout";
import ScrollToTop from "./ScrollToTop";
import ProtectedRoute from "./components/ProtectedRoute";
import ActiveSetupRoute from "./components/ActiveSetupRoute";
import { useAuth } from "./context/AuthContext";
import { warmBackend } from "./api/warmup";
import { startOfflinePrefetchLoop } from "./lib/offlinePrefetch";
import {
  OnboardingPage,
  SetupDetailPage,
  SharedSetupsPage,
  CRStudioPage,
  CRSchedulePage,
  OfficialPage,
  AdminUsersPage,
  ExplorePage,
  SupportPage,
  PrivacyPolicyPage,
  DeleteAccountPage,
  NotFoundPage,
  scheduleSecondaryPrefetch,
} from "./lib/routeChunks";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Timetable from "./pages/Timetable";
import Attendance from "./pages/Attendance";
import Calendar from "./pages/Calendar";
import Setups from "./pages/Setups";
import Profile from "./pages/Profile";

const App = () => {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      const timer = setTimeout(() => {
        warmBackend();
      }, 150);
      return () => clearTimeout(timer);
    }
    const stopChunks = scheduleSecondaryPrefetch();
    const stopPrefetch = startOfflinePrefetchLoop();
    return () => {
      stopChunks?.();
      stopPrefetch?.();
    };
  }, [isAuthenticated]);

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          {/* public */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />

          {/* logged in */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding/setup" element={<OnboardingPage />} />
            <Route path="/shared" element={<SharedSetupsPage />} />
            <Route path="/shared/:codeOrId" element={<SharedSetupsPage />} />
            <Route path="/setups" element={<Setups />} />
            <Route path="/setups/:setupId" element={<SetupDetailPage />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/cr-studio" element={<CRStudioPage />} />
            <Route path="/cr-studio/:scheduleId" element={<CRSchedulePage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />

            {/* logged in AND has an active setup */}
            <Route element={<ActiveSetupRoute />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/timetable" element={<Timetable />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/official" element={<OfficialPage />} />
              <Route path="/calendar" element={<Calendar />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
};

export default App;
