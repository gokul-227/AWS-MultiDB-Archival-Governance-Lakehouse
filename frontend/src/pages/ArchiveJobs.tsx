import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getConnections, startArchive } from '../services/api';

const ArchiveJobs: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [connections, setConnections] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Pre-filled from Browse Tables page
    const preSelected = location.state || {};

    const [form, setForm] = useState({
        connection_id: preSelected.connection_id || '',
        table_names: preSelected.table_names?.join(', ') || '',
        retention_days: 365,
        retention_date: '',
        archive_reason: '',
        legal_hold: false,
    });

    useEffect(() => {
        fetchConnections();
    }, []);

    const fetchConnections = async () => {
        setLoading(true);
        try {
            const response = await getConnections();
            setConnections(response.data?.connections || []);
        } catch (err) {
            console.error('Error:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        setSuccess(null);

        try {
            const tableNames = form.table_names.split(',').map((t: string) => t.trim()).filter(Boolean);
            if (tableNames.length === 0) {
                setError('Please specify at least one table name');
                setSubmitting(false);
                return;
            }

            const response = await startArchive({
                connection_id: form.connection_id,
                table_names: tableNames,
                retention_days: form.retention_days,
                retention_date: form.retention_date || undefined,
                archive_reason: form.archive_reason,
                legal_hold: form.legal_hold,
            });

            setSuccess(`Archive job started! Job ID: ${response.data?.job_id}`);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Failed to start archive job');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="animate-fade-in space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-white">Archive Jobs</h1>
                <p className="text-dark-400 mt-1">Start a new data archival workflow</p>
            </div>

            <div className="glass-card p-6">
                <h2 className="text-lg font-semibold text-white mb-6">Archive Configuration</h2>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div>
                            <label className="label-text">Database Connection</label>
                            <select
                                id="archive-connection"
                                value={form.connection_id}
                                onChange={(e) => setForm({ ...form, connection_id: e.target.value })}
                                className="select-field"
                                required
                            >
                                <option value="">-- Select a connection --</option>
                                {connections.map((conn: any) => (
                                    <option key={conn.connection_id} value={conn.connection_id}>
                                        {conn.connection_name} ({conn.database_type})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="label-text">Table Names (comma-separated)</label>
                            <input
                                id="archive-tables"
                                type="text"
                                value={form.table_names}
                                onChange={(e) => setForm({ ...form, table_names: e.target.value })}
                                className="input-field"
                                placeholder="users, orders, products"
                                required
                            />
                        </div>

                        <div>
                            <label className="label-text">Retention Period (days)</label>
                            <input
                                id="archive-retention-days"
                                type="number"
                                value={form.retention_days}
                                onChange={(e) => setForm({ ...form, retention_days: parseInt(e.target.value) })}
                                className="input-field"
                                min={1}
                            />
                        </div>

                        <div>
                            <label className="label-text">Retention Date (optional override)</label>
                            <input
                                id="archive-retention-date"
                                type="date"
                                value={form.retention_date}
                                onChange={(e) => setForm({ ...form, retention_date: e.target.value })}
                                className="input-field"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label className="label-text">Archive Reason</label>
                            <textarea
                                id="archive-reason"
                                value={form.archive_reason}
                                onChange={(e) => setForm({ ...form, archive_reason: e.target.value })}
                                className="input-field resize-none h-24"
                                placeholder="Reason for archiving this data (e.g., compliance, cost reduction, data lifecycle)"
                            />
                        </div>

                        <div className="flex items-center gap-3">
                            <input
                                id="archive-legal-hold"
                                type="checkbox"
                                checked={form.legal_hold}
                                onChange={(e) => setForm({ ...form, legal_hold: e.target.checked })}
                                className="w-4 h-4 text-primary-600 bg-dark-900 border-dark-600 rounded focus:ring-primary-500"
                            />
                            <div>
                                <label htmlFor="archive-legal-hold" className="text-sm font-medium text-dark-200">
                                    Legal Hold
                                </label>
                                <p className="text-xs text-dark-500">Data will not be deleted even after retention expires</p>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                            ✗ {error}
                        </div>
                    )}

                    {success && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm">
                            ✓ {success}
                            <button
                                onClick={() => navigate('/logs')}
                                className="ml-3 underline hover:text-emerald-300"
                            >
                                View Logs →
                            </button>
                        </div>
                    )}

                    <div className="flex gap-3">
                        <button
                            id="start-archive-btn"
                            type="submit"
                            disabled={submitting}
                            className="btn-primary flex items-center gap-2"
                        >
                            {submitting ? (
                                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                            ) : (
                                '🚀'
                            )}
                            {submitting ? 'Starting Archive...' : 'Start Archive Job'}
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/tables')}
                            className="btn-secondary"
                        >
                            Browse Tables First
                        </button>
                    </div>
                </form>
            </div>

            {/* Pipeline Info */}
            <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Archival Pipeline</h3>
                <div className="flex items-center gap-4 overflow-x-auto pb-2">
                    {[
                        { step: '1', label: 'Extract Data', icon: '📤', desc: 'Glue PySpark Job' },
                        { step: '2', label: 'Write to S3', icon: '☁️', desc: 'Data Lake Storage' },
                        { step: '3', label: 'Create Iceberg', icon: '❄️', desc: 'Athena Table' },
                        { step: '4', label: 'Validate', icon: '✅', desc: 'Row/Schema/Checksum' },
                        { step: '5', label: 'Update Logs', icon: '📝', desc: 'DynamoDB' },
                        { step: '6', label: 'Notify', icon: '📧', desc: 'SNS Email' },
                    ].map((item, i) => (
                        <React.Fragment key={item.step}>
                            <div className="flex flex-col items-center min-w-[100px] text-center">
                                <div className="w-12 h-12 bg-primary-500/20 rounded-xl flex items-center justify-center text-2xl mb-2">
                                    {item.icon}
                                </div>
                                <span className="text-sm font-medium text-white">{item.label}</span>
                                <span className="text-xs text-dark-500">{item.desc}</span>
                            </div>
                            {i < 5 && <span className="text-dark-600 text-xl flex-shrink-0">→</span>}
                        </React.Fragment>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default ArchiveJobs;
