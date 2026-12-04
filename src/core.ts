// Pure domain logic for OpenFDA Medical Device 510(k) Clearances API (https://api.fda.gov/device/510k.json).
import type { FetchText } from './types.js';

export const REPO = 'openfda-device-510k-clearances-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const OPENFDA_510K_BASE = 'https://api.fda.gov/device/510k.json';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface Clearance510kRecord {
  k_number?: string;
  device_name?: string;
  applicant?: string;
  contact?: string;
  address_1?: string;
  city?: string;
  state?: string;
  country_code?: string;
  postal_code?: string;
  product_code?: string;
  clearance_type?: string;
  decision_code?: string;
  decision_description?: string;
  decision_date?: string;
  date_received?: string;
  advisory_committee?: string;
  advisory_committee_description?: string;
  statement_or_summary?: string;
  third_party_flag?: string;
  expedited_review_flag?: string;
  openfda?: {
    device_name?: string;
    device_class?: string;
    medical_specialty_description?: string;
    regulation_number?: string;
  };
}

interface OpenFdaResponse {
  meta?: { results?: { total?: number; limit?: number; skip?: number } };
  results?: Clearance510kRecord[];
}

interface OpenFdaCountResponse {
  results?: Array<{ term: string; count: number }>;
}

function sanitizeTerm(raw: string): string {
  return raw.trim().replace(/["\\]/g, '');
}

function normalizeDate(raw: string, fieldName: string): string {
  const cleaned = raw.trim().replace(/-/g, '');
  if (!/^\d{8}$/.test(cleaned)) {
    throw new InputError(`${fieldName} must be in YYYY-MM-DD or YYYYMMDD format.`);
  }
  return cleaned;
}

function summarize510k(rec: Clearance510kRecord) {
  return {
    k_number: rec.k_number ?? null,
    device_name: rec.device_name ?? null,
    applicant: rec.applicant ?? null,
    contact: rec.contact || null,
    location: [rec.city, rec.state, rec.country_code].filter(Boolean).join(', ') || null,
    product_code: rec.product_code ?? null,
    clearance_type: rec.clearance_type || null,
    decision_code: rec.decision_code ?? null,
    decision_description: rec.decision_description ?? null,
    date_received: rec.date_received ?? null,
    decision_date: rec.decision_date ?? null,
    advisory_committee: rec.advisory_committee ?? null,
    advisory_committee_description: rec.advisory_committee_description ?? null,
    statement_or_summary: rec.statement_or_summary || null,
    third_party_flag: rec.third_party_flag || null,
    device_class: rec.openfda?.device_class ?? null,
    regulation_number: rec.openfda?.regulation_number || null,
    generic_classification_name: rec.openfda?.device_name ?? null,
  };
}

async function queryOpenFda(fetchText: FetchText, search: string, limit: number): Promise<OpenFdaResponse> {
  const url = `${OPENFDA_510K_BASE}?search=${encodeURIComponent(search)}&limit=${limit}`;
  try {
    const raw = await fetchText(url, { cacheTtl: 1800 });
    return JSON.parse(raw) as OpenFdaResponse;
  } catch (e) {
    if (e instanceof Error && /HTTP 404/.test(e.message)) {
      return { meta: { results: { total: 0 } }, results: [] };
    }
    throw e;
  }
}

export async function search510kClearances(
  fetchText: FetchText,
  args: {
    query: string;
    field?: 'any' | 'device_name' | 'applicant' | 'product_code';
    advisory_committee?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
  }
) {
  const q = sanitizeTerm(args.query);
  if (q.length < 2) throw new InputError('query must be at least 2 characters.');
  const limit = Math.min(Math.max(args.limit ?? 5, 1), 25);
  const field = args.field ?? 'any';

  const clauses: string[] = [];
  if (field === 'device_name') clauses.push(`device_name:"${q}"`);
  else if (field === 'applicant') clauses.push(`applicant:"${q}"`);
  else if (field === 'product_code') clauses.push(`product_code:"${q.toUpperCase()}"`);
  else clauses.push(`(device_name:"${q}" OR applicant:"${q}" OR openfda.device_name:"${q}")`);

  if (args.advisory_committee) {
    const ac = sanitizeTerm(args.advisory_committee);
    if (ac.length >= 2) {
      clauses.push(`(advisory_committee:"${ac.toUpperCase()}" OR advisory_committee_description:"${ac}")`);
    }
  }
  if (args.date_from || args.date_to) {
    const from = args.date_from ? normalizeDate(args.date_from, 'date_from') : '19760101';
    const to = args.date_to ? normalizeDate(args.date_to, 'date_to') : '20991231';
    clauses.push(`decision_date:[${from} TO ${to}]`);
  }

  const data = await queryOpenFda(fetchText, clauses.join(' AND '), limit);
  const total = data.meta?.results?.total ?? 0;
  const clearances = (data.results ?? []).map(summarize510k);

  return {
    summary: `Found ${total} FDA 510(k) clearance(s) for "${q}" (returned ${clearances.length}).`,
    query: q,
    field,
    advisory_committee: args.advisory_committee ?? null,
    total_matches: total,
    returned: clearances.length,
    clearances,
  };
}

export async function get510kByKNumber(
  fetchText: FetchText,
  args: { k_number: string }
) {
  const knum = sanitizeTerm(args.k_number).toUpperCase();
  if (!/^[A-Z]{1,3}\d{5,8}$/.test(knum)) {
    throw new InputError('k_number must be an FDA 510(k) identifier like K213456 or DEN200012.');
  }
  const data = await queryOpenFda(fetchText, `k_number:"${knum}"`, 1);
  const rec = data.results?.[0];
  if (!rec) {
    return {
      summary: `No FDA 510(k) clearance found for ${knum}.`,
      found: false,
      k_number: knum,
      clearance: null,
    };
  }
  const clearance = summarize510k(rec);
  return {
    summary: `Retrieved FDA 510(k) clearance ${knum} for ${clearance.device_name ?? 'device'} by ${clearance.applicant ?? 'unknown applicant'}.`,
    found: true,
    k_number: knum,
    clearance,
  };
}

export async function get510kStats(
  fetchText: FetchText,
  args: { group_by?: 'applicant' | 'advisory_committee' | 'product_code' | 'decision_code'; query?: string; limit?: number }
) {
  const groupBy = args.group_by ?? 'applicant';
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const fieldMap: Record<string, string> = {
    applicant: 'applicant.exact',
    advisory_committee: 'advisory_committee_description.exact',
    product_code: 'product_code',
    decision_code: 'decision_code.exact',
  };
  const params = new URLSearchParams({ count: fieldMap[groupBy], limit: String(limit) });
  if (args.query && sanitizeTerm(args.query).length >= 2) {
    const q = sanitizeTerm(args.query);
    params.set('search', `(device_name:"${q}" OR applicant:"${q}" OR openfda.device_name:"${q}")`);
  }
  const url = `${OPENFDA_510K_BASE}?${params.toString()}`;
  let buckets: Array<{ term: string; count: number }> = [];
  try {
    const raw = await fetchText(url, { cacheTtl: 3600 });
    const parsed = JSON.parse(raw) as OpenFdaCountResponse;
    buckets = parsed.results ?? [];
  } catch (e) {
    if (!(e instanceof Error && /HTTP 404/.test(e.message))) throw e;
  }

  return {
    summary: `Retrieved top ${buckets.length} FDA 510(k) aggregation bucket(s) grouped by ${groupBy}${args.query ? ` for "${args.query}"` : ''}.`,
    group_by: groupBy,
    query: args.query ?? null,
    buckets,
  };
}

export async function search510kByApplicant(
  fetchText: FetchText,
  args: { applicant: string; clearance_type?: 'Traditional' | 'Special' | 'Abbreviated'; product_code?: string; limit?: number }
) {
  const app = sanitizeTerm(args.applicant);
  if (app.length < 2) throw new InputError('applicant must be at least 2 characters.');
  const limit = Math.min(Math.max(args.limit ?? 5, 1), 25);

  const clauses = [`applicant:"${app}"`];
  if (args.clearance_type) {
    clauses.push(`clearance_type:"${args.clearance_type}"`);
  }
  if (args.product_code) {
    const code = sanitizeTerm(args.product_code).toUpperCase();
    if (!/^[A-Z0-9]{2,6}$/.test(code)) throw new InputError('product_code must be 2 to 6 alphanumeric characters.');
    clauses.push(`product_code:"${code}"`);
  }

  const data = await queryOpenFda(fetchText, clauses.join(' AND '), limit);
  const total = data.meta?.results?.total ?? 0;
  const clearances = (data.results ?? []).map(summarize510k);

  return {
    summary: `Found ${total} FDA 510(k) clearance(s) for applicant "${app}" (returned ${clearances.length}).`,
    applicant: app,
    clearance_type: args.clearance_type ?? null,
    product_code: args.product_code ?? null,
    total_matches: total,
    returned: clearances.length,
    clearances,
  };
}

export async function search510kByProductCode(
  fetchText: FetchText,
  args: { product_code: string; date_from?: string; date_to?: string; limit?: number }
) {
  const code = sanitizeTerm(args.product_code).toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(code)) {
    throw new InputError('product_code must be 2 to 6 alphanumeric characters (e.g. "GEX", "QAS").');
  }
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const clauses = [`product_code:"${code}"`];
  if (args.date_from || args.date_to) {
    const from = args.date_from ? normalizeDate(args.date_from, 'date_from') : '19760101';
    const to = args.date_to ? normalizeDate(args.date_to, 'date_to') : '20991231';
    clauses.push(`decision_date:[${from} TO ${to}]`);
  }

  const data = await queryOpenFda(fetchText, clauses.join(' AND '), limit);
  const total = data.meta?.results?.total ?? 0;
  const clearances = (data.results ?? []).map(summarize510k);

  return {
    summary: `Found ${total} FDA 510(k) clearance(s) for product code ${code} (returned ${clearances.length}).`,
    product_code: code,
    total_matches: total,
    returned: clearances.length,
    clearances,
  };
}
