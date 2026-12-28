import localFont from 'next/font/local'

/**
 * The site's fonts, kept in the project so a build never depends on Google Fonts being up.
 * Same files Google serves. Other alphabets are in extended.css ("Inter Ext" and so on).
 * next/font needs plain values here, so the character range is repeated instead of shared.
 */
export const barlowCondensed = localFont({
  src: [
    { path: './barlow-condensed-700-latin.woff2', weight: '700', style: 'normal' },
    { path: './barlow-condensed-900-latin.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-barlow-condensed',
  display: 'swap',
  preload: true,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }],
})

export const inter = localFont({
  src: './inter-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-inter',
  display: 'swap',
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }],
})

export const dmMono = localFont({
  src: [
    { path: './dm-mono-400-latin.woff2', weight: '400', style: 'normal' },
    { path: './dm-mono-500-latin.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-dm-mono',
  display: 'swap',
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }],
})
