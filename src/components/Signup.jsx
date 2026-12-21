import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Database } from 'lucide-react';

export default function Signup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('http://localhost:8000/auth/warmup').catch(() => {});
  }, []);

  const handleSignupStep1 = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('http://localhost:8000/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setStep(2);
      } else {
        setError(data.message || 'Failed to send OTP');
      }
    } catch (err) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTPAndSignup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      // 1. Verify OTP first
      const verifyRes = await fetch('http://localhost:8000/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });
      const verifyData = await verifyRes.json();
      
      if (verifyData.status === 'success') {
        // 2. If OTP is valid, create the user in Postgres
        const signupRes = await fetch('http://localhost:8000/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, full_name: name })
        });
        const signupData = await signupRes.json();
        
        if (signupRes.ok && signupData.status === 'success') {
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
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <button className="btn-ghost back-btn" onClick={() => navigate('/')}>
        <ArrowLeft size={20} /> Back to Home
      </button>

      <div className="auth-card glass-panel">
        <div className="auth-header">
          <Database className="brand-icon" size={40} />
          <h2>{step === 1 ? 'Create an Account' : 'Verify Your Email'}</h2>
          <p>{step === 1 ? 'Join DataStruct and start extracting data' : `We've sent a 6-digit code to ${email}.`}</p>
        </div>

        {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}

        {step === 1 ? (
          <form className="auth-form" onSubmit={handleSignupStep1}>
            <div className="form-group">
              <label htmlFor="name">Full Name</label>
              <input type="text" id="name" placeholder="John Doe" required className="auth-input" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input type="email" id="email" placeholder="you@example.com" required className="auth-input" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input type="password" id="password" placeholder="••••••••" required className="auth-input" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary auth-submit" disabled={loading}>{loading ? 'Sending OTP...' : 'Sign Up'}</button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerifyOTPAndSignup}>
            <div className="form-group">
              <label htmlFor="otp">6-Digit OTP</label>
              <input type="text" id="otp" placeholder="123456" required className="auth-input" value={otp} onChange={e => setOtp(e.target.value)} maxLength={6} style={{ letterSpacing: '0.25rem', textAlign: 'center', fontSize: '1.25rem' }} />
            </div>
            <button type="submit" className="btn-primary auth-submit" disabled={loading}>{loading ? 'Creating Account...' : 'Verify Email & Join'}</button>
            <button type="button" className="btn-ghost" onClick={() => {setStep(1); setError('');}} style={{ width: '100%', marginTop: '0.5rem' }}>Use a different email</button>
          </form>
        )}

        <div className="auth-footer">
          Already have an account? <span className="auth-link" onClick={() => navigate('/login')}>Log in</span>
        </div>
      </div>
    </div>
  );
}
