# @nexa/sdk

Framework-agnostic JavaScript/TypeScript client for Nexa Backend.

## Install and build

Build from the monorepo root with:

```bash
npm run build:sdk
```

## Authentication

Registration now starts an email-verification flow; it does not create a signed-in session until the address is verified.

```ts
import { NexaClient } from '@nexa/sdk';

const nexa = new NexaClient({ baseUrl: 'https://your-api.example.com/api/v1' });

const registration = await nexa.auth.register({
  email: 'developer@example.com',
  password: 'use-a-strong-password',
});

if (registration.verificationRequired) {
  // Ask the user to check their inbox. The verification link targets the dashboard.
}

// After the user opens the verification link:
await nexa.auth.verifyEmail(verificationToken);
const session = await nexa.auth.login({
  email: 'developer@example.com',
  password: 'use-a-strong-password',
});

// Optional account recovery:
await nexa.auth.resendVerification('developer@example.com');
await nexa.auth.requestPasswordReset('developer@example.com');
await nexa.auth.resetPassword(resetToken, 'a-new-strong-password');
```

The SDK keeps the access token in the client instance after login or refresh. For browser applications, prefer the Nexa Dashboard's server-side session handling rather than exposing refresh tokens to client-side storage.

See the main repository README for API, deployment, and security guidance.
