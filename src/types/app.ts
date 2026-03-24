// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export interface Buchverwaltung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    titel?: string;
    autor_vorname?: string;
    autor_nachname?: string;
    isbn?: string;
    verlag?: string;
    erscheinungsjahr?: number;
    seitenanzahl?: number;
    genre?: LookupValue[];
    kaufdatum?: string; // Format: YYYY-MM-DD oder ISO String
    kaufpreis?: number;
    buchformat?: LookupValue;
    lesestatus?: LookupValue;
    startdatum?: string; // Format: YYYY-MM-DD oder ISO String
    enddatum?: string; // Format: YYYY-MM-DD oder ISO String
    aktuelle_seite?: number;
    bewertung?: LookupValue;
    notizen?: string;
    cover?: string;
  };
}

export const APP_IDS = {
  BUCHVERWALTUNG: '69c26515975d0493386d4f8e',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  buchverwaltung: {
    genre: [{ key: "roman", label: "Roman" }, { key: "sachbuch", label: "Sachbuch" }, { key: "fantasy", label: "Fantasy" }, { key: "science_fiction", label: "Science-Fiction" }, { key: "krimi", label: "Krimi" }, { key: "thriller", label: "Thriller" }, { key: "biografie", label: "Biografie" }, { key: "geschichte", label: "Geschichte" }, { key: "philosophie", label: "Philosophie" }, { key: "lyrik", label: "Lyrik" }, { key: "kinder_jugendbuch", label: "Kinder- und Jugendbuch" }, { key: "sonstiges", label: "Sonstiges" }],
    buchformat: [{ key: "taschenbuch", label: "Taschenbuch" }, { key: "hardcover", label: "Hardcover" }, { key: "ebook", label: "E-Book" }, { key: "hoerbuch", label: "Hörbuch" }],
    lesestatus: [{ key: "ungelesen", label: "Ungelesen" }, { key: "wird_gelesen", label: "Wird gerade gelesen" }, { key: "abgebrochen", label: "Abgebrochen" }, { key: "gelesen", label: "Gelesen" }],
    bewertung: [{ key: "eins", label: "★☆☆☆☆ (1/5)" }, { key: "zwei", label: "★★☆☆☆ (2/5)" }, { key: "drei", label: "★★★☆☆ (3/5)" }, { key: "vier", label: "★★★★☆ (4/5)" }, { key: "fuenf", label: "★★★★★ (5/5)" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'buchverwaltung': {
    'titel': 'string/text',
    'autor_vorname': 'string/text',
    'autor_nachname': 'string/text',
    'isbn': 'string/text',
    'verlag': 'string/text',
    'erscheinungsjahr': 'number',
    'seitenanzahl': 'number',
    'genre': 'multiplelookup/checkbox',
    'kaufdatum': 'date/date',
    'kaufpreis': 'number',
    'buchformat': 'lookup/radio',
    'lesestatus': 'lookup/radio',
    'startdatum': 'date/date',
    'enddatum': 'date/date',
    'aktuelle_seite': 'number',
    'bewertung': 'lookup/radio',
    'notizen': 'string/textarea',
    'cover': 'file',
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateBuchverwaltung = StripLookup<Buchverwaltung['fields']>;