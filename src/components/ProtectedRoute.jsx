import React from 'react';
import { useAuthenticationStatus } from '@nhost/react';
import { Navigate } from 'react-router-dom';

/**
 * Route protection wrapper component.
 * Blocks rendering of child routes unless the user session is verified.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuthenticationStatus();

  // Full-screen loader while Nhost fetches or validates the session cookie
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-100">
        <div className="relative flex items-center justify-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-indigo-500"></div>
          <div className="absolute h-8 w-8 bg-indigo-500 rounded-full animate-ping opacity-25"></div>
        </div>
        <p className="mt-4 text-slate-400 font-medium animate-pulse">Verifying secure connection...</p>
      </div>
    );
  }

  // Redirect to signin if user session is invalid/empty
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
