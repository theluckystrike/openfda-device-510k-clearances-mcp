import test from 'node:test';
import assert from 'node:assert/strict';
import {
  search510kClearances,
  get510kByKNumber,
  get510kStats,
  search510kByApplicant,
  search510kByProductCode,
  InputError,
} from '../dist/core.js';
import { normalizeProtocolVersion } from '../dist/worker.js';

const sample510k = {
  k_number: 'K231234',
  device_name: 'ACME AI RADIOLOGY TRIAGE SUITE',
  applicant: 'Acme MedTech Inc.',
  contact: 'Jane Doe',
  city: 'Boston',
  state: 'MA',
  country_code: 'US',
  product_code: 'QAS',
  clearance_type: 'Traditional',
  decision_code: 'SESE',
  decision_description: 'Substantially Equivalent',
  date_received: '2023-04-12',
  decision_date: '2023-09-01',
  advisory_committee: 'RA',
  advisory_committee_description: 'Radiology',
  third_party_flag: 'N',
  openfda: {
    device_name: 'Radiological Computer-Assisted Triage And Notification Software',
    device_class: '2',
    regulation_number: '892.2080',
  },
};

const mockFetch = async () =>
  JSON.stringify({ meta: { results: { total: 1 } }, results: [sample510k] });

const mockCountFetch = async () =>
  JSON.stringify({ results: [{ term: 'Abbott Laboratories', count: 884 }] });

test('search510kClearances parses 510(k) metadata and regulation number', async () => {
  const res = await search510kClearances(mockFetch, {
    query: 'radiology',
    advisory_committee: 'RA',
    date_from: '2023-01-01',
    limit: 5,
  });
  assert.equal(res.total_matches, 1);
  assert.equal(res.clearances[0].k_number, 'K231234');
  assert.equal(res.clearances[0].regulation_number, '892.2080');
});

test('search510kClearances handles OpenFDA 404 as empty list', async () => {
  const notFound = async () => {
    throw new Error('HTTP 404');
  };
  const res = await search510kClearances(notFound, { query: 'nonexistentdevice999' });
  assert.equal(res.total_matches, 0);
  assert.deepEqual(res.clearances, []);
});

test('get510kByKNumber retrieves record and validates K-number format', async () => {
  const res = await get510kByKNumber(mockFetch, { k_number: 'k231234' });
  assert.equal(res.found, true);
  assert.equal(res.clearance?.product_code, 'QAS');
  await assert.rejects(() => get510kByKNumber(mockFetch, { k_number: 'BAD!' }), InputError);
});

test('get510kStats returns aggregation buckets', async () => {
  const res = await get510kStats(mockCountFetch, { group_by: 'applicant', limit: 5 });
  assert.equal(res.buckets.length, 1);
  assert.equal(res.buckets[0].term, 'Abbott Laboratories');
});

test('search510kByApplicant filters by applicant and validates product_code', async () => {
  const res = await search510kByApplicant(mockFetch, {
    applicant: 'Acme MedTech',
    clearance_type: 'Traditional',
    product_code: 'QAS',
  });
  assert.equal(res.returned, 1);
  await assert.rejects(
    () => search510kByApplicant(mockFetch, { applicant: 'Acme', product_code: 'BAD!CODE' }),
    InputError
  );
});

test('search510kByProductCode validates product code and date range', async () => {
  const res = await search510kByProductCode(mockFetch, { product_code: 'QAS', date_from: '2020-01-01' });
  assert.equal(res.returned, 1);
  await assert.rejects(() => search510kByProductCode(mockFetch, { product_code: '!' }), InputError);
});

test('normalizeProtocolVersion clamps future protocol dates', () => {
  const req = new Request('https://example.com/mcp', {
    method: 'POST',
    headers: { 'mcp-protocol-version': '2026-07-28' },
  });
  const norm = normalizeProtocolVersion(req);
  assert.notEqual(norm.headers.get('mcp-protocol-version'), '2026-07-28');
});
