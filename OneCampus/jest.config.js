module.exports = {
  preset: '@react-native/jest-preset',
  transform: {
    '^.+\\.(js|jsx|mjs|ts|tsx)$': 'babel-jest',
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|lucide-react-native|react-native-safe-area-context|react-native-screens|react-native-svg|@react-native-async-storage/async-storage|react-native-image-picker)/)',
  ],
  setupFiles: ['<rootDir>/jest.setup.js'],
};
