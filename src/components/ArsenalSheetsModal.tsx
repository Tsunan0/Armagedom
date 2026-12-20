import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Unlink,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  downloadCatalogTabCsv,
  downloadFullCatalogJson,
  EXPORT_CATALOG_CONFIGS,
  ExportCatalogKind,
  getTotalArsenalEntries,
} from '../game/arsenalExport';
import {
  clearCachedAccessToken,
  clearLinkedCatalogSheet,
  createArsenalSpreadsheet,
  DriveSpreadsheetItem,
  extractSpreadsheetId,
  getCachedAccessToken,
  GoogleWorkspaceAuthError,
  initGoogleAuth,
  LinkedArsenalSheet,
  listRecentSpreadsheets,
  loadLinkedCatalogSheet,
  saveLinkedCatalogSheet,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  syncArsenalSpreadsheet,
} from '../services/googleSheetsService';

interface ArsenalSheetsModalProps {
  initialCatalog?: ExportCatalogKind;
  onClose: () => void;
}

const CATALOG_ORDER: ExportCatalogKind[] = ['arsenal', 'classes', 'monsters'];

function formatSyncTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const ArsenalSheetsModal: React.FC<ArsenalSheetsModalProps> = ({
  initialCatalog = 'arsenal',
  onClose,
}) => {
  const [catalogKind, setCatalogKind] = useState<ExportCatalogKind>(initialCatalog);
  const catalogMeta = EXPORT_CATALOG_CONFIGS[catalogKind];

  const tabs = useMemo(() => catalogMeta.buildTabs(), [catalogMeta]);
  const totalEntries = useMemo(() => getTotalArsenalEntries(tabs), [tabs]);

  const [activeTabKey, setActiveTabKey] = useState<string>(() => tabs[0]?.key ?? '');
  const [searchQuery, setSearchQuery] = useState('');

  // Google Workspace auth state (access token is kept strictly in memory inside googleSheetsService)
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getCachedAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Google Sheets state (per-catalog linked sheet)
  const [newSheetTitle, setNewSheetTitle] = useState<string>(catalogMeta.defaultSheetTitle);
  const [linkedSheet, setLinkedSheet] = useState<LinkedArsenalSheet | null>(() =>
    loadLinkedCatalogSheet(initialCatalog),
  );
  const [recentSheets, setRecentSheets] = useState<DriveSpreadsheetItem[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [manualLinkInput, setManualLinkInput] = useState('');
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  // Operation state
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Mandatory explicit confirmation dialog before modifying/overwriting an existing Google Sheet
  const [pendingSyncTarget, setPendingSyncTarget] = useState<{
    spreadsheetId: string;
    title: string;
  } | null>(null);

  const handleSwitchCatalog = (nextKind: ExportCatalogKind) => {
    if (nextKind === catalogKind || busyLabel) return;
    const nextMeta = EXPORT_CATALOG_CONFIGS[nextKind];
    const nextTabs = nextMeta.buildTabs();
    setCatalogKind(nextKind);
    setActiveTabKey(nextTabs[0]?.key ?? '');
    setSearchQuery('');
    setNewSheetTitle(nextMeta.defaultSheetTitle);
    setLinkedSheet(loadLinkedCatalogSheet(nextKind));
    setPendingSyncTarget(null);
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const loadDriveSpreadsheets = async (token: string) => {
    setLoadingRecent(true);
    try {
      const files = await listRecentSpreadsheets(token);
      setRecentSheets(files);
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError && err.status === 401) {
        clearCachedAccessToken();
        setNeedsAuth(true);
      }
    } finally {
      setLoadingRecent(false);
    }
  };

  useEffect(() => {
    const unsub = initGoogleAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        void loadDriveSpreadsheets(token);
      },
      () => {
        setNeedsAuth(true);
      },
    );
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await signInWithGoogleWorkspace();
      setUser(res.user);
      setNeedsAuth(false);
      void loadDriveSpreadsheets(res.accessToken);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Falha ao conectar com a conta Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMessage(msg);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setPendingSyncTarget(null);
    await signOutGoogleWorkspace();
    setUser(null);
    setNeedsAuth(true);
    setRecentSheets([]);
  };

  const handleCreateNewSheet = async () => {
    const token = getCachedAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMessage('Conecte sua conta Google antes de criar a planilha.');
      return;
    }

    setBusyLabel('Iniciando criação da planilha...');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const outcome = await createArsenalSpreadsheet(
        token,
        newSheetTitle,
        tabs,
        (step) => setBusyLabel(step),
        catalogKind,
      );
      setLinkedSheet({
        spreadsheetId: outcome.spreadsheetId,
        title: outcome.title,
        url: outcome.url,
        lastSyncedAt: outcome.lastSyncedAt,
      });
      setStatusMessage(
        `Planilha "${outcome.title}" criada com ${tabs.length} abas e ${outcome.totalRows} registros.`,
      );
      void loadDriveSpreadsheets(token);
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError && err.status === 401) {
        setNeedsAuth(true);
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao criar a planilha no Google Sheets.',
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleRequestSync = () => {
    if (!linkedSheet) return;
    const token = getCachedAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMessage('Conecte sua conta Google antes de sincronizar a planilha.');
      return;
    }
    setErrorMessage(null);
    setPendingSyncTarget({
      spreadsheetId: linkedSheet.spreadsheetId,
      title: linkedSheet.title,
    });
  };

  const handleConfirmSync = async () => {
    if (!pendingSyncTarget) return;
    const target = pendingSyncTarget;
    setPendingSyncTarget(null);

    const token = getCachedAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMessage('Sua sessão expirou. Conecte novamente para sincronizar.');
      return;
    }

    setBusyLabel('Preparando sincronização...');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const outcome = await syncArsenalSpreadsheet(
        token,
        target.spreadsheetId,
        tabs,
        (step) => setBusyLabel(step),
        catalogKind,
      );
      setLinkedSheet({
        spreadsheetId: outcome.spreadsheetId,
        title: outcome.title,
        url: outcome.url,
        lastSyncedAt: outcome.lastSyncedAt,
      });
      const extraNote =
        outcome.createdTabsCount > 0
          ? ` (${outcome.createdTabsCount} aba(s) criada(s))`
          : '';
      setStatusMessage(
        `Planilha "${outcome.title}" atualizada com ${outcome.totalRows} registros em ${tabs.length} abas${extraNote}.`,
      );
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError && err.status === 401) {
        setNeedsAuth(true);
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao sincronizar a planilha no Google Sheets.',
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSelectExistingSheet = (file: DriveSpreadsheetItem) => {
    const next: LinkedArsenalSheet = {
      spreadsheetId: file.id,
      title: file.name,
      url: file.webViewLink || `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
      lastSyncedAt: file.modifiedTime ?? new Date().toISOString(),
    };
    saveLinkedCatalogSheet(next, catalogKind);
    setLinkedSheet(next);
    setShowLinkPicker(false);
    setStatusMessage(
      `Planilha "${file.name}" vinculada. Clique em Re-sincronizar para enviar os dados ${catalogMeta.syncNoun}.`,
    );
    setErrorMessage(null);
  };

  const handleLinkManualSheet = () => {
    const extracted = extractSpreadsheetId(manualLinkInput);
    if (!extracted) {
      setErrorMessage('Informe uma URL válida do Google Sheets ou um ID de planilha.');
      return;
    }
    const next: LinkedArsenalSheet = {
      spreadsheetId: extracted,
      title: `Planilha (${extracted.slice(0, 10)}...)`,
      url: `https://docs.google.com/spreadsheets/d/${extracted}/edit`,
      lastSyncedAt: new Date().toISOString(),
    };
    saveLinkedCatalogSheet(next, catalogKind);
    setLinkedSheet(next);
    setManualLinkInput('');
    setShowLinkPicker(false);
    setErrorMessage(null);
    setStatusMessage(
      `Planilha vinculada pelo ID. Clique em Re-sincronizar para enviar os dados ${catalogMeta.syncNoun}.`,
    );
  };

  const handleUnlinkSheet = () => {
    clearLinkedCatalogSheet(catalogKind);
    setLinkedSheet(null);
    setPendingSyncTarget(null);
    setStatusMessage(null);
  };

  const activeTab = useMemo(
    () => tabs.find((t) => t.key === activeTabKey) ?? tabs[0],
    [tabs, activeTabKey],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeTab.rows;
    return activeTab.rows.filter((row) =>
      row.some((cell) => String(cell).toLowerCase().includes(q)),
    );
  }, [activeTab, searchQuery]);

  const numericColSet = useMemo(
    () => new Set(activeTab.numericColumnIndices),
    [activeTab],
  );

  const handleExportCurrentCsv = () => {
    downloadCatalogTabCsv(catalogMeta.csvFilePrefix, activeTab);
    setStatusMessage(`Arquivo CSV da aba "${activeTab.title}" baixado.`);
    setErrorMessage(null);
  };

  const handleExportFullJson = () => {
    downloadFullCatalogJson(catalogMeta, tabs);
    setStatusMessage(
      `Arquivo JSON completo ${catalogMeta.syncNoun} (${totalEntries} registros) baixado.`,
    );
    setErrorMessage(null);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5">
      <div className="flex h-[90vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-[#4a3723] bg-[#120f0d] text-[#f4efe6] shadow-2xl">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#36281b] bg-[#18130f] px-5 py-3.5 shrink-0">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7f1e3]">
                {catalogMeta.modalTitle}
              </h2>
              <p className="text-xs text-[#b7ab98] font-mono tabular-nums">
                {totalEntries} registros ativos · {tabs.length} abas estruturadas · Fonte viva do jogo
              </p>
            </div>

            {/* Catalog Switcher */}
            <div className="flex items-center rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-0.5 text-xs">
              {CATALOG_ORDER.map((kind) => {
                const cfg = EXPORT_CATALOG_CONFIGS[kind];
                const isSelected = kind === catalogKind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => handleSwitchCatalog(kind)}
                    disabled={Boolean(busyLabel)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-[#c9beab] hover:bg-[#1e1712] hover:text-[#f7f1e3]'
                    }`}
                  >
                    {cfg.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!needsAuth && user ? (
              <div className="flex items-center gap-3 text-xs text-[#d6cbb8]">
                <span className="truncate max-w-[220px]" title={user.email ?? undefined}>
                  Google conectado ·{' '}
                  <strong className="text-[#f7f1e3]">{user.email ?? user.displayName}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  disabled={Boolean(busyLabel)}
                  className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#2c221a] disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#b7ab98]" />
                  Sair
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoggingIn}
                className="flex items-center gap-2.5 rounded-lg border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f1f1f] shadow-sm hover:bg-[#f8f9fa] active:bg-[#eeeeee] disabled:opacity-60 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {isLoggingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" />
                ) : (
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 48 48"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                )}
                <span>Sign in with Google</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={`Fechar ${catalogMeta.modalTitle}`}
              className="rounded-lg border border-[#4a3723] bg-[#211a14] p-2 text-[#d6cbb8] hover:bg-[#2c221a] hover:text-white transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Google Sheets Actions Bar */}
        <section className="border-b border-[#2e2217] bg-[#15110d] px-5 py-3.5 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Create new spreadsheet */}
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
              <label
                htmlFor="catalog-sheet-title"
                className="text-xs font-semibold text-[#c9beab] whitespace-nowrap"
              >
                Nova planilha:
              </label>
              <input
                id="catalog-sheet-title"
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                disabled={Boolean(busyLabel)}
                placeholder="Título da planilha no Google Sheets"
                className="flex-1 min-w-[200px] max-w-sm rounded-lg border border-[#3a2b1d] bg-[#0f0c0a] px-3 py-1.5 text-xs text-[#f7f1e3] placeholder:text-[#7c6f5c] focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreateNewSheet}
                disabled={needsAuth || Boolean(busyLabel)}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar Planilha no Google Sheets
              </button>
            </div>

            {/* Link / Re-sync existing spreadsheet */}
            <div className="flex flex-wrap items-center gap-2">
              {linkedSheet ? (
                <>
                  <a
                    href={linkedSheet.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/40 transition whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="max-w-[190px] truncate">{linkedSheet.title}</span>
                    <ExternalLink className="w-3 h-3 text-emerald-300" />
                  </a>

                  <button
                    type="button"
                    onClick={handleRequestSync}
                    disabled={needsAuth || Boolean(busyLabel)}
                    className="flex items-center gap-1.5 rounded-lg border border-amber-500/55 bg-amber-600/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-600/35 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-sincronizar Planilha
                  </button>

                  <button
                    type="button"
                    onClick={handleUnlinkSheet}
                    disabled={Boolean(busyLabel)}
                    title="Desvincular planilha atual"
                    className="rounded-lg border border-[#3a2b1d] bg-[#1d1712] p-1.5 text-[#b7ab98] hover:text-rose-300 hover:border-rose-500/40 transition cursor-pointer shrink-0"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <span className="text-xs text-[#9f917c]">
                  Nenhuma planilha vinculada ainda
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowLinkPicker((v) => !v);
                  const tok = getCachedAccessToken();
                  if (tok && recentSheets.length === 0) {
                    void loadDriveSpreadsheets(tok);
                  }
                }}
                disabled={Boolean(busyLabel)}
                className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5 text-amber-400" />
                {linkedSheet ? 'Trocar Planilha' : 'Vincular Existente'}
              </button>
            </div>
          </div>

          {linkedSheet && (
            <div className="text-[11px] text-[#9f917c] font-mono tabular-nums">
              Planilha vinculada: {linkedSheet.spreadsheetId} · Última sincronização:{' '}
              {formatSyncTimestamp(linkedSheet.lastSyncedAt)} · Abas extras (incluindo outros catálogos) são preservadas
            </div>
          )}

          {/* Optional picker for existing Google Drive spreadsheets or manual URL/ID */}
          {showLinkPicker && (
            <div className="border-t border-[#2e2217] pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={manualLinkInput}
                  onChange={(e) => setManualLinkInput(e.target.value)}
                  placeholder="Cole a URL do Google Sheets ou o ID da planilha..."
                  className="flex-1 min-w-[240px] rounded-lg border border-[#3a2b1d] bg-[#0f0c0a] px-3 py-1.5 text-xs text-[#f7f1e3] placeholder:text-[#7c6f5c] focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleLinkManualSheet}
                  className="rounded-lg border border-amber-500/50 bg-amber-600/20 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/35 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  Vincular por Link/ID
                </button>
                {!needsAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      const tok = getCachedAccessToken();
                      if (tok) void loadDriveSpreadsheets(tok);
                    }}
                    disabled={loadingRecent}
                    className="flex items-center gap-1.5 rounded-lg border border-[#3a2b1d] bg-[#1e1813] px-3 py-1.5 text-xs font-medium text-[#d6cbb8] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRecent ? 'animate-spin' : ''}`} />
                    Atualizar Drive
                  </button>
                )}
              </div>

              {!needsAuth && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[#b7ab98]">
                    Planilhas recentes no seu Google Drive:
                  </div>
                  {loadingRecent ? (
                    <div className="flex items-center gap-2 text-xs text-[#9f917c] py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      Carregando planilhas do Google Drive...
                    </div>
                  ) : recentSheets.length === 0 ? (
                    <div className="text-xs text-[#8b7d69]">
                      Nenhuma planilha encontrada recentemente no Drive. Você pode criar uma nova acima ou colar o link.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-32 overflow-y-auto tactical-scroll">
                      {recentSheets.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => handleSelectExistingSheet(file)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#33261a] bg-[#100d0a] px-2.5 py-1.5 text-left text-xs hover:border-amber-500/60 hover:bg-[#1a140f] transition cursor-pointer"
                        >
                          <span className="truncate font-medium text-[#f4efe6]">{file.name}</span>
                          {file.modifiedTime && (
                            <span className="font-mono text-[10px] text-[#8b7d69] tabular-nums shrink-0">
                              {new Date(file.modifiedTime).toLocaleDateString('pt-BR')}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Live feedback banners */}
          {busyLabel && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
              <span>{busyLabel}</span>
            </div>
          )}

          {statusMessage && !busyLabel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {statusMessage}
              </span>
              {linkedSheet && (
                <a
                  href={linkedSheet.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 font-bold text-emerald-100 underline hover:text-white whitespace-nowrap shrink-0"
                >
                  Abrir no Google Sheets
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                {errorMessage}
              </span>
              {needsAuth && (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="rounded border border-rose-400/50 bg-rose-900/40 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800/50 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reconectar Google
                </button>
              )}
            </div>
          )}
        </section>

        {/* Category Tabs, Local Download & Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2217] bg-[#120f0d] px-5 py-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {tabs.map((t) => {
              const active = t.key === activeTab.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTabKey(t.key)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-600 text-[#140e09]'
                      : 'text-[#c9beab] hover:bg-[#1e1712] hover:text-[#f7f1e3]'
                  }`}
                >
                  {t.shortTitle}{' '}
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    ({t.rows.length})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[260px]">
            <button
              type="button"
              onClick={handleExportCurrentCsv}
              title={`Baixar a aba "${activeTab.title}" em arquivo CSV (Excel / Sheets)`}
              className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-2.5 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              CSV (Aba)
            </button>

            <button
              type="button"
              onClick={handleExportFullJson}
              title={`Baixar todas as ${tabs.length} abas ${catalogMeta.syncNoun} em JSON`}
              className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-2.5 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              JSON (Tudo)
            </button>

            <div className="relative flex items-center min-w-[190px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 text-[#8b7d69] absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filtrar em ${activeTab.title}...`}
                className="w-full rounded-lg border border-[#3a2b1d] bg-[#18130f] pl-8 pr-7 py-1.5 text-xs text-[#f7f1e3] placeholder:text-[#7c6f5c] focus:border-amber-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 text-[#9f917c] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* High-Density Data Grid */}
        <div className="flex-1 overflow-auto tactical-scroll bg-[#100d0a]">
          {filteredRows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm font-semibold text-[#e7ded0]">
                Nenhum item encontrado em {activeTab.title} para &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="rounded-lg border border-[#4a3723] bg-[#1e1813] px-3.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#29211a] transition cursor-pointer"
              >
                Limpar busca
              </button>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#1c1510] border-b border-[#3a2b1d]">
                <tr>
                  {activeTab.headers.map((header, idx) => (
                    <th
                      key={header}
                      className={`px-3 py-2.5 text-[11px] font-bold text-[#e7ded0] whitespace-nowrap border-r border-[#2a2017] last:border-r-0 ${
                        numericColSet.has(idx) ? 'text-right' : 'text-left'
                      }`}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#231b14]">
                {filteredRows.map((row, rIdx) => (
                  <tr
                    key={`${activeTab.key}-${String(row[0])}-${rIdx}`}
                    className="hover:bg-[#1a140f] transition-colors"
                  >
                    {row.map((cell, cIdx) => {
                      const isNumeric = numericColSet.has(cIdx);
                      const isIdCol = cIdx === 0;
                      const isNameCol = cIdx === 1;
                      const isLastCol = cIdx === row.length - 1;
                      const textLen = String(cell).length;
                      const isLongText = !isNumeric && !isIdCol && !isNameCol && textLen > 48;
                      return (
                        <td
                          key={cIdx}
                          className={`px-3 py-2 align-middle border-r border-[#1e1711] last:border-r-0 ${
                            isNumeric
                              ? 'text-right font-mono tabular-nums text-amber-200 whitespace-nowrap'
                              : isIdCol
                                ? 'font-mono text-[11px] text-[#9f917c] whitespace-nowrap'
                                : isNameCol
                                  ? 'font-semibold text-[#f7f1e3] whitespace-nowrap'
                                  : isLastCol || isLongText
                                    ? 'text-[#c9beab] min-w-[260px] max-w-[460px]'
                                    : 'text-[#d6cbb8] whitespace-nowrap'
                          }`}
                        >
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Clean Footer Summary */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2e2217] bg-[#16120e] px-5 py-2.5 text-[11px] text-[#9f917c] shrink-0">
          <span className="font-mono tabular-nums">
            Exibindo {filteredRows.length} de {activeTab.rows.length} registros em {activeTab.title}
          </span>
          <span>{catalogMeta.footerDescription}</span>
        </footer>
      </div>

      {/* Mandatory Explicit Confirmation Modal for Overwriting/Re-Syncing an Existing Spreadsheet */}
      {pendingSyncTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-xl border border-amber-500/55 bg-[#16120e] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#36281b] pb-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                    Confirmar Re-sincronização no Google Sheets
                  </h3>
                  <p className="text-xs text-[#b7ab98] mt-0.5">
                    Esta ação sobrescreverá o conteúdo das {tabs.length} abas {catalogMeta.syncNoun} na planilha abaixo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingSyncTarget(null)}
                aria-label="Cancelar"
                className="rounded p-1 text-[#b7ab98] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-[#d6cbb8]">
              <div>
                <span className="text-[#9f917c]">Planilha alvo:</span>{' '}
                <strong className="text-[#f7f1e3]">{pendingSyncTarget.title}</strong>
              </div>
              <div className="font-mono text-[11px] text-[#9f917c] break-all">
                ID: {pendingSyncTarget.spreadsheetId}
              </div>

              <div className="border-t border-[#2e2217] pt-2.5 space-y-1">
                <div className="font-semibold text-amber-200">
                  Abas que serão atualizadas ({totalEntries} registros no total):
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[#c9beab]">
                  {tabs.map((t) => (
                    <div key={t.key} className="flex items-center justify-between">
                      <span>{t.title}</span>
                      <span className="text-amber-300">{t.rows.length} linhas</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-[#9f917c] pt-1">
                Quaisquer abas extras existentes nesta planilha (incluindo outros catálogos ou rascunhos manuais) não serão alteradas nem removidas.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#36281b] pt-3">
              <button
                type="button"
                onClick={() => setPendingSyncTarget(null)}
                className="rounded-lg border border-[#4a3723] bg-[#211a14] px-4 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSync}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Confirmar Sincronização
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
