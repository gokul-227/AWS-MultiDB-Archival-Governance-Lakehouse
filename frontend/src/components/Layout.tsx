import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const navigation = [
    { name: 'Dashboard', path: '/', icon: '📊' },
    { name: 'Connections', path: '/connections', icon: '🔗' },
    { name: 'Browse Tables', path: '/tables', icon: '📋' },
    { name: 'Archive Jobs', path: '/archive', icon: '📦' },
    { name: 'Logs', path: '/logs', icon: '📄' },
    { name: 'Athena Console', path: '/athena', icon: '⚡' },
    { name: 'Settings', path: '/settings', icon: '⚙️' },
];

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, logout } = useAuth();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(true);

    return (
        <div className="flex h-screen overflow-hidden">
            {/* Sidebar */}
            <aside
                className={`${sidebarOpen ? 'w-64' : 'w-20'
                    } flex flex-col bg-dark-900/80 backdrop-blur-xl border-r border-dark-700/50 transition-all duration-300 ease-in-out`}
            >
                {/* Logo */}
                <div className="flex items-center gap-3 px-5 py-6 border-b border-dark-700/50">
                    <div className="w-10 h-10 bg-gradient-to-br from-primary-500 to-blue-500 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-primary-500/25">
                        A
                    </div>
                    {sidebarOpen && (
                        <div className="animate-fade-in">
                            <h1 className="text-lg font-bold gradient-text">ArchiveLake</h1>
                            <p className="text-xs text-dark-500">Data Archival Platform</p>
                        </div>
                    )}
                </div>

                {/* Nav Links */}
                <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                    {navigation.map((item) => {
                        const isActive = location.pathname === item.path;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={isActive ? 'sidebar-link-active' : 'sidebar-link'}
                                title={item.name}
                            >
                                <span className="text-xl flex-shrink-0">{item.icon}</span>
                                {sidebarOpen && <span className="truncate">{item.name}</span>}
                            </Link>
                        );
                    })}
                </nav>

                {/* Toggle & User */}
                <div className="p-3 border-t border-dark-700/50 space-y-2">
                    <button
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                        className="w-full flex items-center justify-center p-2 rounded-xl hover:bg-dark-700/50 text-dark-400 hover:text-white transition-all"
                    >
                        {sidebarOpen ? '◀' : '▶'}
                    </button>
                    {sidebarOpen && (
                        <div className="flex items-center gap-3 p-3 rounded-xl bg-dark-800/50 animate-fade-in">
                            <div className="w-8 h-8 bg-gradient-to-br from-primary-400 to-primary-600 rounded-full flex items-center justify-center text-white text-sm font-bold">
                                {user?.email?.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-dark-200 truncate">{user?.email}</p>
                                <button
                                    onClick={logout}
                                    className="text-xs text-dark-500 hover:text-red-400 transition-colors"
                                >
                                    Sign out
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto bg-dark-950">
                <div className="p-8">{children}</div>
            </main>
        </div>
    );
};

export default Layout;
