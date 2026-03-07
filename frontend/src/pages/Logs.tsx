import React, { useState, useEffect, useCallback } from 'react';
import { getLogs } from '../services/api';

const Logs: React.FC = () => {
    const [logs, setLogs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [autoRefresh, setAutoRefresh] = useState(true);

    const fetchLogs = useCallback(async () => {
        try {
            const response = await getLogs(statusFilter || undefined);
            setLogs(response.data?.logs || []);
        } catch (err) {
            console.error('Error fetching logs:', err);
        } finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    // Real-time polling
    useEffect(() => {
        if (!autoRefresh) return;
        const interval = setInterval(fetchLogs, 5000);
        return () => clearInterval(interval);
    }, [autoRefresh, fetchLogs]);

    const getStatusClass = (status: string) => {
        switch (status) {
            case 'SUCCEEDED': return 'status-success';
            case 'FAILED': return 'status-failed';
            case 'RUNNING': case 'SUBMITTED': return 'status-running';
            case 'STOPPED': return 'status-pending';
            default: return 'status-pending';
        }
    };

    const getValidationClass = (status: string) => {
        switch (status) {
            case 'PASSED': return 'text-emerald-400';
            case 'FAILED': return 'text-red-400';
            default: return 'text-dark-500';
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
        <div className="animate-fade-in space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Log Monitoring</h1>
                    <p className="text-dark-400 mt-1">
                        Real-time archive job monitoring
                        {autoRefresh && (
                            <span className="ml-2 inline-flex items-center gap-1 text-emerald-400">
                                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></span>
                                Live
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setAutoRefresh(!autoRefresh)}
                        className={`btn-secondary text-sm py-2 ${autoRefresh ? 'border-emerald-500/50 text-emerald-400' : ''}`}
                    >
                        {autoRefresh ? '⏸ Pause' : '▶ Auto-Refresh'}
                    </button>
                    <button onClick={fetchLogs} className="btn-secondary text-sm py-2">
                        🔄 Refresh
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex gap-2">
                {['', 'RUNNING', 'SUCCEEDED', 'FAILED', 'SUBMITTED'].map((status) => (
                    <button
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${statusFilter === status
                                ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/25'
                                : 'bg-dark-800 text-dark-400 hover:text-white hover:bg-dark-700'
                            }`}
                    >
                        {status || 'All'}
                    </button>
                ))}
            </div>

            {/* Logs Table */}
            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    {logs.length > 0 ? (
                        <table className="w-full">
                            <thead>
                                <tr className="bg-dark-800/50">
                                    <th className="table-header">Job ID</th>
                                    <th className="table-header">Database</th>
                                    <th className="table-header">Tables</th>
                                    <th className="table-header">Rows</th>
                                    <th className="table-header">Status</th>
                                    <th className="table-header">Validation</th>
                                    <th className="table-header">Start Time</th>
                                    <th className="table-header">End Time</th>
                                    <th className="table-header">Retention</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logs.map((log: any) => (
                                    <tr key={log.job_id} className="hover:bg-dark-800/30 transition-colors">
                                        <td className="table-cell">
                                            <span className="font-mono text-xs text-primary-400" title={log.job_id}>
                                                {log.job_id?.slice(0, 8)}...
                                            </span>
                                        </td>
                                        <td className="table-cell">
                                            <div>
                                                <span className="text-dark-200">{log.database_name}</span>
                                                <span className="block text-xs text-dark-600">{log.database_type}</span>
                                            </div>
                                        </td>
                                        <td className="table-cell text-xs">{log.table_names}</td>
                                        <td className="table-cell">{(log.row_count || 0).toLocaleString()}</td>
                                        <td className="table-cell">
                                            <span className={getStatusClass(log.archive_status)}>
                                                {log.archive_status}
                                            </span>
                                        </td>
                                        <td className="table-cell">
                                            <span className={getValidationClass(log.validation_status)}>
                                                {log.validation_status || '-'}
                                            </span>
                                        </td>
                                        <td className="table-cell text-xs text-dark-400">{log.start_time || '-'}</td>
                                        <td className="table-cell text-xs text-dark-400">{log.end_time || '-'}</td>
                                        <td className="table-cell text-xs text-dark-400">{log.retention_date || '-'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 text-dark-500">
                            <span className="text-5xl mb-4">📭</span>
                            <p className="text-lg font-medium">No logs found</p>
                            <p className="text-sm text-dark-600">
                                {statusFilter ? `No jobs with status: ${statusFilter}` : 'Start an archive job to see logs'}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Summary */}
            {logs.length > 0 && (
                <div className="flex gap-4 text-sm text-dark-500">
                    <span>Total: {logs.length}</span>
                    <span>•</span>
                    <span>Running: {logs.filter((l: any) => l.archive_status === 'RUNNING').length}</span>
                    <span>•</span>
                    <span>Success: {logs.filter((l: any) => l.archive_status === 'SUCCEEDED').length}</span>
                    <span>•</span>
                    <span>Failed: {logs.filter((l: any) => l.archive_status === 'FAILED').length}</span>
                </div>
            )}
        </div>
    );
};

export default Logs;
