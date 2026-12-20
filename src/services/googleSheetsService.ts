import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { CatalogSheetTab, ExportCatalogKind } from '../game/arsenalExport';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const LINKED_SHEET_STORAGE_KEYS: Record<ExportCatalogKind, string> = {
  arsenal: 'bastion_grid_linked_arsenal_sheet_v1',
  classes: 'bastion_grid_linked_classes_sheet_v1',
  monsters: 'bastion_grid_linked_monsters_sheet_v1',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// Keep OAuth access token strictly in memory (never localStorage/sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface LinkedArsenalSheet {
  spreadsheetId: string;
  title: string;
  url: string;
  lastSyncedAt: string;
}

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetSyncOutcome {
  spreadsheetId: string;
  title: string;
  url: string;
  lastSyncedAt: string;
  totalRows: number;
  createdTabsCount: number;
}

export class GoogleWorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
    this.status = status;
  }
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso do Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedAccessToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function loadLinkedCatalogSheet(
  catalog: ExportCatalogKind = 'arsenal',
): LinkedArsenalSheet | null {
  try {
    const raw = window.localStorage.getItem(LINKED_SHEET_STORAGE_KEYS[catalog]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LinkedArsenalSheet>;
    if (!parsed.spreadsheetId || !parsed.title || !parsed.url) return null;
    return {
      spreadsheetId: parsed.spreadsheetId,
      title: parsed.title,
      url: parsed.url,
      lastSyncedAt: parsed.lastSyncedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLinkedCatalogSheet(
  sheet: LinkedArsenalSheet,
  catalog: ExportCatalogKind = 'arsenal',
): void {
  try {
    window.localStorage.setItem(LINKED_SHEET_STORAGE_KEYS[catalog], JSON.stringify(sheet));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function clearLinkedCatalogSheet(catalog: ExportCatalogKind = 'arsenal'): void {
  try {
    window.localStorage.removeItem(LINKED_SHEET_STORAGE_KEYS[catalog]);
  } catch {
    // Ignore
  }
}

export function loadLinkedArsenalSheet(): LinkedArsenalSheet | null {
  return loadLinkedCatalogSheet('arsenal');
}

export function saveLinkedArsenalSheet(sheet: LinkedArsenalSheet): void {
  saveLinkedCatalogSheet(sheet, 'arsenal');
}

export function clearLinkedArsenalSheet(): void {
  clearLinkedCatalogSheet('arsenal');
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

function escapeSheetTitleForA1(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function googleApiFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    const errBody = await res.text().catch(() => '');
    throw new GoogleWorkspaceAuthError(
      res.status === 401
        ? 'Sua sessão Google expirou. Conecte novamente para continuar.'
        : `Permissão negada ao acessar o Google Sheets/Drive (${errBody.slice(0, 120) || '403'}).`,
      res.status,
    );
  }

  if (!res.ok) {
    let detail = `Erro HTTP ${res.status}`;
    try {
      const parsed = (await res.json()) as { error?: { message?: string } };
      if (parsed.error?.message) detail = parsed.error.message;
    } catch {
      // keep default
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export async function listRecentSpreadsheets(
  accessToken: string,
): Promise<DriveSpreadsheetItem[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime%20desc&pageSize=12&fields=${fields}`;
  const data = await googleApiFetch<{ files?: DriveSpreadsheetItem[] }>(url, accessToken);
  return data.files ?? [];
}

function buildFormattingRequests(
  tabSheetIds: Array<{ tab: CatalogSheetTab; sheetId: number }>,
): Record<string, unknown>[] {
  const requests: Record<string, unknown>[] = [];

  for (const { tab, sheetId } of tabSheetIds) {
    const colCount = tab.headers.length;
    const totalRows = tab.rows.length + 1;

    // 1. Freeze top header row
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            frozenRowCount: 1,
          },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    });

    // 2. Style header row (dark tactical brown with light warm bold text)
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.14, green: 0.11, blue: 0.08 },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            textFormat: {
              foregroundColor: { red: 0.97, green: 0.93, blue: 0.85 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    });

    // 3. Body row styling (crisp readable text, alternating tint via banding or uniform clean body)
    if (totalRows > 1) {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 1, green: 1, blue: 1 },
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'CLIP',
              textFormat: {
                foregroundColor: { red: 0.12, green: 0.11, blue: 0.1 },
                bold: false,
                fontSize: 10,
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment,wrapStrategy)',
        },
      });

      // Right-align numeric columns
      for (const colIdx of tab.numericColumnIndices) {
        requests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: colIdx,
              endColumnIndex: colIdx + 1,
            },
            cell: {
              userEnteredFormat: {
                horizontalAlignment: 'RIGHT',
              },
            },
            fields: 'userEnteredFormat.horizontalAlignment',
          },
        });
      }
    }

    // 4. Auto-resize columns to fit headers and values
    requests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: colCount,
        },
      },
    });
  }

  return requests;
}

export async function createArsenalSpreadsheet(
  accessToken: string,
  title: string,
  tabs: CatalogSheetTab[],
  onProgress?: (label: string) => void,
  catalog: ExportCatalogKind = 'arsenal',
): Promise<SheetSyncOutcome> {
  const safeTitle = title.trim() || 'Bastion Grid — Catálogo Atual';
  onProgress?.(`Criando planilha com ${tabs.length} abas...`);

  interface CreatedSpreadsheetResp {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }

  const created = await googleApiFetch<CreatedSpreadsheetResp>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: safeTitle },
        sheets: tabs.map((tab, idx) => ({
          properties: {
            title: tab.title,
            index: idx,
            gridProperties: {
              rowCount: Math.max(tab.rows.length + 25, 40),
              columnCount: Math.max(tab.headers.length + 2, 10),
              frozenRowCount: 1,
            },
          },
        })),
      }),
    },
  );

  const spreadsheetId = created.spreadsheetId;
  const spreadsheetUrl =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  onProgress?.('Preenchendo registros nas abas da planilha...');
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: tabs.map((tab) => ({
          range: `${escapeSheetTitleForA1(tab.title)}!A1`,
          values: [tab.headers, ...tab.rows],
        })),
      }),
    },
  );

  onProgress?.('Formatando cabeçalhos e ajustando colunas...');
  const tabSheetIds = tabs
    .map((tab) => {
      const found = created.sheets.find((s) => s.properties.title === tab.title);
      return found ? { tab, sheetId: found.properties.sheetId } : null;
    })
    .filter((entry): entry is { tab: CatalogSheetTab; sheetId: number } => entry !== null);

  if (tabSheetIds.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: buildFormattingRequests(tabSheetIds),
        }),
      },
    );
  }

  const lastSyncedAt = new Date().toISOString();
  const totalRows = tabs.reduce((sum, t) => sum + t.rows.length, 0);
  saveLinkedCatalogSheet(
    {
      spreadsheetId,
      title: created.properties?.title || safeTitle,
      url: spreadsheetUrl,
      lastSyncedAt,
    },
    catalog,
  );

  return {
    spreadsheetId,
    title: created.properties?.title || safeTitle,
    url: spreadsheetUrl,
    lastSyncedAt,
    totalRows,
    createdTabsCount: tabs.length,
  };
}

export async function syncArsenalSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  tabs: CatalogSheetTab[],
  onProgress?: (label: string) => void,
  catalog: ExportCatalogKind = 'arsenal',
): Promise<SheetSyncOutcome> {
  onProgress?.('Lendo estrutura atual da planilha...');

  interface MetadataResp {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties: { sheetId: number; title: string } }>;
  }

  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`;
  const meta = await googleApiFetch<MetadataResp>(metaUrl, accessToken);

  const existingByTitle = new Map<string, number>();
  for (const s of meta.sheets ?? []) {
    existingByTitle.set(s.properties.title, s.properties.sheetId);
  }

  const missingTabs = tabs.filter((t) => !existingByTitle.has(t.title));
  if (missingTabs.length > 0) {
    onProgress?.(`Criando ${missingTabs.length} aba(s) ausente(s)...`);
    interface BatchResp {
      replies?: Array<{ addSheet?: { properties?: { sheetId: number; title: string } } }>;
    }
    const addResp = await googleApiFetch<BatchResp>(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((tab) => ({
            addSheet: {
              properties: {
                title: tab.title,
                gridProperties: {
                  rowCount: Math.max(tab.rows.length + 25, 40),
                  columnCount: Math.max(tab.headers.length + 2, 10),
                  frozenRowCount: 1,
                },
              },
            },
          })),
        }),
      },
    );
    for (const reply of addResp.replies ?? []) {
      const p = reply.addSheet?.properties;
      if (p) {
        existingByTitle.set(p.title, p.sheetId);
      }
    }
  }

  onProgress?.(`Limpando e atualizando as ${tabs.length} abas...`);
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: tabs.map((tab) => `${escapeSheetTitleForA1(tab.title)}!A:AZ`),
      }),
    },
  );

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: tabs.map((tab) => ({
          range: `${escapeSheetTitleForA1(tab.title)}!A1`,
          values: [tab.headers, ...tab.rows],
        })),
      }),
    },
  );

  onProgress?.('Reaplicando formatação e largura das colunas...');
  const tabSheetIds = tabs
    .map((tab) => {
      const id = existingByTitle.get(tab.title);
      return id !== undefined ? { tab, sheetId: id } : null;
    })
    .filter((entry): entry is { tab: CatalogSheetTab; sheetId: number } => entry !== null);

  if (tabSheetIds.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: buildFormattingRequests(tabSheetIds),
        }),
      },
    );
  }

  const title = meta.properties?.title || 'Bastion Grid — Catálogo';
  const spreadsheetUrl =
    meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const lastSyncedAt = new Date().toISOString();
  const totalRows = tabs.reduce((sum, t) => sum + t.rows.length, 0);

  saveLinkedCatalogSheet(
    {
      spreadsheetId,
      title,
      url: spreadsheetUrl,
      lastSyncedAt,
    },
    catalog,
  );

  return {
    spreadsheetId,
    title,
    url: spreadsheetUrl,
    lastSyncedAt,
    totalRows,
    createdTabsCount: missingTabs.length,
  };
}
