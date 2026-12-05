// The only import tests need: `import { test, expect } from '../../fixtures';`
// API-only tests never ask for `page`, so Playwright launches no browser for them.
export { test, expect } from './ui.fixture';
export type { Session } from './support/sessions';
export type { BookNestPages } from './ui.fixture';
