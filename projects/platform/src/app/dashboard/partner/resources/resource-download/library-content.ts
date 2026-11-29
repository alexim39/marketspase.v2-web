import textSource from '../../../../../../public/resource-templates/text/source.json';
import imageSource from '../../../../../../public/resource-templates/img/source.json';

export interface TextTemplate {
  /** Full source title, including the theme suffix. */
  title: string;
  /** Title without the theme suffix — used as the card headline. */
  headline: string;
  description: string;
  platforms: string[];
  theme: string;
}

export interface ImageTemplate {
  title: string;
  imageUrl: string;
  platforms: string[];
}

export interface FilterOption {
  value: string;
  count: number;
}

export const ALL_THEMES = 'All themes';
export const ALL_PLATFORMS = 'All platforms';

export const LIBRARY_PLATFORMS = [
  'WhatsApp',
  'Facebook',
  'Instagram',
  'LinkedIn',
  'Twitter',
  'TikTok',
  'Pinterest',
  'YouTube',
] as const;

const splitTitle = (title: string): { headline: string; theme: string } => {
  const value = String(title ?? '').trim();
  const parts = value.split(' - ');
  if (parts.length < 2) return { headline: value, theme: 'General' };
  return {
    headline: parts.slice(0, -1).join(' - ').trim(),
    theme: parts[parts.length - 1].trim(),
  };
};

type TextSourceItem = { title: string; description: string; platforms?: string[] };
type ImageSourceItem = { title: string; imageUrl: string; platforms?: string[] };

export const TEXT_TEMPLATES: TextTemplate[] = (textSource as TextSourceItem[]).map((item) => {
  const { headline, theme } = splitTitle(item.title);
  return {
    title: item.title,
    headline,
    theme,
    description: item.description,
    platforms: item.platforms ?? [],
  };
});

export const IMAGE_TEMPLATES: ImageTemplate[] = (imageSource as ImageSourceItem[]).map((item) => ({
  title: item.title,
  imageUrl: item.imageUrl,
  platforms: item.platforms ?? [],
}));

export const TEXT_COUNT = TEXT_TEMPLATES.length;
export const IMAGE_COUNT = IMAGE_TEMPLATES.length;

export const TEXT_THEMES: string[] = [...new Set(TEXT_TEMPLATES.map((item) => item.theme))]
  .sort((a, b) => a.localeCompare(b));

export const PLATFORM_COUNT = LIBRARY_PLATFORMS.length;
