export const environment = {
  apiUrl: 'https://flowsla.chilecentral.cloudapp.azure.com/api',
  notificacoesUrl: 'https://flowsla.chilecentral.cloudapp.azure.com',
  keycloak: {
    // Precisa ser exatamente o `iss` que o backend valida (KEYCLOAK_ISSUER_URI).
    issuer: 'https://flowsla.chilecentral.cloudapp.azure.com/realms/flowsla',
    clientId: 'flowsla-frontend',
  },
};
