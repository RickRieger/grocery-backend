// Tests for the grocery API, using Node's built-in test runner (node --test).
// The app is started once on a free port. The tests that save items need
// MongoDB: they use MONGODB_URI, or a local "grocery-backend-test" database,
// and empty it before and after. GitHub Actions starts a MongoDB for them.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

// the same setting as the hosted copy, to test CORS
process.env.CORS_ORIGIN = 'https://rickrieger.github.io';
const app = require('./app');
const Grocery = require('./routes/grocery/model/Grocery');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/grocery-backend-test';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  server.close();
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

// Returns { status, body }. Pass rawBody to send text that isn't JSON.
async function call(method, route, { json, rawBody } = {}) {
  const options = { method, headers: {}, signal: AbortSignal.timeout(5000) };
  if (json !== undefined || rawBody !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = rawBody ?? JSON.stringify(json);
  }
  const response = await fetch(baseUrl + route, options);
  assert.match(response.headers.get('content-type'), /application\/json/, `${method} ${route} answers JSON`);
  return { status: response.status, body: await response.json() };
}

const P = '/api/grocery';
const MISSING_ID = '0123456789abcdef01234567'; // a valid ObjectId that no item has
const names = (response) => response.body.payload.map((item) => item.grocery);

describe('without the database', () => {
  it('GET /api/grocery lists the eight routes', async () => {
    assert.equal((await call('GET', P)).body.routes.length, 8);
  });

  it('answers 404 in JSON for an unknown path (the error handler used to fail)', async () => {
    assert.deepEqual(await call('GET', '/nope'), { status: 404, body: { message: 'Nothing at GET /nope' } });
  });

  it('answers 400 in JSON when the body is not valid JSON', async () => {
    assert.deepEqual(await call('POST', `${P}/create-grocery-item`, { rawBody: '{"grocery": ' }), {
      status: 400,
      body: { message: "The request body isn't valid JSON" },
    });
  });

  it('a database error answers 500 with a short message, not the error details', async (t) => {
    t.mock.method(console, 'error', () => {});
    t.mock.method(Grocery, 'find', () => ({
      sort: () => Promise.reject(new Error('connection to db-host:27017 failed')),
    }));
    assert.deepEqual(await call('GET', `${P}/get-all-grocery-items`), {
      status: 500,
      body: { message: 'Something went wrong on the server' },
    });
  });

  it('refuses a bad purchased, priority or isPurchased before reaching the database', async () => {
    assert.equal((await call('PUT', `${P}/update-purchased-by-id/${MISSING_ID}`, { json: {} })).status, 400);
    assert.equal((await call('PUT', `${P}/update-purchased-by-id/${MISSING_ID}`, { json: { purchased: 'yes' } })).status, 400);
    assert.equal((await call('PUT', `${P}/update-priority-by-id/${MISSING_ID}`, { json: { priority: 1 } })).status, 400);
    assert.equal((await call('GET', `${P}/get-grocery-by-purchased?isPurchased=maybe`)).status, 400);
  });

  it('lets only the allowed site call it from a browser (CORS)', async () => {
    const allowed = await fetch(`${baseUrl}${P}`, { headers: { Origin: 'https://rickrieger.github.io' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://rickrieger.github.io');
    const other = await fetch(`${baseUrl}${P}`, { headers: { Origin: 'https://example.com' } });
    assert.equal(other.headers.get('access-control-allow-origin'), null);
  });
});

describe('with the database', () => {
  before(async () => {
    try {
      await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    } catch (error) {
      throw new Error(`These tests need MongoDB at ${MONGODB_URI} (start it, or set MONGODB_URI): ${error.message}`);
    }
  });

  beforeEach(async () => {
    await Grocery.deleteMany({});
  });

  // creates the items one at a time, so each has a later Date
  async function addItems(...groceries) {
    const created = [];
    for (const grocery of groceries) {
      created.push((await call('POST', `${P}/create-grocery-item`, { json: { grocery } })).body.payload);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return created;
  }

  it('creates items, trimmed, not purchased and not priority, and lists them', async () => {
    const [milk] = await addItems('  milk ', 'eggs');
    assert.equal(milk.grocery, 'milk');
    assert.equal(milk.purchased, false);
    assert.equal(milk.priority, false);
    assert.match(milk._id, /^[0-9a-f]{24}$/);
    assert.deepEqual(names(await call('GET', `${P}/get-all-grocery-items`)), ['milk', 'eggs']);
  });

  it('answers 400 for an item with no text, and saves nothing', async () => {
    for (const json of [{}, { grocery: '' }, { grocery: '   ' }]) {
      assert.deepEqual(await call('POST', `${P}/create-grocery-item`, { json }), {
        status: 400,
        body: { message: 'Please send a grocery item' },
      });
    }
    assert.equal(await Grocery.countDocuments(), 0);
  });

  it('edits only the name, and marks purchased and not purchased', async () => {
    const [milk] = await addItems('milk');
    const edited = await call('PUT', `${P}/update-grocery-by-id/${milk._id}`, {
      json: { grocery: 'oat milk', purchased: true, Date: '2000-01-01' },
    });
    assert.equal(edited.body.payload.grocery, 'oat milk');
    assert.equal(edited.body.payload.purchased, false);
    assert.equal(edited.body.payload.Date, milk.Date);
    assert.equal((await call('PUT', `${P}/update-grocery-by-id/${milk._id}`, { json: { grocery: '  ' } })).status, 400);

    const bought = await call('PUT', `${P}/update-purchased-by-id/${milk._id}`, { json: { purchased: true } });
    assert.equal(bought.body.payload.purchased, true);
    const notBought = await call('PUT', `${P}/update-purchased-by-id/${milk._id}`, { json: { purchased: false } });
    assert.equal(notBought.body.payload.purchased, false);
  });

  it('sorts by date, and lists purchased or not-purchased items with or without a sort', async () => {
    const [a, , c] = await addItems('first', 'second', 'third');
    await call('PUT', `${P}/update-purchased-by-id/${a._id}`, { json: { purchased: true } });
    await call('PUT', `${P}/update-purchased-by-id/${c._id}`, { json: { purchased: true } });

    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-sort?sort=desc`)), ['third', 'second', 'first']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-sort?sort=asc`)), ['first', 'second', 'third']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-purchased?isPurchased=true&sort=desc`)), ['third', 'first']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-purchased?isPurchased=true`)), ['first', 'third']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-purchased?isPurchased=false`)), ['second']);
  });

  it('puts priority items first in every list, and back in place when unchecked (extra credit)', async () => {
    const [, eggs] = await addItems('milk', 'eggs', 'bread');
    const marked = await call('PUT', `${P}/update-priority-by-id/${eggs._id}`, { json: { priority: true } });
    assert.equal(marked.body.payload.priority, true);

    assert.deepEqual(names(await call('GET', `${P}/get-all-grocery-items`)), ['eggs', 'milk', 'bread']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-sort?sort=desc`)), ['eggs', 'bread', 'milk']);
    assert.deepEqual(names(await call('GET', `${P}/get-grocery-by-purchased?isPurchased=false`)), ['eggs', 'milk', 'bread']);

    await call('PUT', `${P}/update-priority-by-id/${eggs._id}`, { json: { priority: false } });
    assert.deepEqual(names(await call('GET', `${P}/get-all-grocery-items`)), ['milk', 'eggs', 'bread']);

    const urgent = (await call('POST', `${P}/create-grocery-item`, { json: { grocery: 'coffee', priority: true } })).body.payload;
    assert.equal(urgent.priority, true);
    assert.equal(names(await call('GET', `${P}/get-all-grocery-items`))[0], 'coffee');
  });

  it('deletes an item, and answers 404 for an id with no item and 400 for a bad id', async () => {
    const [milk] = await addItems('milk');
    assert.equal((await call('DELETE', `${P}/delete-grocery-by-id/${milk._id}`)).body.payload.grocery, 'milk');
    assert.deepEqual(await call('DELETE', `${P}/delete-grocery-by-id/${milk._id}`), {
      status: 404,
      body: { message: 'No grocery item with that id' },
    });
    assert.equal((await call('PUT', `${P}/update-grocery-by-id/${MISSING_ID}`, { json: { grocery: 'x' } })).status, 404);
    assert.equal((await call('PUT', `${P}/update-priority-by-id/${MISSING_ID}`, { json: { priority: true } })).status, 404);
    assert.deepEqual(await call('DELETE', `${P}/delete-grocery-by-id/123`), { status: 400, body: { message: "That isn't a valid id" } });
  });
});
