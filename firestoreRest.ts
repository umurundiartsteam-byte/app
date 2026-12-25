export interface FsDoc {
  id: string;
  data: Record<string, unknown>;
}

function decodeFsValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue as { values?: Record<string, unknown>[] };
    return (arr.values || []).map((v) => decodeFsValue(v));
  }
  if ('mapValue' in val) {
    const map = val.mapValue as { fields?: Record<string, Record<string, unknown>> };
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(map.fields || {})) {
      out[k] = decodeFsValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeFsValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFsValue(item)) } };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = encodeFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function decodeDocument(raw: {
  name?: string;
  fields?: Record<string, Record<string, unknown>>;
}): FsDoc {
  const segments = (raw.name || '').split('/');
  const id = segments[segments.length - 1] || '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw.fields || {})) {
    data[k] = decodeFsValue(v);
  }
  return { id, data };
}

export class FirestoreRestClient {
  private baseUrl: string;

  constructor(projectId: string, databaseId: string) {
    this.baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents`;
  }

  private headers(idToken?: string | null): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) h.Authorization = `Bearer ${idToken}`;
    return h;
  }

  async getDoc(path: string, idToken?: string | null): Promise<FsDoc | null> {
    const res = await fetch(`${this.baseUrl}/${path}`, {
      headers: this.headers(idToken),
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Firestore GET ${path} failed (${res.status})`);
    }
    const json = (await res.json()) as {
      name?: string;
      fields?: Record<string, Record<string, unknown>>;
    };
    return decodeDocument(json);
  }

  async listCollection(
    collectionPath: string,
    pageSize = 50,
    idToken?: string | null
  ): Promise<FsDoc[]> {
    const res = await fetch(`${this.baseUrl}/${collectionPath}?pageSize=${pageSize}`, {
      headers: this.headers(idToken),
    });
    if (res.status === 403 || res.status === 404) return [];
    if (!res.ok) return [];
    const json = (await res.json()) as {
      documents?: { name?: string; fields?: Record<string, Record<string, unknown>> }[];
    };
    return (json.documents || []).map(decodeDocument);
  }

  async runStructuredQuery(
    collectionId: string,
    whereField?: string,
    whereValue?: string,
    limit = 40,
    idToken?: string | null
  ): Promise<FsDoc[]> {
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId }],
      limit,
    };
    if (whereField && whereValue !== undefined) {
      structuredQuery.where = {
        fieldFilter: {
          field: { fieldPath: whereField },
          op: 'EQUAL',
          value: encodeFsValue(whereValue),
        },
      };
    }
    const res = await fetch(`${this.baseUrl}:runQuery`, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify({ structuredQuery }),
    });
    if (res.status === 403 || res.status === 404) return [];
    if (!res.ok) return [];
    const rows = (await res.json()) as {
      document?: { name?: string; fields?: Record<string, Record<string, unknown>> };
    }[];
    return rows.filter((r) => r.document).map((r) => decodeDocument(r.document!));
  }

  async setDoc(
    path: string,
    data: Record<string, unknown>,
    idToken: string,
    serverTimestampFields: string[] = []
  ): Promise<FsDoc> {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && !serverTimestampFields.includes(k)) {
        fields[k] = encodeFsValue(v);
      }
    }
    const nowIso = new Date().toISOString();
    for (const tf of serverTimestampFields) {
      fields[tf] = { timestampValue: nowIso };
    }

    const res = await fetch(`${this.baseUrl}/${path}`, {
      method: 'PATCH',
      headers: this.headers(idToken),
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore SET ${path} failed (${res.status}): ${txt}`);
    }
    return decodeDocument(
      (await res.json()) as { name?: string; fields?: Record<string, Record<string, unknown>> }
    );
  }

  async createDoc(
    collectionPath: string,
    data: Record<string, unknown>,
    idToken: string,
    docId?: string
  ): Promise<FsDoc> {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = encodeFsValue(v);
    }
    const qs = docId ? `?documentId=${encodeURIComponent(docId)}` : '';
    const res = await fetch(`${this.baseUrl}/${collectionPath}${qs}`, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore CREATE ${collectionPath} failed (${res.status}): ${txt}`);
    }
    return decodeDocument(
      (await res.json()) as { name?: string; fields?: Record<string, Record<string, unknown>> }
    );
  }

  async patchFields(
    path: string,
    updates: Record<string, unknown>,
    idToken: string
  ): Promise<FsDoc> {
    const fields: Record<string, Record<string, unknown>> = {};
    const maskParams: string[] = [];
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined) {
        fields[k] = encodeFsValue(v);
        maskParams.push(`updateMask.fieldPaths=${encodeURIComponent(k)}`);
      }
    }
    const res = await fetch(`${this.baseUrl}/${path}?${maskParams.join('&')}`, {
      method: 'PATCH',
      headers: this.headers(idToken),
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore PATCH ${path} failed (${res.status}): ${txt}`);
    }
    return decodeDocument(
      (await res.json()) as { name?: string; fields?: Record<string, Record<string, unknown>> }
    );
  }

  async deleteDoc(path: string, idToken: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/${path}`, {
      method: 'DELETE',
      headers: this.headers(idToken),
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`Firestore DELETE ${path} failed (${res.status})`);
    }
  }
}
