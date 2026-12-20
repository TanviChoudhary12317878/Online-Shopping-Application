# Payment Gateway Integration

This application integrates Razorpay as the payment gateway so customers can pay online when purchasing products.

## How it works

1. The checkout page (`public/index.html`) submits the order amount to `POST /api/payments/create-order`.
2. The server creates an order with the payment gateway (`src/paymentGateway.js`) and returns the order id.
3. The customer completes payment in the gateway checkout. The gateway returns a `paymentId` and a `signature`.
4. The client sends these to `POST /api/payments/verify`, where the server recomputes the HMAC-SHA256 signature with the gateway secret and compares it using a timing-safe comparison. Only verified payments are accepted.

## API Endpoints

### POST /api/payments/create-order

Request body:

```json
{ "amount": 49900, "currency": "INR", "receipt": "optional-receipt-id" }
```

- `amount` is required and must be a positive integer in the smallest currency unit (paise for INR).
- `currency` defaults to `INR`.

Response (201):

```json
{ "order": { "id": "order_...", "amount": 49900, "currency": "INR", "status": "created" } }
```

### POST /api/payments/verify

Request body:

```json
{ "orderId": "order_...", "paymentId": "pay_...", "signature": "hex-signature-from-gateway" }
```

Response (200): `{ "verified": true }` when the signature is valid, or 400 when it is invalid or fields are missing.

## Configuration

Copy `.env.example` to `.env` and set:

- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`: credentials from the Razorpay dashboard.
- `USE_MOCK_GATEWAY=true`: uses a built-in mock gateway so no real API calls are made (used by the test suite and for local development).
- `PORT`: server port, defaults to 3000.

Never commit `.env`. It is excluded by `.gitignore`.

## Security notes

- The key secret never leaves the server; the browser only receives the order id.
- Payment verification uses HMAC-SHA256 and `crypto.timingSafeEqual` to prevent signature forgery and timing attacks.
- Amounts are validated as positive integers server-side before contacting the gateway.

## Running

```
npm start
```

## Tests

```
npm test
```

The tests run against the mock gateway and cover order creation, amount validation, valid signature verification, forged signature rejection, and missing-field validation.
