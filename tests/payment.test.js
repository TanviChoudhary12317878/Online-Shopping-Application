const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/server');
const { createMockGateway, signMockPayment } = require('../src/paymentGateway');

function startServer() {
  return new Promise((resolve) => {
    const server = createServer(createMockGateway()).listen(0, () => {
      resolve({ server, baseUrl: `http://localhost:${server.address().port}` });
    });
  });
}

test('create-order returns a valid order for a positive amount', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/payments/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 49900, currency: 'INR' }),
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.order.amount, 49900);
    assert.strictEqual(data.order.currency, 'INR');
    assert.strictEqual(data.order.status, 'created');
    assert.ok(data.order.id);
  } finally {
    server.close();
  }
});

test('create-order rejects invalid amounts', async () => {
  const { server, baseUrl } = await startServer();
  try {
    for (const amount of [0, -100, 12.5, 'abc']) {
      const res = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      assert.strictEqual(res.status, 400, `expected 400 for amount ${amount}`);
    }
  } finally {
    server.close();
  }
});

test('verify accepts a valid payment signature', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const orderId = 'order_mock_123';
    const paymentId = 'pay_abc';
    const signature = signMockPayment(orderId, paymentId);
    const res = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, paymentId, signature }),
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.verified, true);
  } finally {
    server.close();
  }
});

test('verify rejects a tampered payment signature', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'order_mock_123', paymentId: 'pay_abc', signature: 'forged' }),
    });
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.verified, false);
  } finally {
    server.close();
  }
});

test('verify rejects missing fields', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.strictEqual(res.status, 400);
  } finally {
    server.close();
  }
});

test('gateway throws for invalid amounts directly', async () => {
  const gateway = createMockGateway();
  await assert.rejects(() => gateway.createOrder(0), /positive integer/);
  await assert.rejects(() => gateway.createOrder(-5), /positive integer/);
  await assert.rejects(() => gateway.createOrder(1.5), /positive integer/);
});
