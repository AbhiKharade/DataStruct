import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Database, Eye, EyeOff } from 'lucide-react';
import AuthShowcase from './AuthShowcase';
import { API_BASE_URL, fetchWithWakeup } from '../config';

export default function Login() {
  const navigate = useNavigate();

  const [mode, setMode] = React.useState('login'); // 'login' | 'forgot-email' | 'forgot-reset'
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [otp, setOtp] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [error, setError] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');
  const [statusMsg, setStatusMsg] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    fetch(`${API_BASE_URL}/auth/warmup`).catch(() => {});
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await fetchWithWakeup(
        `${API_BASE_URL}/auth/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        },
        { onWaking: (msg) => setStatusMsg(msg) }
      );
      setStatusMsg('');
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        if (data.access_token) {
          localStorage.setItem('datastruct_token', data.access_token);
        }
        localStorage.setItem('datastruct_profile', JSON.stringify({
          name: data.user.full_name,
          email: data.user.email,
          avatar: null
        }));
        navigate('/dashboard');
      } else {
        setError(data.message || 'Invalid login');
      }
    } catch (err) {
      setStatusMsg('');
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await fetchWithWakeup(
        `${API_BASE_URL}/auth/forgot-password/send-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        },
        { onWaking: (msg) => setStatusMsg(msg) }
      );
      setStatusMsg('');
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setOtp('');
        setNewPassword('');
        setMode('forgot-reset');
      } else {
        setError(data.message || 'Failed to send reset code');
      }
    } catch (err) {
      setStatusMsg('');
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await fetchWithWakeup(
        `${API_BASE_URL}/auth/forgot-password/reset`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, otp, new_password: newPassword })
        },
        { onWaking: (msg) => setStatusMsg(msg) }
      );
      setStatusMsg('');
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setPassword('');
        setOtp('');
        setNewPassword('');
        setMode('login');
        setSuccessMsg('Password updated successfully. You can now log in.');
      } else {
        setError(data.message || 'Failed to reset password');
      }
    } catch (err) {
      setStatusMsg('');
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const switchToForgot = () => {
    setError('');
    setSuccessMsg('');
    setStatusMsg('');
    setMode('forgot-email');
    fetch(`${API_BASE_URL}/auth/warmup`).catch(() => {});
  };

  const switchToLogin = () => {
    setError('');
    setSuccessMsg('');
    setStatusMsg('');
    setMode('login');
  };

  return (
    <div className="auth-split-container">
      {/* Left Column: Form */}
      <div className="auth-form-pane">
        <div className="auth-top-bar">
          <button type="button" className="auth-back-link" onClick={() => navigate('/')}>
            <ArrowLeft size={16} /> Back to Home
          </button>
        </div>

        <div className="auth-form-wrapper">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="auth-tab-btn active"
              onClick={switchToLogin}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              className="auth-tab-btn"
              onClick={() => navigate('/signup')}
            >
              Create an Account
            </button>
          </div>

          <div className="auth-header">
            <div className="auth-header-brand">
              <Database className="brand-icon" size={28} />
              <span className="brand-text">DataStruct</span>
            </div>
            <h2>
              {mode === 'login'
                ? 'Welcome Back'
                : mode === 'forgot-email'
                  ? 'Reset Password'
                  : 'Enter Reset Code'}
            </h2>
            <p>
              {mode === 'login'
                ? 'Log in to your DataStruct account'
                : mode === 'forgot-email'
                  ? 'Enter your registered email to receive a 6-digit reset code.'
                  : `We've sent a 6-digit reset code to ${email}. OTP is valid for 10 minutes.`}
            </p>
          </div>

          {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}
          {statusMsg && <div className="success-msg" style={{ marginBottom: '1rem' }}>{statusMsg}</div>}
          {successMsg && <div className="success-msg" style={{ marginBottom: '1rem' }}>{successMsg}</div>}

          {mode === 'login' && (
            <form className="auth-form" onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input
                  type="email"
                  id="email"
                  placeholder="you@example.com"
                  required
                  className="auth-input"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <div className="input-icon-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    placeholder="••••••••"
                    required
                    className="auth-input has-right-icon"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="auth-actions">
                <button type="button" className="forgot-password" onClick={switchToForgot}>
                  Forgot password?
                </button>
              </div>

              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? 'Logging In...' : 'Log In'}
              </button>
            </form>
          )}

          {mode === 'forgot-email' && (
            <form className="auth-form" onSubmit={handleForgotSendOtp}>
              <div className="form-group">
                <label htmlFor="reset-email">Registered Email Address</label>
                <input
                  type="email"
                  id="reset-email"
                  placeholder="you@example.com"
                  required
                  className="auth-input"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>

              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? 'Sending Reset Code...' : 'Send Reset Code'}
              </button>

              <button
                type="button"
                className="btn-ghost"
                onClick={switchToLogin}
                style={{ width: '100%' }}
              >
                Back to Log In
              </button>
            </form>
          )}

          {mode === 'forgot-reset' && (
            <form className="auth-form" onSubmit={handleResetPassword}>
              <div className="form-group">
                <label htmlFor="reset-otp">6-Digit OTP</label>
                <input
                  type="text"
                  id="reset-otp"
                  placeholder="123456"
                  required
                  className="auth-input"
                  value={otp}
                  onChange={e => setOtp(e.target.value)}
                  maxLength={6}
                  style={{ letterSpacing: '0.25rem', textAlign: 'center', fontSize: '1.25rem' }}
                />
              </div>

              <div className="form-group">
                <label htmlFor="new-password">New Password</label>
                <div className="input-icon-wrap">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    id="new-password"
                    placeholder="••••••••"
                    required
                    minLength={4}
                    className="auth-input has-right-icon"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowNewPassword(prev => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? 'Updating Password...' : 'Reset Password'}
              </button>

              <button
                type="button"
                className="btn-ghost"
                onClick={switchToLogin}
                style={{ width: '100%' }}
              >
                Back to Log In
              </button>
            </form>
          )}

          <div className="auth-footer">
            Don't have an account? <span className="auth-link" onClick={() => navigate('/signup')}>Sign up</span>
          </div>
        </div>

        <div className="auth-pane-footnote">
          Secured with bcrypt hashing &amp; JWT sessions
        </div>
      </div>

      {/* Right Column: Architecture Showcase */}
      <AuthShowcase />
    </div>
  );
}
