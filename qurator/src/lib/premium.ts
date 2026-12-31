export const FREE_VIDEO_RAW_MAX_BYTES = 250 * 1024 * 1024;
export const PREMIUM_VIDEO_RAW_MAX_BYTES = 1024 * 1024 * 1024;

export function hasActivePremium(profile: {
  has_lifetime_premium?: boolean | null;
  subscription_tier?: string | null;
  subscription_expires_at?: string | null;
}): boolean {
  if (profile.has_lifetime_premium) return true;
  if (profile.subscription_tier !== 'premium' || !profile.subscription_expires_at) return false;
  return new Date(profile.subscription_expires_at).getTime() > Date.now();
}

export function videoRawMaxBytes(isPremium: boolean): number {
  return isPremium ? PREMIUM_VIDEO_RAW_MAX_BYTES : FREE_VIDEO_RAW_MAX_BYTES;
}

export function videoRawMaxLabel(isPremium: boolean): string {
  return isPremium ? '1 GB' : '250 MB';
}

export const PREMIUM_FEATURES = [
  {
    category: 'Qurator',
    title: 'Up to 35% off tutorials',
    description: 'Get up to 35% off paid Qurator tutorials with Premium. T&C apply.',
  },
  {
    category: 'Qurator',
    title: 'Larger video uploads',
    description: 'Upload videos up to 1 GB (free users: 250 MB).',
  },
  {
    category: 'Qurator',
    title: 'Video splitting',
    description: 'Split long videos into segments, each becoming its own tutorial step.',
  },
  {
    category: 'Qurator',
    title: 'Tutorial analytics',
    description: 'See play counts, ratings, and trends for every tutorial you publish.',
  },
  {
    category: 'Quobby App',
    title: 'Unlimited decks & cards',
    description: 'Create as many flashcard decks and cards as you need.',
  },
  {
    category: 'Quobby App',
    title: 'Unlimited notes',
    description: 'Write and store unlimited handwritten notes with every pen, highlighter, shape and template.',
  },
  {
    category: 'Quobby App',
    title: 'Unlimited mind maps',
    description: 'Create unlimited mind maps, and open, edit and sync them on a larger canvas in the browser.',
  },
  {
    category: 'Quobby App',
    title: 'Cloud sync',
    description: 'Sync your decks, notes, mind maps and progress across all your devices.',
  },
  {
    category: 'Quobby App',
    title: 'Classroom',
    description: 'Create and join classrooms: share decks, set quizzes and maths tasks, and track progress in the app and on the web.',
  },
  {
    category: 'Quobby App',
    title: 'AI vocabulary generation',
    description: 'AI-powered sentence and vocabulary flashcard generation for language decks.',
  },
  {
    category: 'Quobby App',
    title: 'Unlimited document scans',
    description: 'Scan and store unlimited documents with 50 MB uploads.',
  },
  {
    category: 'Quobby App',
    title: 'AI document flashcards',
    description: 'Auto-generate flashcards from scanned documents using AI.',
  },
  {
    category: 'Quobby App',
    title: 'Profile customization',
    description: 'Custom avatar and name colours.',
  },
  {
    category: 'Quobby App',
    title: 'Streak saves & shields',
    description: '3 streak saves and 3 streak shields to protect your progress.',
  },
  {
    category: 'Quobby App',
    title: 'Premium customer support',
    description: 'Get priority help from the Quobby team whenever you need it.',
  },
] as const;
