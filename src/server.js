const http = require('http');
const fs = require('fs');
const path = require('path');
const { createPaymentGateway } = require('./paymentGateway');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body);
}

function createServer(gateway) {
  const paymentGateway = gateway || createPaymentGateway();

  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/') {
        const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(html);
      }

      if (req.method === 'POST' && req.url === '/api/payments/create-order') {
        const body = await readBody(req);
        const amount = Number(body.amount);
        const currency = body.currency || 'INR';
        const receipt = body.receipt || `rcpt_${Date.now()}`;
        if (!Number.isInteger(amount) || amount <= 0) {
          return sendJson(res, 400, { error: 'amount must be a positive integer in paise' });
        }
        const order = await paymentGateway.createOrder(amount, currency, receipt);
        return sendJson(res, 201, { order });
      }

      if (req.method === 'POST' && req.url === '/api/payments/verify') {
        const body = await readBody(req);
        const { orderId, paymentId, signature } = body;
        if (!orderId || !paymentId || !signature) {
          return sendJson(res, 400, { error: 'orderId, paymentId and signature are required' });
        }
        const valid = paymentGateway.verifyPaymentSignature({ orderId, paymentId, signature });
        if (!valid) {
          return sendJson(res, 400, { error: 'Invalid payment signature', verified: false });
        }
        return sendJson(res, 200, { verified: true, orderId, paymentId });
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createServer().listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
