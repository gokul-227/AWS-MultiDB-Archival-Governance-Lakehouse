import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Login: React.FC = () => {
    const { login, completeNewPassword, forgotPassword, confirmForgotPassword } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showForgot, setShowForgot] = useState(false);
    const [resetEmail, setResetEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [resetStep, setResetStep] = useState(0);
    const [isNewPasswordRequired, setIsNewPasswordRequired] = useState(false);
    const [challengePassword, setChallengePassword] = useState('');

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(email, password);
            navigate('/');
        } catch (err: any) {
            if (err.message === 'NEW_PASSWORD_REQUIRED') {
                setIsNewPasswordRequired(true);
            } else {
                setError(err.message || 'Login failed');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async () => {
        try {
            await forgotPassword(resetEmail);
            setResetStep(1);
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleConfirmReset = async () => {
        try {
            await confirmForgotPassword(resetEmail, resetCode, newPassword);
            setShowForgot(false);
            setResetStep(0);
            setError('');
            alert('Password reset successful! Please login with your new password.');
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleCompleteNewPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await completeNewPassword(challengePassword);
            navigate('/');
        } catch (err: any) {
            setError(err.message || 'Failed to set new password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-dark-950 flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background Effects */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl animate-pulse-slow"></div>
                <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '1s' }}></div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary-600/5 rounded-full blur-3xl"></div>
            </div>

            <div className="glass-card p-8 w-full max-w-md relative z-10 animate-fade-in">
                {/* Logo */}
                <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 bg-gradient-to-br from-primary-500 to-blue-500 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-2xl shadow-primary-500/30 mb-4">
                        A
                    </div>
                    <h1 className="text-2xl font-bold gradient-text">ArchiveLake</h1>
                    <p className="text-dark-500 text-sm mt-1">Serverless Data Archival Platform</p>
                </div>

                {showForgot ? (
                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-dark-200">Reset Password</h2>
                        {resetStep === 0 ? (
                            <>
                                <div>
                                    <label className="label-text">Email</label>
                                    <input
                                        type="email"
                                        value={resetEmail}
                                        onChange={(e) => setResetEmail(e.target.value)}
                                        className="input-field"
                                        placeholder="you@example.com"
                                    />
                                </div>
                                <button onClick={handleForgotPassword} className="btn-primary w-full">
                                    Send Reset Code
                                </button>
                            </>
                        ) : (
                            <>
                                <div>
                                    <label className="label-text">Verification Code</label>
                                    <input
                                        type="text"
                                        value={resetCode}
                                        onChange={(e) => setResetCode(e.target.value)}
                                        className="input-field"
                                        placeholder="Enter code from email"
                                    />
                                </div>
                                <div>
                                    <label className="label-text">New Password</label>
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="input-field"
                                        placeholder="New password"
                                    />
                                </div>
                                <button onClick={handleConfirmReset} className="btn-primary w-full">
                                    Reset Password
                                </button>
                            </>
                        )}
                        {error && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                                {error}
                            </div>
                        )}
                        <button
                            onClick={() => { setShowForgot(false); setResetStep(0); setError(''); }}
                            className="text-sm text-dark-400 hover:text-dark-200 transition-colors"
                        >
                            ← Back to login
                        </button>
                    </div>
                ) : isNewPasswordRequired ? (
                    <form onSubmit={handleCompleteNewPassword} className="space-y-4">
                        <h2 className="text-lg font-semibold text-dark-200">Set Permanent Password</h2>
                        <p className="text-sm text-dark-400">You are logging in with a temporary password. Please set a new permanent password.</p>
                        <div>
                            <label className="label-text">New Password</label>
                            <input
                                type="password"
                                value={challengePassword}
                                onChange={(e) => setChallengePassword(e.target.value)}
                                className="input-field"
                                placeholder="••••••••"
                                required
                            />
                        </div>

                        {error && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                                {error}
                            </div>
                        )}

                        <button type="submit" disabled={loading} className="btn-primary w-full">
                            {loading ? 'Setting Password...' : 'Save & Login'}
                        </button>
                    </form>
                ) : (
                    <>
                        <form onSubmit={handleLogin} className="space-y-4">
                            <div>
                                <label className="label-text">Email</label>
                                <input
                                    id="login-email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="input-field"
                                    placeholder="you@example.com"
                                    required
                                />
                            </div>
                            <div>
                                <label className="label-text">Password</label>
                                <input
                                    id="login-password"
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="input-field"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>

                            {error && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                                    {error}
                                </div>
                            )}

                            <button id="login-submit" type="submit" disabled={loading} className="btn-primary w-full">
                                {loading ? (
                                    <span className="flex items-center justify-center gap-2">
                                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                        Signing in...
                                    </span>
                                ) : (
                                    'Sign In'
                                )}
                            </button>
                        </form>

                        <div className="mt-4 flex items-center justify-between text-sm">
                            <button
                                onClick={() => setShowForgot(true)}
                                className="text-primary-400 hover:text-primary-300 transition-colors"
                            >
                                Forgot password?
                            </button>
                            <Link to="/signup" className="text-primary-400 hover:text-primary-300 transition-colors">
                                Create account
                            </Link>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default Login;
