import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Database, Eye, EyeOff } from 'lucide-react';
import AuthShowcase from './AuthShowcase';
import { API_BASE_URL, fetchWithWakeup } from '../config';

export default function Signup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE_URL}/auth/warmup`).catch(() => {});
  }, []);

  const handleSignupStep1 = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await fetchWithWakeup(
        `${API_BASE_URL}/auth/send-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        },
        { onWaking: (msg) => setStatusMsg(msg) }
      );
      setStatusMsg('');
      const data = await res.json();
      if (data.status === 'success') {
        setStep(2);
      } else {
        setError(data.message || 'Failed to send OTP');
      }
    } catch (err) {
      setStatusMsg('');
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTPAndSignup = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      // 1. Verify OTP first
      const verifyRes = await fetchWithWakeup(
        `${API_BASE_URL}/auth/verify-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, otp })
        },
        { onWaking: (msg) => setStatusMsg(msg) }
      );
      setStatusMsg('');
      const verifyData = await verifyRes.json();

      if (verifyData.status === 'success') {
        // 2. If OTP is valid, create the user in Postgres
        const signupRes = await fetchWithWakeup(
          `${API_BASE_URL}/auth/signup`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, full_name: name })
          },
          { onWaking: (msg) => setStatusMsg(msg) }
        );
        setStatusMsg('');
        const signupData = await signupRes.json();

        if (signupRes.ok && signupData.status === 'success') {
          if (signupData.access_token) {
            localStorage.setItem('datastruct_token', signupData.access_token);
          }
          localStorage.setItem('datastruct_profile', JSON.stringify({
            name: name,
            email: email,
            avatar: null
          }));
          navigate('/dashboard');
        } else {
          setError(signupData.detail || signupData.message || 'Failed to create account in database');
        }
      } else {
        setError(verifyData.message || 'Invalid OTP');
      }
    } catch (err) {
      setStatusMsg('');
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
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
              aria-selected="false"
              className="auth-tab-btn"
              onClick={() => navigate('/login')}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="auth-tab-btn active"
            >
              Create an Account
            </button>
          </div>

          <div className="auth-header">
            <div className="auth-header-brand">
              <Database className="brand-icon" size={28} />
              <span className="brand-text">DataStruct</span>
            </div>
            <h2>{step === 1 ? 'Create an Account' : 'Verify Your Email'}</h2>
            <p>{step === 1 ? 'Join DataStruct and start extracting data' : `We've sent a 6-digit code to ${email}. OTP is valid for 10 minutes.`}</p>
          </div>

          {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}
          {statusMsg && <div className="success-msg" style={{ marginBottom: '1rem' }}>{statusMsg}</div>}

          {step === 1 ? (
            <form className="auth-form" onSubmit={handleSignupStep1}>
              <div className="form-group">
                <label htmlFor="name">Full Name</label>
                <input
                  type="text"
                  id="name"
                  placeholder="John Doe"
                  required
                  className="auth-input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </div>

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

              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? 'Sending OTP...' : 'Sign Up'}
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleVerifyOTPAndSignup}>
              <div className="form-group">
                <label htmlFor="otp">6-Digit OTP</label>
                <input
                  type="text"
                  id="otp"
                  placeholder="123456"
                  required
                  className="auth-input"
                  value={otp}
                  onChange={e => setOtp(e.target.value)}
                  maxLength={6}
                  style={{ letterSpacing: '0.25rem', textAlign: 'center', fontSize: '1.25rem' }}
                />
              </div>
              <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                {loading ? 'Creating Account...' : 'Verify Email & Join'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => { setStep(1); setError(''); }}
                style={{ width: '100%', marginTop: '0.25rem' }}
              >
                Use a different email
              </button>
            </form>
          )}

          <div className="auth-footer">
            Already have an account? <span className="auth-link" onClick={() => navigate('/login')}>Log in</span>
          </div>
        </div>

        <div className="auth-pane-footnote">
          Email OTP verification powered by DataStruct Auth
        </div>
      </div>

      {/* Right Column: Architecture Showcase */}
      <AuthShowcase />
    </div>
  );
}
