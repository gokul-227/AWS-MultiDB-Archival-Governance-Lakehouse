import React from 'react';
import { useAuth } from '../context/AuthContext';

const Settings: React.FC = () => {
    const { user, logout } = useAuth();

    return (
        <div className="animate-fade-in space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-white">Settings</h1>
                <p className="text-dark-400 mt-1">Account and application settings</p>
            </div>

            {/* Profile */}
            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Profile</h2>
                <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-gradient-to-br from-primary-400 to-primary-600 rounded-2xl flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-primary-500/25">
                        {user?.email?.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <p className="text-lg font-medium text-white">{user?.email}</p>
                        <p className="text-sm text-dark-400">User ID: {user?.sub?.slice(0, 8)}...</p>
                    </div>
                </div>
            </div>

            {/* Platform Info */}
            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Platform Information</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-dark-900/50 p-4 rounded-xl">
                        <span className="text-sm text-dark-500">Region</span>
                        <p className="text-dark-200 font-medium">{import.meta.env.VITE_AWS_REGION || 'us-east-1'}</p>
                    </div>
                    <div className="bg-dark-900/50 p-4 rounded-xl">
                        <span className="text-sm text-dark-500">API Endpoint</span>
                        <p className="text-dark-200 font-medium text-xs font-mono truncate">
                            {import.meta.env.VITE_API_URL || 'Not configured'}
                        </p>
                    </div>
                    <div className="bg-dark-900/50 p-4 rounded-xl">
                        <span className="text-sm text-dark-500">User Pool</span>
                        <p className="text-dark-200 font-medium text-xs font-mono truncate">
                            {import.meta.env.VITE_COGNITO_USER_POOL_ID || 'Not configured'}
                        </p>
                    </div>
                    <div className="bg-dark-900/50 p-4 rounded-xl">
                        <span className="text-sm text-dark-500">Version</span>
                        <p className="text-dark-200 font-medium">1.0.0</p>
                    </div>
                </div>
            </div>

            {/* Supported Databases */}
            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Supported Databases</h2>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {[
                        { name: 'MySQL', icon: '🐬' },
                        { name: 'PostgreSQL', icon: '🐘' },
                        { name: 'SQL Server', icon: '🗄️' },
                        { name: 'Oracle', icon: '🔶' },
                        { name: 'MongoDB', icon: '🍃' },
                    ].map((db) => (
                        <div key={db.name} className="bg-dark-900/50 p-4 rounded-xl flex items-center gap-3">
                            <span className="text-2xl">{db.icon}</span>
                            <span className="text-sm text-dark-200">{db.name}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Architecture */}
            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Architecture</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                        { service: 'Cognito', desc: 'Authentication' },
                        { service: 'API Gateway', desc: 'REST API' },
                        { service: 'Lambda', desc: 'Serverless Functions' },
                        { service: 'DynamoDB', desc: 'Metadata Store' },
                        { service: 'Step Functions', desc: 'Workflow Orchestration' },
                        { service: 'Glue', desc: 'ETL Processing' },
                        { service: 'S3', desc: 'Data Lake Storage' },
                        { service: 'Athena', desc: 'SQL Queries' },
                    ].map((svc) => (
                        <div key={svc.service} className="bg-dark-900/50 p-3 rounded-xl">
                            <span className="text-sm font-medium text-primary-400">{svc.service}</span>
                            <p className="text-xs text-dark-500">{svc.desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Actions */}
            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Account Actions</h2>
                <button
                    id="logout-btn"
                    onClick={logout}
                    className="btn-danger flex items-center gap-2"
                >
                    🚪 Sign Out
                </button>
            </div>
        </div>
    );
};

export default Settings;
