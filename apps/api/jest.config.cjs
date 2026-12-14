module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: ".",
  testRegex: ".*\\.(spec|e2e-spec)\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": "ts-jest",
  },
  testEnvironment: "node",
  setupFiles: ["<rootDir>/test/jest.env.cjs"],
  moduleNameMapper: {
    "^@facility360/billing$": "<rootDir>/../../packages/billing/src/index.ts",
    "^@facility360/database$": "<rootDir>/../../packages/database/src/index.ts",
    "^@facility360/mobile-sdk$": "<rootDir>/../../packages/mobile-sdk/src/index.ts",
    "^@facility360/permissions$": "<rootDir>/../../packages/permissions/src/index.ts",
    "^@facility360/shared-types$": "<rootDir>/../../packages/shared-types/src/index.ts",
    "^@facility360/tenancy$": "<rootDir>/../../packages/tenancy/src/index.ts",
    "^@facility360/validation$": "<rootDir>/../../packages/validation/src/index.ts",
  },
};
