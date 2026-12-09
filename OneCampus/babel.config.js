module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    './babel-env',
    './babel-lucide-imports',
    [
      'module-resolver',
      {
        root: ['./src'],
        extensions: ['.ios.js', '.android.js', '.js', '.jsx', '.ts', '.tsx', '.json'],
        alias: {
          '@': './src',
        },
      },
    ],
  ],
};
