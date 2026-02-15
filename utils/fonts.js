import * as Font from 'expo-font';

console.log('📦 fonts.js loading...');

export const fonts = {
  orbitronRegular: 'Orbitron_400Regular',
  orbitronBold: 'Orbitron_700Bold',
  orbitronBlack: 'Orbitron_900Black',
};

console.log('📦 fonts.js exported fonts:', fonts);

export const loadFonts = async () => {
  await Font.loadAsync({
    [fonts.orbitronRegular]: require('@expo-google-fonts/orbitron').Orbitron_400Regular,
    [fonts.orbitronBold]: require('@expo-google-fonts/orbitron').Orbitron_700Bold,
    [fonts.orbitronBlack]: require('@expo-google-fonts/orbitron').Orbitron_900Black,
  });
};
