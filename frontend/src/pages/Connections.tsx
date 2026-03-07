import React, { useState, useEffect } from 'react';
import { getConnections, testConnection, saveConnection } from '../services/api';

const DB_TYPES = ['MySQL', 'PostgreSQL', 'SQL Server', 'Oracle', 'MongoDB'];
const DEFAULT_PORTS: Record<string, number> = {
    MySQL: 3306,
    PostgreSQL: 5432,
    'SQL Server': 1433,
    Oracle: 1521,
    MongoDB: 27017,
};

const Connections: React.FC = () => {
    const [connections, setConnections] = useState<any[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [loading, setLoading] = useState(true);
    const [testing, setTesting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
    const [form, setForm] = useState({
        connection_name: '',
        database_type: 'MySQL',
        host: '',
        port: 3306,
        database_name: '',
        username: '',
        password: '',
        ssl_enabled: false,
    });

    useEffect(() => {
        fetchConnections();
    }, []);

    const fetchConnections = async () => {
        try {
            const response = await getConnections();
            setConnections(response.data?.connections || []);
        } catch (err) {
            console.error('Error fetching connections:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleTypeChange = (type: string) => {
        setForm({ ...form, database_type: type, port: DEFAULT_PORTS[type] || 3306 });
    };

    const handleTestConnection = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const response = await testConnection({
                database_type: form.database_type.toLowerCase().replace(' ', ''),
                host: form.host,
                port: form.port,
                database_name: form.database_name,
                username: form.username,
                password: form.password,
                ssl_enabled: form.ssl_enabled,
            });
            setTestResult({ success: true, message: response.data?.message || 'Connection successful!' });
        } catch (err: any) {
            setTestResult({
                success: false,
                message: err.response?.data?.message || 'Connection failed',
            });
        } finally {
            setTesting(false);
        }
    };

    const handleSaveConnection = async () => {
        setSaving(true);
        try {
            await saveConnection({
                ...form,
                database_type: form.database_type.toLowerCase().replace(' ', ''),
            });
            setShowForm(false);
            setForm({
                connection_name: '',
                database_type: 'MySQL',
                host: '',
                port: 3306,
                database_name: '',
                username: '',
                password: '',
                ssl_enabled: false,
            });
            setTestResult(null);
            fetchConnections();
        } catch (err: any) {
            setTestResult({
                success: false,
                message: err.response?.data?.message || 'Failed to save connection',
            });
        } finally {
            setSaving(false);
        }
    };

    const getDbIcon = (type: string) => {
        const icons: Record<string, string> = {
            mysql: '🐬', postgresql: '🐘', sqlserver: '🗄️', oracle: '🔶', mongodb: '🍃',
        };
        return icons[type?.toLowerCase()] || '💾';
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="animate-fade-in space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Database Connections</h1>
                    <p className="text-dark-400 mt-1">Manage your database connections</p>
                </div>
                <button
                    id="add-connection-btn"
                    onClick={() => setShowForm(!showForm)}
                    className="btn-primary flex items-center gap-2"
                >
                    <span>{showForm ? '✕' : '+'}</span>
                    {showForm ? 'Cancel' : 'Add Connection'}
                </button>
            </div>

            {/* Add Connection Form */}
            {showForm && (
                <div className="glass-card p-6 animate-slide-in">
                    <h2 className="text-lg font-semibold text-white mb-4">New Database Connection</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="label-text">Connection Name</label>
                            <input
                                id="conn-name"
                                type="text"
                                value={form.connection_name}
                                onChange={(e) => setForm({ ...form, connection_name: e.target.value })}
                                className="input-field"
                                placeholder="My Production DB"
                            />
                        </div>
                        <div>
                            <label className="label-text">Database Type</label>
                            <select
                                id="conn-type"
                                value={form.database_type}
                                onChange={(e) => handleTypeChange(e.target.value)}
                                className="select-field"
                            >
                                {DB_TYPES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="label-text">Host</label>
                            <input
                                id="conn-host"
                                type="text"
                                value={form.host}
                                onChange={(e) => setForm({ ...form, host: e.target.value })}
                                className="input-field"
                                placeholder="db.example.com"
                            />
                        </div>
                        <div>
                            <label className="label-text">Port</label>
                            <input
                                id="conn-port"
                                type="number"
                                value={form.port}
                                onChange={(e) => setForm({ ...form, port: parseInt(e.target.value) })}
                                className="input-field"
                            />
                        </div>
                        <div>
                            <label className="label-text">Database Name</label>
                            <input
                                id="conn-database"
                                type="text"
                                value={form.database_name}
                                onChange={(e) => setForm({ ...form, database_name: e.target.value })}
                                className="input-field"
                                placeholder="mydb"
                            />
                        </div>
                        <div>
                            <label className="label-text">Username</label>
                            <input
                                id="conn-username"
                                type="text"
                                value={form.username}
                                onChange={(e) => setForm({ ...form, username: e.target.value })}
                                className="input-field"
                                placeholder="admin"
                            />
                        </div>
                        <div>
                            <label className="label-text">Password</label>
                            <input
                                id="conn-password"
                                type="password"
                                value={form.password}
                                onChange={(e) => setForm({ ...form, password: e.target.value })}
                                className="input-field"
                                placeholder="••••••••"
                            />
                        </div>
                        <div className="flex items-center gap-3 pt-6">
                            <input
                                id="conn-ssl"
                                type="checkbox"
                                checked={form.ssl_enabled}
                                onChange={(e) => setForm({ ...form, ssl_enabled: e.target.checked })}
                                className="w-4 h-4 text-primary-600 bg-dark-900 border-dark-600 rounded focus:ring-primary-500"
                            />
                            <label htmlFor="conn-ssl" className="text-sm text-dark-300">Enable SSL</label>
                        </div>
                    </div>

                    {testResult && (
                        <div className={`mt-4 p-3 rounded-xl text-sm ${testResult.success
                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                                : 'bg-red-500/10 border border-red-500/30 text-red-400'
                            }`}>
                            {testResult.success ? '✓ ' : '✗ '}{testResult.message}
                        </div>
                    )}

                    <div className="flex gap-3 mt-6">
                        <button
                            id="test-connection-btn"
                            onClick={handleTestConnection}
                            disabled={testing}
                            className="btn-secondary flex items-center gap-2"
                        >
                            {testing ? (
                                <span className="w-4 h-4 border-2 border-dark-400/30 border-t-dark-400 rounded-full animate-spin"></span>
                            ) : (
                                '🔌'
                            )}
                            {testing ? 'Testing...' : 'Test Connection'}
                        </button>
                        <button
                            id="save-connection-btn"
                            onClick={handleSaveConnection}
                            disabled={saving}
                            className="btn-primary flex items-center gap-2"
                        >
                            {saving ? 'Saving...' : '💾 Save Connection'}
                        </button>
                    </div>
                </div>
            )}

            {/* Connections List */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {connections.map((conn: any) => (
                    <div key={conn.connection_id} className="glass-card-hover p-5">
                        <div className="flex items-center gap-3 mb-3">
                            <span className="text-3xl">{getDbIcon(conn.database_type)}</span>
                            <div>
                                <h3 className="font-semibold text-white">{conn.connection_name}</h3>
                                <p className="text-xs text-dark-500 uppercase tracking-wider">{conn.database_type}</p>
                            </div>
                        </div>
                        <div className="space-y-1 text-sm text-dark-400">
                            <p>Host: <span className="text-dark-200">{conn.host}:{conn.port}</span></p>
                            <p>Database: <span className="text-dark-200">{conn.database_name}</span></p>
                            <p>User: <span className="text-dark-200">{conn.username}</span></p>
                            <p className="text-xs text-dark-600">Created: {conn.created_at}</p>
                        </div>
                    </div>
                ))}

                {connections.length === 0 && !showForm && (
                    <div className="col-span-full flex flex-col items-center justify-center py-16 text-dark-500">
                        <span className="text-5xl mb-4">🔗</span>
                        <p className="text-lg font-medium">No connections yet</p>
                        <p className="text-sm text-dark-600">Click "Add Connection" to get started</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Connections;
