// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  get510kByKNumber,
  get510kStats,
  InputError,
  REPO,
  search510kByApplicant,
  search510kByProductCode,
  search510kClearances,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.1';

export const META = {
  alias: 'openfda-device-510k-clearances',
  metaDescription:
    'Live OpenFDA 510(k) premarket medical device clearances, K-number lookups, applicant portfolios, and product code histories over MCP.',
  intro:
    'Live OpenFDA 510(k) premarket medical device clearance lookup for regulatory affairs, medtech R&D, and predicate device research.',
};

export const TOOL_INFO = [
  {
    name: 'search_510k_clearances',
    blurb: 'Search FDA 510(k) premarket medical device clearances by device name, applicant, product code, advisory committee, or date range.',
  },
  {
    name: 'get_510k_by_k_number',
    blurb: 'Fetch full FDA 510(k) clearance details, decision date, clearance type, and device class by K-number.',
  },
  {
    name: 'get_510k_stats',
    blurb: 'Aggregate top FDA 510(k) clearance counts by applicant, advisory committee, product code, or decision code.',
  },
  {
    name: 'search_510k_by_applicant',
    blurb: 'List FDA 510(k) clearances submitted by a specific medical device company with optional clearance type or product code filters.',
  },
  {
    name: 'search_510k_by_product_code',
    blurb: 'Retrieve FDA 510(k) clearances and predicate device history for a 3-letter FDA product code.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream OpenFDA API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_510k_clearances',
    {
      title: 'Search FDA 510(k) medical device clearances',
      description:
        'Search OpenFDA 510(k) premarket notification clearances by device name, applicant, product code, advisory committee, or decision date window.',
      inputSchema: {
        query: z.string().min(2).describe('Device name, applicant company, or product code (e.g. "surgical robot", "Medtronic", "ECG").'),
        field: z
          .enum(['any', 'device_name', 'applicant', 'product_code'])
          .optional()
          .describe('Target field: "any" (default), "device_name", "applicant", or "product_code".'),
        advisory_committee: z.string().optional().describe('Optional FDA advisory committee code or name (e.g. "CV", "Cardiovascular", "RA").'),
        date_from: z.string().optional().describe('Optional start decision date (YYYY-MM-DD).'),
        date_to: z.string().optional().describe('Optional end decision date (YYYY-MM-DD).'),
        limit: z.number().int().min(1).max(25).optional().describe('Max clearances to return (default 5).'),
      },
      annotations: { title: 'Search FDA 510(k) medical device clearances', ...RO },
    },
    wrap((a: any) => search510kClearances(fetchText, a))
  );

  server.registerTool(
    'get_510k_by_k_number',
    {
      title: 'Get FDA 510(k) clearance by K-number',
      description:
        'Fetch full FDA 510(k) premarket clearance metadata including applicant, decision date, clearance type, product code, and CFR regulation by K-number.',
      inputSchema: {
        k_number: z.string().min(6).describe('FDA 510(k) identifier (e.g. "K900571", "K213456").'),
      },
      annotations: { title: 'Get FDA 510(k) clearance by K-number', ...RO },
    },
    wrap((a: any) => get510kByKNumber(fetchText, a))
  );

  server.registerTool(
    'get_510k_stats',
    {
      title: 'Get FDA 510(k) clearance statistics',
      description:
        'Aggregate FDA 510(k) premarket clearance counts grouped by applicant, advisory committee, product code, or decision code.',
      inputSchema: {
        group_by: z
          .enum(['applicant', 'advisory_committee', 'product_code', 'decision_code'])
          .optional()
          .describe('Aggregation dimension (default "applicant").'),
        query: z.string().optional().describe('Optional device name or applicant search filter.'),
        limit: z.number().int().min(1).max(25).optional().describe('Max aggregation buckets to return (default 10).'),
      },
      annotations: { title: 'Get FDA 510(k) clearance statistics', ...RO },
    },
    wrap((a: any) => get510kStats(fetchText, a))
  );

  server.registerTool(
    'search_510k_by_applicant',
    {
      title: 'Search FDA 510(k) clearances by applicant',
      description:
        'Search FDA 510(k) medical device clearances submitted by a specific manufacturer or applicant, with optional clearance type and product code filters.',
      inputSchema: {
        applicant: z.string().min(2).describe('Applicant or manufacturer name (e.g. "Abbott", "Siemens", "GE Medical").'),
        clearance_type: z
          .enum(['Traditional', 'Special', 'Abbreviated'])
          .optional()
          .describe('Optional FDA 510(k) clearance pathway.'),
        product_code: z.string().optional().describe('Optional 3-letter FDA product code (e.g. "GEX", "QAS").'),
        limit: z.number().int().min(1).max(25).optional().describe('Max clearances to return (default 5).'),
      },
      annotations: { title: 'Search FDA 510(k) clearances by applicant', ...RO },
    },
    wrap((a: any) => search510kByApplicant(fetchText, a))
  );

  server.registerTool(
    'search_510k_by_product_code',
    {
      title: 'Search FDA 510(k) clearances by product code',
      description:
        'Retrieve FDA 510(k) clearances and predicate device candidates for a specific 3-letter FDA product code with optional decision date filtering.',
      inputSchema: {
        product_code: z.string().min(2).describe('3-letter FDA product code (e.g. "GEX", "LLZ", "QAS").'),
        date_from: z.string().optional().describe('Optional start decision date (YYYY-MM-DD).'),
        date_to: z.string().optional().describe('Optional end decision date (YYYY-MM-DD).'),
        limit: z.number().int().min(1).max(25).optional().describe('Max clearances to return (default 10).'),
      },
      annotations: { title: 'Search FDA 510(k) clearances by product code', ...RO },
    },
    wrap((a: any) => search510kByProductCode(fetchText, a))
  );

  return server;
}
