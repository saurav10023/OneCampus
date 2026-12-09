import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Navigate, Outlet, useLocation } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';

const ProtectedRoute = ({ roles, children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const { colors } = useThemeTokens();

  if (loading) {
    return (
      <View style={{ minHeight: 320, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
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
