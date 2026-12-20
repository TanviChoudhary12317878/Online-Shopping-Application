const crypto = require('crypto');
const https = require('https');

function razorpayRequest(method, path, keyId, keySecret, body) {
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const payload = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: 'api.razorpay.com',
        path,
        method,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = JSON.parse(data);
          } catch (err) {
            return reject(new Error('Invalid JSON response from gateway'));
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error?.description || `Gateway error ${res.statusCode}`));
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function createRazorpayGateway({ keyId, keySecret }) {
  return {
    async createOrder(amountInPaise, currency = 'INR', receipt) {
      if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
        throw new Error('Amount must be a positive integer in paise');
      }
      return razorpayRequest('POST', '/v1/orders', keyId, keySecret, {
        amount: amountInPaise,
        currency,
        receipt,
      });
    },
    verifyPaymentSignature({ orderId, paymentId, signature }) {
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(String(signature || ''), 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
  };
}

function createMockGateway() {
  return {
    async createOrder(amountInPaise, currency = 'INR', receipt) {
      if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
        throw new Error('Amount must be a positive integer in paise');
      }
      return {
        id: `order_mock_${crypto.randomUUID().slice(0, 8)}`,
        amount: amountInPaise,
        currency,
        receipt,
        status: 'created',
      };
    },
    verifyPaymentSignature({ orderId, paymentId, signature }) {
      const expected = crypto
        .createHmac('sha256', 'mock_secret')
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      return signature === expected;
    },
  };
}

function signMockPayment(orderId, paymentId) {
  return crypto
    .createHmac('sha256', 'mock_secret')
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function createPaymentGateway(config = {}) {
  const useMock = config.useMock ?? process.env.USE_MOCK_GATEWAY === 'true';
  if (useMock) return createMockGateway();
  const keyId = config.keyId || process.env.RAZORPAY_KEY_ID;
  const keySecret = config.keySecret || process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required');
  }
  return createRazorpayGateway({ keyId, keySecret });
}

module.exports = { createPaymentGateway, createMockGateway, signMockPayment };
