import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./Layout";
import ScrollToTop from "./ScrollToTop";
import ProtectedRoute from "./components/ProtectedRoute";
import ActiveSetupRoute from "./components/ActiveSetupRoute";

// Immediate: Keep public landing & login fast
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";

// Lazy-loaded routes: loaded on-demand when visited
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Timetable = lazy(() => import("./pages/Timetable"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Setups = lazy(() => import("./pages/Setups"));
const SetupDetail = lazy(() => import("./pages/SetupDetail"));
const Profile = lazy(() => import("./pages/Profile"));
const CRStudio = lazy(() => import("./pages/CRStudio"));
const CRSchedule = lazy(() => import("./pages/CRSchedule"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Official = lazy(() => import("./pages/Official"));
const Calendar = lazy(() => import("./pages/Calendar"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));

// Lightweight fallback spinner while lazy route loads
const RouteFallback = () => (
  <div className="flex items-center justify-center min-h-[50vh]">
    <div className="w-7 h-7 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

const App = () => (
  <>
    <ScrollToTop />
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<Layout />}>
          {/* public */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* logged in */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding/setup" element={<Onboarding />} />
            <Route path="/setups" element={<Setups />} />
            <Route path="/setups/:setupId" element={<SetupDetail />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/cr-studio" element={<CRStudio />} />
            <Route path="/cr-studio/:scheduleId" element={<CRSchedule />} />
            <Route path="/admin/users" element={<AdminUsers />} />

            {/* logged in AND has an active setup */}
            <Route element={<ActiveSetupRoute />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/timetable" element={<Timetable />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/official" element={<Official />} />
              <Route path="/calendar" element={<Calendar />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  </>
);

export default App;
