import type { LocalizedText } from '@ai-game-factory/gdl';

export const BUILTIN_UI_STRINGS: Record<string, Record<string, string>> = {
  en: {
    start: 'Start Game',
    playAgain: 'Play Again',
    score: 'Score',
    bestScore: 'Best',
    paused: 'Paused',
    resume: 'Resume',
    menu: 'Main Menu',
    share: 'Share',
    copied: 'Link Copied!',
    soundOn: 'Sound: ON',
    soundOff: 'Sound: OFF',
    question: 'Question',
    correct: 'Correct!',
    wrong: 'Not quite!',
    timeUp: "Time's up!",
    streak: 'Streak',
    resultsTitle: 'Game Complete!',
    gameOver: 'Game Over',
    victory: 'Victory!',
    howToPlay: 'How to Play',
    settings: 'Settings',
    restart: 'Restart',
    musicVolume: 'Music',
    sfxVolume: 'SFX',
    fullscreen: 'Fullscreen',
    close: 'Close',
    controls: 'Controls',
    language: 'Language',
  },
  hi: {
    start: 'खेल शुरू करें',
    playAgain: 'फिर से खेलें',
    score: 'स्कोर',
    bestScore: 'सर्वश्रेष्ठ',
    paused: 'रुका हुआ',
    resume: 'जारी रखें',
    menu: 'मुख्य मेनू',
    share: 'शेयर करें',
    copied: 'लिंक कॉपी हुआ!',
    soundOn: 'आवाज़: चालू',
    soundOff: 'आवाज़: बंद',
    question: 'प्रश्न',
    correct: 'सही जवाब!',
    wrong: 'गलत जवाब!',
    timeUp: 'समय समाप्त!',
    streak: 'लगातार सही',
    resultsTitle: 'खेल समाप्त!',
    gameOver: 'खेल हार गए',
    victory: 'जीत गए!',
    howToPlay: 'कैसे खेलें',
    settings: 'सेटिंग्स',
    restart: 'पुनः शुरू करें',
    musicVolume: 'संगीत',
    sfxVolume: 'ध्वनि',
    fullscreen: 'फुलस्क्रीन',
    close: 'बंद करें',
    controls: 'नियंत्रण',
    language: 'भाषा',
  },
};

export function resolveLocalizedText(
  value: LocalizedText | undefined,
  locale: string,
  fallbackLocale = 'en',
): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  return (
    value[locale] ??
    value[fallbackLocale] ??
    Object.values(value)[0] ??
    ''
  );
}

export function getUiString(
  key: string,
  locale: string,
  specStrings?: Record<string, Record<string, string>>,
  fallbackLocale = 'en',
): string {
  return (
    specStrings?.[locale]?.[key] ??
    specStrings?.[fallbackLocale]?.[key] ??
    BUILTIN_UI_STRINGS[locale]?.[key] ??
    BUILTIN_UI_STRINGS[fallbackLocale]?.[key] ??
    key
  );
}

