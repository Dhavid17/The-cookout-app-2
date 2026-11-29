/** Renders the real app with Android platform code (.native files, Platform.OS === 'android'). */
module.exports = {
  preset: 'jest-expo/android',
  setupFiles: ['<rootDir>/__tests__/setup.js'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: ['<rootDir>/__tests__/**/*.test.tsx'],
  testTimeout: 120000,
};
