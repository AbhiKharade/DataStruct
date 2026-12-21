import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Database } from 'lucide-react';

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    fetch('http://localhost:8000/auth/warmup').catch(() => {});
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('http://localhost:8000/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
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
          <h2>Welcome Back</h2>
          <p>Log in to your DataStruct account</p>
        </div>

        {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}

        <form className="auth-form" onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input type="email" id="email" placeholder="you@example.com" required className="auth-input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input type="password" id="password" placeholder="••••••••" required className="auth-input" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <div className="auth-actions">
            <a href="#" className="forgot-password">Forgot password?</a>
          </div>
          <button type="submit" className="btn-primary auth-submit" disabled={loading}>{loading ? 'Logging In...' : 'Log In'}</button>
        </form>

        <div className="auth-footer">
          Don't have an account? <span className="auth-link" onClick={() => navigate('/signup')}>Sign up</span>
        </div>
      </div>
    </div>
  );
}
