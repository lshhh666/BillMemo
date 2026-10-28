// 浅色主题
const LightColors = {
  primary: '#078450',
  primaryDark: '#066C42',
  primaryLight: '#EAF6EF',

  expense: '#BC423F',
  expenseLight: '#FCF0EE',
  income: '#078450',
  warning: '#A65B00',
  warningLight: '#FFF3DF',
  onPrimary: '#FFFFFF',
  onExpense: '#FFFFFF',

  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F5F6F8',
  border: '#EAEDF1',

  textPrimary: '#171C23',
  textSecondary: '#626C79',
  textHint: '#6D7785',
  textPlaceholder: '#737D8A',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.5)',
};

// 深色主题 (方案 B - 深灰风格)
const DarkColors = {
  primary: '#4BD894',
  primaryDark: '#34BA7D',
  primaryLight: '#1D352A',

  expense: '#F48C86',
  expenseLight: '#382827',
  income: '#4BD894',
  warning: '#F0B966',
  warningLight: '#382F21',
  onPrimary: '#12271D',
  onExpense: '#301916',

  background: '#171A1E',
  surface: '#171A1E',
  surfaceMuted: '#22272E',
  border: '#2C323B',

  textPrimary: '#F2F4F7',
  textSecondary: '#ACB5C2',
  textHint: '#9BA6B5',
  textPlaceholder: '#96A1B0',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.7)',
};

export type ThemeColors = typeof LightColors;

export const themes: Record<string, ThemeColors> = {
  light: LightColors,
  dark: DarkColors,
};

export type ThemeMode = 'light' | 'dark' | 'auto';

// 向后兼容：默认导出浅色主题
export const Colors = LightColors;
