import {
  AlertTriangle,
  Bell,
  Building2,
  CloudRain,
  Compass,
  Database,
  FileText,
  FlaskConical,
  Map as MapIcon,
  Menu,
  Mountain,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  RefreshCw,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { NavPageId } from '../shared/types.ts';

export type OperationalRegionFilter = 'all' | 'chennai' | 'nilgiris';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: typeof Radar;
}

export const RESQ_NAV_ITEMS: NavItem[] = [
  { id: 'mission-control', label: 'Mission Control', icon: Radar },
  { id: 'geospatial-map', label: 'Live Geospatial Map', icon: MapIcon },
  { id: 'flood-intelligence', label: 'Flood Intelligence', icon: CloudRain },
  { id: 'landslide-intelligence', label: 'Landslide Intelligence', icon: Mountain },
  { id: 'infrastructure', label: 'Infrastructure Impact', icon: Building2 },
  { id: 'scenario-lab', label: 'Scenario Lab', icon: FlaskConical },
  { id: 'evidence-vault', label: 'Evidence Vault', icon: Database },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export interface HeaderAlertItem {
  id: string;
  severity: 'critical' | 'warning' | 'normal';
  title: string;
  detail: string;
  targetPage: NavPageId;
}

interface LayoutProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  selectedRegion: OperationalRegionFilter;
  onChangeRegion: (region: OperationalRegionFilter) => void;
  isRefreshing: boolean;
  onRefreshAll: () => void;
  observationTimestamp: string;
  syncStatusLabel: string;
  alerts: HeaderAlertItem[];
  geminiConfigured: boolean;
  children: ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  selectedRegion,
  onChangeRegion,
  isRefreshing,
  onRefreshAll,
  observationTimestamp,
  syncStatusLabel,
  alerts,
  geminiConfigured,
  children,
}: LayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const currentNav = RESQ_NAV_ITEMS.find((n) => n.id === activePage) ?? RESQ_NAV_ITEMS[0];
  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;

  const renderNavList = (isMobile = false) => (
    <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Primary Navigation">
      {RESQ_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.id === activePage;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNavigate(item.id);
              if (isMobile) setMobileOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left text-[13px] transition-colors ${
              active
                ? 'bg-[#18263A] text-[#22D3EE] font-semibold border border-[#22D3EE]/35'
                : 'text-slate-300 hover:bg-[#18263A]/60 hover:text-[#E8EEF5] border border-transparent'
            }`}
            aria-current={active ? 'page' : undefined}
            title={collapsed && !isMobile ? item.label : undefined}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#22D3EE]' : 'text-slate-400'}`} />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#0B1220] text-[#E8EEF5]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#111C2D] border-r border-[#20324B] transition-all duration-200 no-print ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#20324B]">
          {!collapsed && (
            <button
              type="button"
              onClick={() => onNavigate('mission-control')}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <div className="w-7 h-7 rounded bg-[#18263A] border border-[#22D3EE]/40 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-[#22D3EE]" />
              </div>
              <span className="font-display font-bold text-sm tracking-tight text-[#E8EEF5] truncate">
                RESQ ProofLoop
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded hover:bg-[#18263A] text-slate-400 hover:text-[#22D3EE] transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderNavList(false)}

        {!collapsed && (
          <div className="p-3.5 border-t border-[#20324B] text-[11px] text-slate-400 space-y-1">
            <div className="font-semibold text-[#E8EEF5]">Tamil Nadu Operations</div>
            <div>Chennai Floods · Nilgiris Slides</div>
            <div className="pt-1 font-mono text-[10px]">
              AI Agents:{' '}
              <span className={geminiConfigured ? 'text-[#36C99A]' : 'text-[#F5A623]'}>
                {geminiConfigured ? 'Gemini Ready' : 'Deterministic'}
              </span>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 lg:hidden flex no-print"
        >
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#111C2D] border-r border-[#20324B] flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#20324B]">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#22D3EE]" />
                <span className="font-display font-bold text-sm text-[#E8EEF5]">RESQ ProofLoop</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavList(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Operational Top Bar */}
        <header className="h-14 bg-[#111C2D] border-b border-[#20324B] px-4 lg:px-5 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          {/* Left: Workspace & Selected Geographical Region */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1 rounded text-slate-300 hover:bg-[#18263A]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-display font-bold text-sm text-[#E8EEF5] truncate">
                {currentNav.label}
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <select
                value={selectedRegion}
                onChange={(e) => onChangeRegion(e.target.value as OperationalRegionFilter)}
                aria-label="Selected operational geographical region"
                className="hidden sm:block bg-[#18263A] border border-[#273B59] rounded px-2.5 py-1 text-xs text-[#E8EEF5] focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="all">Tamil Nadu · Chennai &amp; Nilgiris</option>
                <option value="chennai">Chennai Urban Flood Basin</option>
                <option value="nilgiris">The Nilgiris Escarpment</option>
              </select>
            </div>
          </div>

          {/* Right: Sync Status, Observation Timestamp, Notification Centre, User Profile */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-300">
              <span className={isRefreshing ? 'text-[#F5A623]' : 'text-[#36C99A]'}>
                {isRefreshing ? 'Syncing' : syncStatusLabel}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400" title="Latest telemetry observation timestamp">
                Obs: {observationTimestamp}
              </span>
            </div>

            <button
              type="button"
              onClick={onRefreshAll}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-medium text-[#22D3EE] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              title="Synchronize live telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            {/* Functional Notification Centre */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-slate-300 hover:text-[#E8EEF5]"
                aria-label="Notification centre"
                aria-expanded={notifOpen}
                aria-haspopup="menu"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono font-bold flex items-center justify-center ${
                      criticalCount > 0
                        ? 'bg-[#F05D5E] text-white'
                        : 'bg-[#22D3EE] text-[#0B1220]'
                    }`}
                  >
                    {alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#111C2D] border border-[#273B59] rounded-md shadow-2xl z-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#20324B] pb-2">
                    <span className="text-xs font-semibold text-[#E8EEF5]">
                      Operational Notifications ({alerts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('evidence-vault');
                        setNotifOpen(false);
                      }}
                      className="text-[11px] text-[#22D3EE] hover:underline"
                    >
                      Inspect Sources
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        All core feeds synchronized with no active threshold alerts.
                      </p>
                    ) : (
                      alerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            onNavigate(al.targetPage);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left p-2 rounded bg-[#18263A] hover:bg-[#1E304A] border border-[#23354F] space-y-0.5"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 ${
                                al.severity === 'critical'
                                  ? 'text-[#F05D5E]'
                                  : al.severity === 'warning'
                                    ? 'text-[#F5A623]'
                                    : 'text-[#36C99A]'
                              }`}
                            />
                            <span className="text-[#E8EEF5] truncate">{al.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400">{al.detail}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Functional User Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 px-2 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs text-[#E8EEF5]"
                aria-label="Analyst profile menu"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
              >
                <User className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span className="hidden md:inline font-medium whitespace-nowrap">Duty Analyst</span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#111C2D] border border-[#273B59] rounded-md shadow-2xl z-50 p-2 text-xs space-y-1">
                  <div className="px-2.5 py-2 border-b border-[#20324B]">
                    <div className="font-semibold text-[#E8EEF5]">Duty Analyst</div>
                    <div className="text-[11px] text-slate-400">Tamil Nadu Geospatial Ops</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('reports');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#18263A] text-slate-200"
                  >
                    Assessment Reports
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#18263A] text-slate-200"
                  >
                    Workspace Settings
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-5 max-w-[1600px] w-full mx-auto space-y-4">
          {children}
        </main>
      </div>
    </div>
  );
}
