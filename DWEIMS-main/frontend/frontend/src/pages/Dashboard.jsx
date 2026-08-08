import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { Archive, AlertTriangle, ShieldCheck, Wrench, Crosshair, Target, RefreshCw, Send } from 'lucide-react';
import DashboardCard from '../components/DashboardCard';
import Button from '../components/Button';
import { useToast } from '../components/Toast';
import { io } from 'socket.io-client';

export default function Dashboard() {
    const [metrics, setMetrics] = useState({ total: 0, available: 0, issued: 0, repair: 0, overdue: 0 });
    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const { addToast } = useToast();
    // Stable ref so socket listener always calls the latest fetch without needing to re-subscribe
    const fetchRef = useRef(null);

    const fetchDashboardData = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const [metricsData, alertsData] = await Promise.all([
                api.getMetrics(),
                api.getAlerts()
            ]);
            setMetrics(metricsData);
            setAlerts(alertsData);
        } catch (err) {
            console.error(err);
            setError(err.message || 'Failed to establish connection. Protocol sync disrupted.');
            addToast(`Network Error: ${err.message || 'Failed to sync command dashboard.'}`, 'error');
        } finally {
            if (showLoader) setLoading(false);
        }
    }, [addToast]);

    // Keep ref in sync with latest fetch function
    useEffect(() => { fetchRef.current = fetchDashboardData; }, [fetchDashboardData]);

    useEffect(() => {
        // Initial load with spinner
        fetchDashboardData(true);

        // Create socket once — never recreate it
        const socket = io('http://localhost:5001', {
            transports: ['websocket'],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
        });

        socket.on('connect', () => console.log('Socket connected:', socket.id));
        socket.on('disconnect', (reason) => console.log('Socket disconnected:', reason));

        // On inventory change: silent refresh (no loading spinner flicker)
        socket.on('inventoryUpdate', () => {
            fetchRef.current?.(false);
        });

        return () => { socket.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Empty deps — mount once, socket lives for component lifetime

    const cards = [
        { title: 'Remaining Assets', value: metrics.available, icon: ShieldCheck, color: 'success' },
        { title: 'Assets Taken', value: metrics.issued, icon: Send, color: 'info' },
        { title: 'In Maintenance', value: metrics.repair, icon: Wrench, color: 'warning' },
        { title: 'Red Flags', value: metrics.overdue, icon: AlertTriangle, color: 'danger' },
    ];

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] space-y-6 fade-in">
                <AlertTriangle className="h-16 w-16 text-danger drop-shadow-[0_0_15px_var(--color-danger)] animate-pulse" />
                <h2 className="text-2xl font-display font-bold text-text uppercase tracking-widest">{error}</h2>
                <Button variant="secondary" onClick={fetchDashboardData}>
                    <RefreshCw className="h-5 w-5" /> RETRY CONNECTION
                </Button>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="space-y-8 animate-pulse text-primary">
                <div className="h-16 w-1/3 bg-surface rounded-lg border border-border/50"></div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {[1,2,3,4].map(i => (
                        <div key={i} className="h-40 glass-panel rounded-xl opacity-50 p-6 flex flex-col justify-between border border-border/30">
                            <div className="flex justify-between">
                                <div className="space-y-3">
                                    <div className="h-3 w-16 bg-white/20 rounded"></div>
                                    <div className="h-8 w-12 bg-white/30 rounded"></div>
                                </div>
                                <div className="h-10 w-10 bg-white/10 rounded-lg"></div>
                            </div>
                            <div className="h-6 w-full bg-white/5 rounded mt-4"></div>
                        </div>
                    ))}
                </div>
                <div className="h-96 glass-panel rounded-xl opacity-50 border border-border/30"></div>
            </div>
        );
    }

    const getSeverity = (alert) => {
        if (alert.alert_type === 'Low Stock' || alert.alert_type === 'Maintenance') {
            return { label: alert.alert_type.toUpperCase(), color: 'warning' };
        }
        const daysOverdue = Math.floor((new Date() - new Date(alert.expected_return)) / (1000 * 60 * 60 * 24));
        if (daysOverdue > 7) return { label: 'CRITICAL', color: 'danger' };
        if (daysOverdue > 2) return { label: 'MEDIUM', color: 'warning' };
        return { label: 'LOW', color: 'primary' };
    };

    return (
        <div className="space-y-8 fade-in pb-12">
            <div className="flex justify-between items-end border-b border-border pb-4 stagger-1">
                <div>
                    <h1 className="text-4xl font-display font-bold tracking-widest text-text drop-shadow-[0_0_10px_var(--color-primary-dim)] flex items-center gap-4">
                        <Crosshair className="h-10 w-10 text-primary drop-shadow-[0_0_8px_var(--color-primary)]" />
                        TACTICAL OVERVIEW
                    </h1>
                    <p className="text-primary/70 mt-2 font-mono tracking-wide text-sm opacity-80">Live asset metrics & intelligence reports.</p>
                </div>
                <Button variant="secondary" onClick={() => fetchDashboardData(true)} className="!py-2 !px-4 text-xs" title="Force Protocol Refresh">
                    <RefreshCw className="h-4 w-4 text-primary" /> SYNC
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {cards.map((c, i) => (
                    <DashboardCard 
                        key={i} 
                        delayIndex={i}
                        title={c.title} 
                        value={c.value} 
                        icon={c.icon} 
                        color={c.color} 
                    />
                ))}
            </div>

            <div className="glass-card rounded-xl border border-danger/30 overflow-hidden relative group stagger-3">
                <div className="absolute top-0 left-0 w-full h-[1px] bg-danger/50 shadow-[0_0_12px_rgba(255,42,42,1)] opacity-0 group-hover:opacity-100 transition-opacity animate-[scan-line_4s_linear_infinite]"></div>
                
                <div className="p-6 border-b border-border/50 flex items-center justify-between bg-black/40">
                    <h2 className="text-lg font-display font-bold flex items-center gap-3 text-text drop-shadow-[0_0_5px_rgba(255,255,255,0.3)]">
                        <Target className="h-6 w-6 text-danger drop-shadow-[0_0_8px_var(--color-danger)]" />
                        ACTIVE PRIORITY ALERTS
                    </h2>
                    <span className="text-xs px-3 py-1.5 bg-danger-dim text-danger border border-danger/40 rounded-md font-mono font-bold flex items-center gap-2 shadow-[0_0_10px_var(--color-danger-dim)]">
                        <span className="h-2.5 w-2.5 rounded-full bg-danger animate-pulse shadow-[0_0_8px_var(--color-danger)]"></span>
                        {alerts.length} THREATS
                    </span>
                </div>
                
                {alerts.length === 0 ? (
                    <div className="p-20 text-center flex flex-col items-center justify-center gap-5">
                        <div className="h-20 w-20 rounded-full bg-success-dim flex items-center justify-center border border-success/30 shadow-[0_0_30px_var(--color-success-dim)]">
                            <ShieldCheck className="h-10 w-10 text-success drop-shadow-[0_0_8px_var(--color-success)]" />
                        </div>
                        <div>
                            <p className="text-text font-display font-bold text-lg tracking-wider">SECURE</p>
                            <p className="text-success/80 font-mono tracking-widest text-sm mt-1">No active anomalies. All defense assets secured.</p>
                        </div>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left font-sans">
                            <thead className="text-xs text-text-muted font-mono uppercase bg-black/30 border-b border-border/50 tracking-wider">
                                <tr>
                                    <th className="px-6 py-4">Identification</th>
                                    <th className="px-6 py-4">Asset Detail</th>
                                    <th className="px-6 py-4">Location / Unit</th>
                                    <th className="px-6 py-4 text-center">Reference</th>
                                    <th className="px-6 py-4 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {alerts.map((alert) => {
                                    const severity = getSeverity(alert);
                                    return (
                                    <tr key={`${alert.alert_type}-${alert.id}`} className={`border-b border-border/30 hover:bg-[var(--color-${severity.color}-dim)] transition-colors group cursor-default`}>
                                        <td className={`px-6 py-5 font-mono font-bold text-${severity.color} group-hover:drop-shadow-[0_0_4px_var(--color-${severity.color})]`}>
                                            {alert.serial_number}
                                        </td>
                                        <td className="px-6 py-5 text-text font-medium group-hover:text-white transition-colors">
                                            {alert.name} 
                                            <span className="text-text-muted block text-xs mt-1.5 font-mono tracking-widest">{alert.type}</span>
                                        </td>
                                        <td className="px-6 py-5 font-medium text-text-muted group-hover:text-text">{alert.officer_name}</td>
                                        <td className="px-6 py-5 text-center font-mono font-bold text-sm">
                                            {alert.alert_type === 'Low Stock' && <span className="text-warning">Stock: {alert.quantity}</span>}
                                            {alert.alert_type === 'Overdue' && <span className="text-danger">Qty issued: {alert.quantity}</span>}
                                            {alert.alert_type === 'Maintenance' && <span className="text-primary">Under Repair</span>}
                                        </td>
                                        <td className="px-6 py-5 text-right flex items-center justify-end gap-3">
                                            {alert.alert_type === 'Overdue' ? (
                                                <span className="text-xs text-text-muted font-mono whitespace-nowrap">Overdue: {new Date(alert.expected_return).toLocaleDateString()}</span>
                                            ) : alert.alert_type === 'Maintenance' && alert.expected_return ? (
                                                <span className="text-xs text-text-muted font-mono whitespace-nowrap">Since: {new Date(alert.expected_return).toLocaleDateString()}</span>
                                            ) : null}
                                            <span className={`px-3 py-1 bg-${severity.color}/10 text-${severity.color} border border-${severity.color}/30 rounded-sm text-[10px] font-mono font-bold tracking-widest uppercase shadow-[0_0_8px_var(--color-${severity.color}-dim)]`}>
                                                {severity.label}
                                            </span>
                                        </td>
                                    </tr>
                                )})}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
