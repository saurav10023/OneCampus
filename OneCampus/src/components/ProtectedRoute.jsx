import React from 'react';
import { Navigate, Outlet, useLocation } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { PageSpinner } from '@/components/Ui';

const ProtectedRoute = ({ roles, children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageSpinner label="Restoring session" sub="Preparing your OneCampus workspace…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children || <Outlet />;
};

export default ProtectedRoute;
