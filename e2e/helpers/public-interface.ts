import { test as base } from '@playwright/test';
import { environment } from '../../src/environments/environment';

export { expect } from '@playwright/test';

export const test = base.extend<{ oidcDiscovery: void }>({
  oidcDiscovery: [
    async ({ context }, use) => {
      const issuer = environment.keycloak.issuer;
      await context.route(`${issuer}/.well-known/openid-configuration`, (route) =>
        route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: {
            issuer,
            authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
            token_endpoint: `${issuer}/protocol/openid-connect/token`,
          },
        }),
      );
      await use();
    },
    { auto: true },
  ],
});
