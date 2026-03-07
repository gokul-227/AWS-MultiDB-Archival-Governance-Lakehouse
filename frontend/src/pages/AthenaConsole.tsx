import React, { useState, useRef } from 'react';
import { runAthenaQuery } from '../services/api';

const SAMPLE_QUERIES = [
    'SELECT * FROM archivelake_dev_db.my_table LIMIT 10;',
    'SHOW TABLES IN archivelake_dev_db;',
    'SELECT COUNT(*) as total_rows FROM archivelake_dev_db.my_table;',
];

const AthenaConsole: React.FC = () => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const handleRunQuery = async () => {
        if (!query.trim()) return;
        setLoading(true);
        setError(null);
        setResults(null);

        try {
            const response = await runAthenaQuery(query);
            setResults(response.data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Query execution failed');
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            handleRunQuery();
        }
        // Tab support
        if (e.key === 'Tab') {
            e.preventDefault();
            const textarea = textareaRef.current;
            if (textarea) {
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                setQuery(query.substring(0, start) + '  ' + query.substring(end));
                setTimeout(() => {
                    textarea.selectionStart = textarea.selectionEnd = start + 2;
                }, 0);
            }
        }
    };

    const downloadCSV = () => {
        if (!results?.rows || results.rows.length === 0) return;

        const columns = results.columns || Object.keys(results.rows[0]);
        const csvContent = [
            columns.join(','),
            ...results.rows.map((row: any) =>
                columns.map((col: string) => {
                    const val = String(row[col] || '');
                    return val.includes(',') ? `"${val}"` : val;
                }).join(',')
            ),
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `athena_results_${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="animate-fade-in space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-white">Athena Query Console</h1>
                <p className="text-dark-400 mt-1">Query your archived data using SQL</p>
            </div>

            {/* SQL Editor */}
            <div className="glass-card overflow-hidden">
                <div className="px-4 py-3 border-b border-dark-700/50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-dark-300">SQL Editor</span>
                        <span className="text-xs text-dark-600">⌘ + Enter to run</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <select
                            onChange={(e) => setQuery(e.target.value)}
                            className="bg-dark-800 text-dark-400 text-xs rounded-lg px-3 py-1.5 border border-dark-700 focus:outline-none"
                            defaultValue=""
                        >
                            <option value="" disabled>Sample queries...</option>
                            {SAMPLE_QUERIES.map((q, i) => (
                                <option key={i} value={q}>{q.slice(0, 50)}...</option>
                            ))}
                        </select>
                    </div>
                </div>
                <textarea
                    ref={textareaRef}
                    id="athena-query-editor"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="w-full bg-dark-900 text-dark-100 font-mono text-sm p-4 resize-none focus:outline-none min-h-[160px]"
                    placeholder="SELECT * FROM archivelake_dev_db.my_table LIMIT 10;"
                    spellCheck="false"
                />
                <div className="px-4 py-3 border-t border-dark-700/50 flex items-center gap-3">
                    <button
                        id="run-query-btn"
                        onClick={handleRunQuery}
                        disabled={loading || !query.trim()}
                        className="btn-primary flex items-center gap-2"
                    >
                        {loading ? (
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                        ) : (
                            '▶'
                        )}
                        {loading ? 'Running...' : 'Run Query'}
                    </button>
                    <button
                        onClick={() => setQuery('')}
                        className="btn-secondary text-sm py-2"
                    >
                        Clear
                    </button>
                </div>
            </div>

            {/* Error */}
            {error && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                    ✗ {error}
                </div>
            )}

            {/* Results */}
            {results && results.success && (
                <div className="glass-card overflow-hidden">
                    <div className="px-4 py-3 border-b border-dark-700/50 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <span className="text-sm font-medium text-dark-300">Results</span>
                            <span className="text-xs text-dark-500">{results.row_count} rows</span>
                        </div>
                        <button
                            id="download-csv-btn"
                            onClick={downloadCSV}
                            className="btn-secondary text-sm py-1.5 px-3 flex items-center gap-1"
                        >
                            📥 Download CSV
                        </button>
                    </div>
                    <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                        {results.rows && results.rows.length > 0 ? (
                            <table className="w-full">
                                <thead className="sticky top-0 bg-dark-800 z-10">
                                    <tr>
                                        {results.columns?.map((col: string) => (
                                            <th key={col} className="table-header whitespace-nowrap">{col}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {results.rows.map((row: any, i: number) => (
                                        <tr key={i} className="hover:bg-dark-800/30 transition-colors">
                                            {results.columns?.map((col: string) => (
                                                <td key={col} className="table-cell font-mono text-xs whitespace-nowrap">
                                                    {row[col] ?? <span className="text-dark-600">NULL</span>}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <div className="flex items-center justify-center py-8 text-dark-500">
                                <span>Query executed successfully. No rows returned.</span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default AthenaConsole;
