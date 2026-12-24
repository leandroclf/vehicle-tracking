const unit = require('./jest.config.js');

/** @type {import('ts-jest').JestConfigWithTsJest} */
// Suíte de integração: exige PostgreSQL real (docker compose -f docker-compose.dev.yml up -d postgres)
module.exports = {
    ...unit,
    testMatch: ['**/tests/integration/**/*.test.ts'],
    setupFiles: ['<rootDir>/tests/integration/setup-env.js'],
    testTimeout: 30000,
};
