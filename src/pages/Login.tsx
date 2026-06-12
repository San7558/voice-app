import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthenticationStatus, useSignInEmailPassword, useSignUpEmailPassword } from '@nhost/react';
import { LogIn, UserPlus, Key, Mail, AlertCircle } from 'lucide-react';

export const Login: React.FC = () => {
  const [isSignInMode, setIsSignInMode] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState('');

  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuthenticationStatus();

  const {
    signInEmailPassword,
    isLoading: isSigningIn,
    error: signInError,
  } = useSignInEmailPassword();

  const {
    signUpEmailPassword,
    isLoading: isSigningUp,
    error: signUpError,
  } = useSignUpEmailPassword();

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!email.trim() || !password) {
      setValidationError('Please fill in all fields.');
      return;
    }

    if (password.length < 6) {
      setValidationError('Password must be at least 6 characters long.');
      return;
    }

    if (isSignInMode) {
      const result = await signInEmailPassword(email, password);
      if (result.isError) {
        console.error('Sign in error:', result.error);
      }
    } else {
      const result = await signUpEmailPassword(email, password);
      if (result.isError) {
        console.error('Sign up error:', result.error);
      }
    }
  };

  const isLoading = isSigningIn || isSigningUp || isAuthLoading;
  const authError = isSignInMode ? signInError : signUpError;
  const displayError = validationError || authError?.message;

  if (isAuthLoading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading application...</p>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo">
            <LogIn className="logo-icon" size={32} />
          </div>
          <h1>{isSignInMode ? 'Welcome Back' : 'Create Account'}</h1>
          <p className="auth-subtitle">
            {isSignInMode
              ? 'Sign in to access your transcription dashboard'
              : 'Sign up to start transcribing in real-time'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {displayError && (
            <div className="alert alert-error">
              <AlertCircle size={18} className="alert-icon" />
              <span>{displayError}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={18} />
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-wrapper">
              <Key className="input-icon" size={18} />
              <input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={isLoading}>
            {isLoading ? (
              <span className="spinner spinner-white"></span>
            ) : isSignInMode ? (
              <>
                <LogIn size={18} />
                <span>Sign In</span>
              </>
            ) : (
              <>
                <UserPlus size={18} />
                <span>Sign Up</span>
              </>
            )}
          </button>
        </form>

        <div className="auth-footer">
          <p>
            {isSignInMode ? "Don't have an account?" : 'Already have an account?'}
            <button
              type="button"
              className="btn-link"
              onClick={() => {
                setIsSignInMode(!isSignInMode);
                setValidationError('');
              }}
              disabled={isLoading}
            >
              {isSignInMode ? 'Sign Up' : 'Sign In'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
