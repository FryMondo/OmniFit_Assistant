import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../config/api';
import { getHomeRouteForRole } from '../../types/api';
import type { UserRole } from '../../types/api';
import './Auth.css';

interface DemoAccount {
    role: UserRole;
    label: string;
    email: string;
}

const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || 'OmniFitDemo2026!';

const DEMO_ACCOUNTS: DemoAccount[] = [
    { role: 'athlete', label: 'Атлет', email: 'demo.athlete@omnifit.demo' },
    { role: 'coach', label: 'Тренер', email: 'demo.coach@omnifit.demo' },
    { role: 'manager', label: 'Менеджер залу', email: 'demo.manager@omnifit.demo' },
];

const Auth: React.FC = () => {
    const [isLogin, setIsLogin] = useState(true);
    const navigate = useNavigate();
    const { user } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [username, setUsername] = useState('');
    const [role, setRole] = useState<UserRole>('athlete');

    const [demoMode, setDemoMode] = useState(false);
    const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);

    const [errorMsg, setErrorMsg] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (user) {
            navigate(getHomeRouteForRole(user.role), { replace: true });
        }
    }, [user, navigate]);

    useEffect(() => {
        let active = true;

        const loadMeta = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/meta`, { cache: 'no-store' });
                if (!res.ok) return;
                const data = await res.json();
                if (active) {
                    setDemoMode(data?.demoMode === true);
                }
            } catch {
                if (active) {
                    setDemoMode(false);
                }
            }
        };

        void loadMeta();

        return () => {
            active = false;
        };
    }, []);

    const performLogin = async (loginEmail: string, loginPassword: string) => {
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: loginEmail, password: loginPassword }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Помилка входу');

        if (data.session) {
            await supabase.auth.setSession({
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
            });
        }
    };

    const handleDemoLogin = async (account: DemoAccount) => {
        setErrorMsg('');
        setIsLoading(true);
        setDemoLoadingRole(account.role);

        try {
            await performLogin(account.email, DEMO_PASSWORD);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Не вдалося виконати демо-вхід');
        } finally {
            setIsLoading(false);
            setDemoLoadingRole(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        setIsLoading(true);

        const AUTH_API = `${API_BASE_URL}/auth`;

        try {
            if (isLogin) {
                await performLogin(email, password);
            } else {
                const res = await fetch(`${AUTH_API}/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        password,
                        username,
                        first_name: firstName,
                        last_name: lastName,
                        role,
                    }),
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Помилка реєстрації');

                await performLogin(email, password);
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Сталася непередбачена помилка');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h2 className="auth-title">
                    {isLogin ? 'З поверненням!' : 'Створити акаунт'}
                </h2>

                {errorMsg && (
                    <div style={{ color: '#e74c3c', marginBottom: '15px', textAlign: 'center', fontSize: '14px' }}>
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="auth-form">
                    {!isLogin && (
                        <>
                            <div className="input-row">
                                <div className="input-group">
                                    <label htmlFor="firstName">Ім'я</label>
                                    <input type="text" id="firstName" value={firstName}
                                           onChange={e => setFirstName(e.target.value)} placeholder="Іван" required />
                                </div>
                                <div className="input-group">
                                    <label htmlFor="lastName">Прізвище</label>
                                    <input type="text" id="lastName" value={lastName}
                                           onChange={e => setLastName(e.target.value)} placeholder="Франко" required />
                                </div>
                            </div>

                            <div className="input-group">
                                <label htmlFor="username">Юзернейм</label>
                                <input type="text" id="username" value={username}
                                       onChange={e => setUsername(e.target.value)} placeholder="ivan_f" required />
                            </div>

                            <div className="input-group">
                                <label htmlFor="role">Оберіть вашу роль</label>
                                <select id="role" value={role} onChange={e => setRole(e.target.value as UserRole)} required>
                                    <option value="athlete">Спортсмен</option>
                                    <option value="coach">Тренер</option>
                                    <option value="manager">Менеджер залу</option>
                                </select>
                            </div>
                        </>
                    )}

                    <div className="input-group">
                        <label htmlFor="email">Email</label>
                        <input type="email" id="email" value={email} onChange={e => setEmail(e.target.value)}
                               placeholder="mail@example.com" required />
                    </div>

                    <div className="input-group">
                        <label htmlFor="password">Пароль</label>
                        <input type="password" id="password" value={password}
                               onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
                    </div>

                    <button type="submit" className="submit-btn" disabled={isLoading}>
                        {isLoading && !demoLoadingRole ? 'Обробка...' : (isLogin ? 'Увійти' : 'Зареєструватися')}
                    </button>
                </form>

                {demoMode && (
                    <div className="demo-login-section">
                        <p className="demo-login-title">Швидкий демо-вхід</p>
                        <div className="demo-login-buttons">
                            {DEMO_ACCOUNTS.map((account) => (
                                <button
                                    key={account.role}
                                    type="button"
                                    className="demo-role-btn"
                                    disabled={isLoading}
                                    onClick={() => void handleDemoLogin(account)}
                                >
                                    {demoLoadingRole === account.role ? 'Вхід...' : account.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="auth-footer">
                    {isLogin ? (
                        <p>
                            Немає акаунта?{' '}
                            <span className="toggle-link" onClick={() => {
                                setIsLogin(false);
                                setErrorMsg('');
                            }}>
                                Створіть його
                            </span>
                        </p>
                    ) : (
                        <p>
                            Уже є акаунт?{' '}
                            <span className="toggle-link" onClick={() => {
                                setIsLogin(true);
                                setErrorMsg('');
                            }}>
                                Увійти
                            </span>
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Auth;
