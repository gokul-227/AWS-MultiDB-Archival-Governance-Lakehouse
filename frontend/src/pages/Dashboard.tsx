import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { getConnections, getLogs } from '../services/api';

const Dashboard: React.FC = () => {
    const { user } = useAuth();
    const [stats, setStats] = useState({
        connections: 0,
        totalJobs: 0,
        successJobs: 0,
        failedJobs: 0,
        runningJobs: 0,
    });
    const [recentLogs, setRecentLogs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const [connResponse, logsResponse] = await Promise.all([
                getConnections().catch(() => ({ data: { connections: [] } })),
                getLogs().catch(() => ({ data: { logs: [] } })),
            ]);

            const connections = connResponse.data?.connections || [];
            const logs = logsResponse.data?.logs || [];

            setStats({
                connections: connections.length,
                totalJobs: logs.length,
                successJobs: logs.filter((l: any) => l.archive_status === 'SUCCEEDED').length,
                failedJobs: logs.filter((l: any) => l.archive_status === 'FAILED').length,
                runningJobs: logs.filter((l: any) => ['RUNNING', 'SUBMITTED'].includes(l.archive_status)).length,
            });

            setRecentLogs(logs.slice(0, 5));
        } catch (err) {
            console.error('Dashboard data error:', err);
        } finally {
            setLoading(false);
        }
    };

    const getStatusClass = (status: string) => {
        switch (status) {
            case 'SUCCEEDED': return 'status-success';
            case 'FAILED': return 'status-failed';
            case 'RUNNING': case 'SUBMITTED': return 'status-running';
            default: return 'status-pending';
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="animate-fade-in space-y-8">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-white">Dashboard</h1>
                <p className="text-dark-400 mt-1">Welcome back, {user?.email}</p>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="metric-card">
                    <div className="flex items-center justify-between">
                        <span className="text-dark-500 text-sm font-medium">Connections</span>
                        <span className="text-2xl">🔗</span>
                    </div>
                    <span className="text-3xl font-bold text-white">{stats.connections}</span>
                </div>
                <div className="metric-card">
                    <div className="flex items-center justify-between">
                        <span className="text-dark-500 text-sm font-medium">Total Jobs</span>
                        <span className="text-2xl">📦</span>
                    </div>
                    <span className="text-3xl font-bold text-white">{stats.totalJobs}</span>
                </div>
                <div className="metric-card">
                    <div className="flex items-center justify-between">
                        <span className="text-dark-500 text-sm font-medium">Succeeded</span>
                        <span className="text-2xl">✅</span>
                    </div>
                    <span className="text-3xl font-bold text-emerald-400">{stats.successJobs}</span>
                </div>
                <div className="metric-card">
                    <div className="flex items-center justify-between">
                        <span className="text-dark-500 text-sm font-medium">Failed</span>
                        <span className="text-2xl">❌</span>
                    </div>
                    <span className="text-3xl font-bold text-red-400">{stats.failedJobs}</span>
                </div>
                <div className="metric-card">
                    <div className="flex items-center justify-between">
                        <span className="text-dark-500 text-sm font-medium">Running</span>
                        <span className="text-2xl">⏳</span>
                    </div>
                    <span className="text-3xl font-bold text-blue-400">{stats.runningJobs}</span>
                </div>
            </div>

            {/* Recent Activity */}
            <div className="glass-card">
                <div className="px-6 py-4 border-b border-dark-700/50">
                    <h2 className="text-lg font-semibold text-white">Recent Archive Jobs</h2>
                </div>
                <div className="overflow-x-auto">
                    {recentLogs.length > 0 ? (
                        <table className="w-full">
                            <thead>
                                <tr className="bg-dark-800/50">
                                    <th className="table-header">Job ID</th>
                                    <th className="table-header">Database</th>
                                    <th className="table-header">Tables</th>
                                    <th className="table-header">Status</th>
                                    <th className="table-header">Start Time</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentLogs.map((log: any) => (
                                    <tr key={log.job_id} className="hover:bg-dark-800/30 transition-colors">
                                        <td className="table-cell font-mono text-xs text-primary-400">{log.job_id?.slice(0, 8)}...</td>
                                        <td className="table-cell">{log.database_name}</td>
                                        <td className="table-cell">{log.table_names}</td>
                                        <td className="table-cell">
                                            <span className={getStatusClass(log.archive_status)}>{log.archive_status}</span>
                                        </td>
                                        <td className="table-cell text-dark-400 text-xs">{log.start_time}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-12 text-dark-500">
                            <span className="text-4xl mb-3">📭</span>
                            <p className="font-medium">No archive jobs yet</p>
                            <p className="text-sm text-dark-600">Start by adding a database connection</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <a href="/connections" className="glass-card-hover p-6 flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-primary-500/20 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">🔗</div>
                    <div>
                        <h3 className="font-semibold text-white">Add Connection</h3>
                        <p className="text-sm text-dark-400">Connect to a new database</p>
                    </div>
                </a>
                <a href="/tables" className="glass-card-hover p-6 flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">📋</div>
                    <div>
                        <h3 className="font-semibold text-white">Browse Tables</h3>
                        <p className="text-sm text-dark-400">Explore your databases</p>
                    </div>
                </a>
                <a href="/athena" className="glass-card-hover p-6 flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">⚡</div>
                    <div>
                        <h3 className="font-semibold text-white">Query Data</h3>
                        <p className="text-sm text-dark-400">Run Athena SQL queries</p>
                    </div>
                </a>
            </div>
        </div>
    );
};

export default Dashboard;
