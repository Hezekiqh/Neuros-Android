import { fonts } from '../utils/fonts';

console.log('📦 theme.js loading, fonts:', fonts);

export const theme = {
  colors: {
    primary: '#00d9ff',
    accent: '#00fff7',
    background: '#0a192f',
    text: '#ffffff',
    subtleText: '#888',
    black: '#000',
    white: '#fff',
  },
  fonts: {
    heading: fonts.orbitronBold,
    body: fonts.orbitronRegular,
    modern: fonts.modern,
  },
  fontSizes: {
    small: 12,
    medium: 16,
    large: 20,
    xlarge: 24,
  },
};

console.log('📦 theme.js exported successfully, theme:', theme);