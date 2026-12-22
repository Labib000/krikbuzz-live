export interface Licence {
  name: string
  url?: string
}

const GODL_INDIA = { name: 'GODL-India', url: 'https://data.gov.in/sites/default/files/Gazette_Notification_OGDL.pdf' }
const CC_BY_3 = { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0' }
const CC_BY_4 = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0' }
const CC_BY_SA_2 = { name: 'CC BY-SA 2.0', url: 'https://creativecommons.org/licenses/by-sa/2.0' }
const CC_BY_SA_4 = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0' }
const PUBLIC_DOMAIN: Licence = { name: 'Public domain' }

interface PlayerPhotoInfo {
  author: string
  licence: Licence
  source: string
}

/**
 * Players with a freely licensed photo, all from Wikimedia Commons. Everyone else gets their initials.
 * To add one: put a square 96 px file in public/images/players and its credit here.
 */
export const PLAYER_PHOTOS: Record<string, PlayerPhotoInfo> = {
  'Rohit Sharma': {
    author: 'Prime Minister’s Office, Government of India',
    licence: GODL_INDIA,
    source: 'https://commons.wikimedia.org/wiki/File:Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Shri_Rohit_Gurunath_Sharma_(Cropped).jpg',
  },
  'Quinton de Kock': {
    author: 'NAPARAZZI',
    licence: CC_BY_SA_2,
    source: 'https://commons.wikimedia.org/wiki/File:QUINTON_DE_KOCK_(15681398316).jpg',
  },
  'Suryakumar Yadav': {
    author: 'Prime Minister’s Office, Government of India',
    licence: GODL_INDIA,
    source: 'https://commons.wikimedia.org/wiki/File:Suryakumar_Yadav_in_PMO_New_Delhi.jpg',
  },
  'Tilak Varma': {
    author: 'Buchi Babu Sana',
    licence: CC_BY_4,
    source: 'https://commons.wikimedia.org/wiki/File:Tilak_Varma_in_March_2026.png',
  },
  'Will Jacks': {
    author: 'Dave Morton',
    licence: PUBLIC_DOMAIN,
    source: 'https://commons.wikimedia.org/wiki/File:4_20_Will_Jacks.jpg',
  },
  'Arshdeep Singh': {
    author: 'Prime Minister’s Office, Government of India',
    licence: GODL_INDIA,
    source: 'https://commons.wikimedia.org/wiki/File:Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Arshdeep_Singh_Family_(Cropped).jpg',
  },
  'Jasprit Bumrah': {
    author: 'Prime Minister’s Office, Government of India',
    licence: GODL_INDIA,
    source: 'https://commons.wikimedia.org/wiki/File:Jasprit_Bumrah_in_PMO_New_Delhi.jpg',
  },
  'Cameron Green': {
    author: 'EGilham',
    licence: CC_BY_SA_4,
    source: 'https://commons.wikimedia.org/wiki/File:RSA_vs_AUS_Day_4-Cameron_Green-1.jpg',
  },
  'Manish Pandey': {
    author: 'Kolkata Knight Riders (YouTube)',
    licence: CC_BY_3,
    source: 'https://commons.wikimedia.org/wiki/File:Manish_Pandey_(3).jpg',
  },
  'Ben Stokes': {
    author: 'Dave Morton',
    licence: PUBLIC_DOMAIN,
    source: 'https://commons.wikimedia.org/wiki/File:3_14_Captain_Ben_(cropped)_(cropped).jpg',
  },
  'Sunil Narine': {
    author: 'Kolkata Knight Riders (YouTube)',
    licence: CC_BY_3,
    source: 'https://commons.wikimedia.org/wiki/File:Sunil_Narine.jpg',
  },
}

/** 'Quinton de Kock' → '/images/players/quinton-de-kock.webp' */
export function photoUrl(player: string) {
  return `/images/players/${player.toLowerCase().replaceAll(' ', '-')}.webp`
}
