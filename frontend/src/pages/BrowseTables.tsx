import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getConnections, browseTables } from '../services/api';

const BrowseTables: React.FC = () => {
    const navigate = useNavigate();
    const [connections, setConnections] = useState<any[]>([]);
    const [selectedConnection, setSelectedConnection] = useState('');
    const [tables, setTables] = useState<any[]>([]);
    const [selectedTables, setSelectedTables] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [fetchingTables, setFetchingTables] = useState(false);
    const [connectionDetails, setConnectionDetails] = useState<any>(null);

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

    const handleFetchTables = async () => {
        if (!selectedConnection) return;
        setFetchingTables(true);
        setTables([]);
        setSelectedTables([]);
        try {
            const response = await browseTables(selectedConnection);
            setTables(response.data?.tables || []);
            setConnectionDetails({
                database_type: response.data?.database_type,
                database_name: response.data?.database_name,
            });
        } catch (err: any) {
            console.error('Error fetching tables:', err);
        } finally {
            setFetchingTables(false);
        }
    };

    const toggleTable = (tableName: string) => {
        setSelectedTables((prev) =>
            prev.includes(tableName) ? prev.filter((t) => t !== tableName) : [...prev, tableName]
        );
    };

    const toggleAll = () => {
        if (selectedTables.length === tables.length) {
            setSelectedTables([]);
        } else {
            setSelectedTables(tables.map((t) => t.table_name));
        }
    };

    const handleArchiveSelected = () => {
        // Navigate to archive page with pre-selected data
        navigate('/archive', {
            state: {
                connection_id: selectedConnection,
                table_names: selectedTables,
                connection_details: connectionDetails,
            },
        });
    };

    return (
        <div className="animate-fade-in space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-white">Browse Tables</h1>
                <p className="text-dark-400 mt-1">Select a connection and explore tables</p>
            </div>

            {/* Connection Selector */}
            <div className="glass-card p-6">
                <div className="flex items-end gap-4">
                    <div className="flex-1">
                        <label className="label-text">Select Database Connection</label>
                        <select
                            id="browse-connection-select"
                            value={selectedConnection}
                            onChange={(e) => setSelectedConnection(e.target.value)}
                            className="select-field"
                        >
                            <option value="">-- Select a connection --</option>
                            {connections.map((conn: any) => (
                                <option key={conn.connection_id} value={conn.connection_id}>
                                    {conn.connection_name} ({conn.database_type} - {conn.database_name})
                                </option>
                            ))}
                        </select>
                    </div>
                    <button
                        id="fetch-tables-btn"
                        onClick={handleFetchTables}
                        disabled={!selectedConnection || fetchingTables}
                        className="btn-primary flex items-center gap-2"
                    >
                        {fetchingTables ? (
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                        ) : (
                            '🔍'
                        )}
                        {fetchingTables ? 'Fetching...' : 'Fetch Tables'}
                    </button>
                </div>
            </div>

            {/* Tables List */}
            {tables.length > 0 && (
                <div className="glass-card">
                    <div className="px-6 py-4 border-b border-dark-700/50 flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-semibold text-white">
                                Tables in {connectionDetails?.database_name}
                            </h2>
                            <p className="text-sm text-dark-500">
                                {selectedTables.length} of {tables.length} selected
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <button onClick={toggleAll} className="btn-secondary text-sm py-2 px-3">
                                {selectedTables.length === tables.length ? 'Deselect All' : 'Select All'}
                            </button>
                            {selectedTables.length > 0 && (
                                <button
                                    id="archive-selected-btn"
                                    onClick={handleArchiveSelected}
                                    className="btn-primary text-sm py-2 px-3 flex items-center gap-2"
                                >
                                    📦 Archive Selected ({selectedTables.length})
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-dark-800/50">
                                    <th className="table-header w-12"></th>
                                    <th className="table-header">Table Name</th>
                                    <th className="table-header">Rows</th>
                                    <th className="table-header">Columns</th>
                                    <th className="table-header">Schema</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tables.map((table: any) => (
                                    <tr
                                        key={table.table_name}
                                        className={`hover:bg-dark-800/30 transition-colors cursor-pointer ${selectedTables.includes(table.table_name) ? 'bg-primary-500/5' : ''
                                            }`}
                                        onClick={() => toggleTable(table.table_name)}
                                    >
                                        <td className="table-cell">
                                            <input
                                                type="checkbox"
                                                checked={selectedTables.includes(table.table_name)}
                                                onChange={() => toggleTable(table.table_name)}
                                                className="w-4 h-4 text-primary-600 bg-dark-900 border-dark-600 rounded focus:ring-primary-500"
                                            />
                                        </td>
                                        <td className="table-cell font-medium text-white">{table.table_name}</td>
                                        <td className="table-cell">{(table.row_count || 0).toLocaleString()}</td>
                                        <td className="table-cell">{table.column_count}</td>
                                        <td className="table-cell">
                                            <details className="cursor-pointer">
                                                <summary className="text-primary-400 text-xs hover:text-primary-300">
                                                    View Schema ({table.schema?.length || 0} cols)
                                                </summary>
                                                <div className="mt-2 bg-dark-900/80 rounded-lg p-3 text-xs space-y-1 max-h-48 overflow-y-auto">
                                                    {table.schema?.map((col: any, i: number) => (
                                                        <div key={i} className="flex items-center gap-2">
                                                            <span className="text-dark-200 font-mono">{col.column_name}</span>
                                                            <span className="text-dark-500">{col.data_type}</span>
                                                            {col.is_key === 'PRI' && (
                                                                <span className="text-amber-400 text-[10px] font-bold">PK</span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </details>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BrowseTables;
