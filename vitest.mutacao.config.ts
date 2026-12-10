import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const raiz = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url));

/**
 * Vitest enxuto usado só pelo Stryker (npm run mutacao). Cobre os módulos TypeScript puros, cujos specs não usam
 * TestBed, e por isso rodam sem o builder do Angular.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@app/core': raiz('./src/app/core'),
      '@app/features': raiz('./src/app/features'),
      '@app/shared': raiz('./src/app/shared'),
      '@testing': raiz('./src/testing'),
    },
  },
  test: {
    globals: true,
    setupFiles: ['src/testing/vitest-mutacao.setup.ts'],
    environment: 'jsdom',
    include: [
      'src/app/core/api/paginacao.spec.ts',
      'src/app/features/workspace/gestor/data/cadastros.spec.ts',
      'src/app/features/workspace/gestor/data/manager-dashboard.spec.ts',
      'src/app/features/workspace/gestor/data/manager-report.spec.ts',
      'src/app/features/workspace/gestor/data/manager-report-period.spec.ts',
      'src/app/features/workspace/technician/technician-data.spec.ts',
      'src/app/features/workspace/client/data/client-data.spec.ts',
    ],
  },
});
