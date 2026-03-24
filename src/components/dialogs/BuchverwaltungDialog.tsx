import { useState, useEffect, useRef, useCallback } from 'react';
import type { Buchverwaltung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId, createRecordUrl, cleanFieldsForApi, uploadFile, getUserProfile } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { IconCamera, IconCircleCheck, IconFileText, IconLoader2, IconPhotoPlus, IconSparkles, IconUpload, IconX } from '@tabler/icons-react';
import { fileToDataUri, extractFromPhoto, extractPhotoMeta, reverseGeocode, dataUriToBlob } from '@/lib/ai';
import { lookupKey, lookupKeys } from '@/lib/formatters';

interface BuchverwaltungDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (fields: Buchverwaltung['fields']) => Promise<void>;
  defaultValues?: Buchverwaltung['fields'];
  enablePhotoScan?: boolean;
  enablePhotoLocation?: boolean;
}

export function BuchverwaltungDialog({ open, onClose, onSubmit, defaultValues, enablePhotoScan = false, enablePhotoLocation = true }: BuchverwaltungDialogProps) {
  const [fields, setFields] = useState<Partial<Buchverwaltung['fields']>>({});
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [usePersonalInfo, setUsePersonalInfo] = useState(() => {
    try { return localStorage.getItem('ai-use-personal-info') === 'true'; } catch { return false; }
  });
  const [showProfileInfo, setShowProfileInfo] = useState(false);
  const [profileData, setProfileData] = useState<Record<string, unknown> | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setFields(defaultValues ?? {});
      setPreview(null);
      setScanSuccess(false);
    }
  }, [open, defaultValues]);
  useEffect(() => {
    try { localStorage.setItem('ai-use-personal-info', String(usePersonalInfo)); } catch {}
  }, [usePersonalInfo]);
  async function handleShowProfileInfo() {
    if (showProfileInfo) { setShowProfileInfo(false); return; }
    setProfileLoading(true);
    try {
      const p = await getUserProfile();
      setProfileData(p);
    } catch {
      setProfileData(null);
    } finally {
      setProfileLoading(false);
      setShowProfileInfo(true);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const clean = cleanFieldsForApi({ ...fields }, 'buchverwaltung');
      await onSubmit(clean as Buchverwaltung['fields']);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoScan(file: File) {
    setScanning(true);
    setScanSuccess(false);
    try {
      const [uri, meta] = await Promise.all([fileToDataUri(file), extractPhotoMeta(file)]);
      if (file.type.startsWith('image/')) setPreview(uri);
      const gps = enablePhotoLocation ? meta?.gps ?? null : null;
      const parts: string[] = [];
      let geoAddr = '';
      if (gps) {
        geoAddr = await reverseGeocode(gps.latitude, gps.longitude);
        parts.push(`Location coordinates: ${gps.latitude}, ${gps.longitude}`);
        if (geoAddr) parts.push(`Reverse-geocoded address: ${geoAddr}`);
      }
      if (meta?.dateTime) {
        parts.push(`Date taken: ${meta.dateTime.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3')}`);
      }
      const contextParts: string[] = [];
      if (parts.length) {
        contextParts.push(`<photo-metadata>\nThe following metadata was extracted from the photo\'s EXIF data:\n${parts.join('\n')}\n</photo-metadata>`);
      }
      if (usePersonalInfo) {
        try {
          const profile = await getUserProfile();
          contextParts.push(`<user-profile>\nThe following is the logged-in user\'s personal information. Use this to pre-fill relevant fields like name, email, address, company etc. when appropriate:\n${JSON.stringify(profile, null, 2)}\n</user-profile>`);
        } catch (err) {
          console.warn('Failed to fetch user profile:', err);
        }
      }
      const photoContext = contextParts.length ? contextParts.join('\n') : undefined;
      const schema = `{\n  "titel": string | null, // Titel\n  "autor_vorname": string | null, // Autor Vorname\n  "autor_nachname": string | null, // Autor Nachname\n  "isbn": string | null, // ISBN\n  "verlag": string | null, // Verlag\n  "erscheinungsjahr": number | null, // Erscheinungsjahr\n  "seitenanzahl": number | null, // Seitenanzahl\n  "genre": LookupValue[] | null, // Genre (select one or more keys: "roman" | "sachbuch" | "fantasy" | "science_fiction" | "krimi" | "thriller" | "biografie" | "geschichte" | "philosophie" | "lyrik" | "kinder_jugendbuch" | "sonstiges") mapping: roman=Roman, sachbuch=Sachbuch, fantasy=Fantasy, science_fiction=Science-Fiction, krimi=Krimi, thriller=Thriller, biografie=Biografie, geschichte=Geschichte, philosophie=Philosophie, lyrik=Lyrik, kinder_jugendbuch=Kinder- und Jugendbuch, sonstiges=Sonstiges\n  "kaufdatum": string | null, // YYYY-MM-DD\n  "kaufpreis": number | null, // Kaufpreis (€)\n  "buchformat": LookupValue | null, // Format (select one key: "taschenbuch" | "hardcover" | "ebook" | "hoerbuch") mapping: taschenbuch=Taschenbuch, hardcover=Hardcover, ebook=E-Book, hoerbuch=Hörbuch\n  "lesestatus": LookupValue | null, // Lesestatus (select one key: "ungelesen" | "wird_gelesen" | "abgebrochen" | "gelesen") mapping: ungelesen=Ungelesen, wird_gelesen=Wird gerade gelesen, abgebrochen=Abgebrochen, gelesen=Gelesen\n  "startdatum": string | null, // YYYY-MM-DD\n  "enddatum": string | null, // YYYY-MM-DD\n  "aktuelle_seite": number | null, // Aktuelle Seite\n  "bewertung": LookupValue | null, // Bewertung (select one key: "eins" | "zwei" | "drei" | "vier" | "fuenf") mapping: eins=★☆☆☆☆ (1/5), zwei=★★☆☆☆ (2/5), drei=★★★☆☆ (3/5), vier=★★★★☆ (4/5), fuenf=★★★★★ (5/5)\n  "notizen": string | null, // Notizen\n}`;
      const raw = await extractFromPhoto<Record<string, unknown>>(uri, schema, photoContext, DIALOG_INTENT);
      setFields(prev => {
        const merged = { ...prev } as Record<string, unknown>;
        function matchName(name: string, candidates: string[]): boolean {
          const n = name.toLowerCase().trim();
          return candidates.some(c => c.toLowerCase().includes(n) || n.includes(c.toLowerCase()));
        }
        for (const [k, v] of Object.entries(raw)) {
          if (v != null) merged[k] = v;
        }
        return merged as Partial<Buchverwaltung['fields']>;
      });
      // Upload scanned file to file fields
      if (file.type.startsWith('image/') || file.type === 'application/pdf') {
        try {
          const blob = dataUriToBlob(uri);
          const fileUrl = await uploadFile(blob, file.name);
          setFields(prev => ({ ...prev, cover: fileUrl }));
        } catch (uploadErr) {
          console.error('File upload failed:', uploadErr);
        }
      }
      setScanSuccess(true);
      setTimeout(() => setScanSuccess(false), 3000);
    } catch (err) {
      console.error('Scan failed:', err);
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handlePhotoScan(f);
    e.target.value = '';
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type === 'application/pdf')) {
      handlePhotoScan(file);
    }
  }, []);

  const DIALOG_INTENT = defaultValues ? 'Edit Buchverwaltung' : 'New Buchverwaltung';

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{DIALOG_INTENT}</DialogTitle>
        </DialogHeader>

        {enablePhotoScan && (
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <div>
              <div className="flex items-center gap-1.5 font-medium">
                <IconSparkles className="h-4 w-4 text-primary" />
                AI Assistant
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Understands your photos / documents and fills everything out for you</p>
            </div>
            <div className="flex items-start gap-2 pl-0.5">
              <Checkbox
                id="ai-use-personal-info"
                checked={usePersonalInfo}
                onCheckedChange={(v) => setUsePersonalInfo(!!v)}
                className="mt-0.5"
              />
              <span className="text-xs text-muted-foreground leading-snug">
                <Label htmlFor="ai-use-personal-info" className="text-xs font-normal text-muted-foreground cursor-pointer inline">
                  AI assistant may use my personal information
                </Label>
                {' '}
                <button type="button" onClick={handleShowProfileInfo} className="text-xs text-primary hover:underline whitespace-nowrap">
                  {profileLoading ? 'Loading...' : '(more info)'}
                </button>
              </span>
            </div>
            {showProfileInfo && (
              <div className="rounded-md border bg-muted/50 p-2 text-xs max-h-40 overflow-y-auto">
                <p className="font-medium mb-1">The following info about you can be used by the AI:</p>
                {profileData ? Object.values(profileData).map((v, i) => (
                  <span key={i}>{i > 0 && ", "}{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
                )) : (
                  <span className="text-muted-foreground">Could not load profile</span>
                )}
              </div>
            )}

            <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileSelect} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileSelect} />

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !scanning && fileInputRef.current?.click()}
              className={`
                relative rounded-xl border-2 border-dashed transition-all duration-200 cursor-pointer
                ${scanning
                  ? 'border-primary/40 bg-primary/5'
                  : scanSuccess
                    ? 'border-green-500/40 bg-green-50/50 dark:bg-green-950/20'
                    : dragOver
                      ? 'border-primary bg-primary/10 scale-[1.01]'
                      : 'border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50'
                }
              `}
            >
              {scanning ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
                    <IconLoader2 className="h-7 w-7 text-primary animate-spin" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium">AI analyzing...</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Fields will be filled automatically</p>
                  </div>
                </div>
              ) : scanSuccess ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                    <IconCircleCheck className="h-7 w-7 text-green-600 dark:text-green-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-green-700 dark:text-green-400">Fields filled!</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Review the values and adjust if needed</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-primary/8 flex items-center justify-center">
                    <IconPhotoPlus className="h-7 w-7 text-primary/70" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium">Drop your photo or document here or browse</p>
                  </div>
                </div>
              )}

              {preview && !scanning && (
                <div className="absolute top-2 right-2">
                  <div className="relative group">
                    <img src={preview} alt="" className="h-10 w-10 rounded-md object-cover border shadow-sm" />
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setPreview(null); }}
                      className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-muted-foreground/80 text-white flex items-center justify-center"
                    >
                      <IconX className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => { e.stopPropagation(); cameraInputRef.current?.click(); }}>
                <IconCamera className="h-3.5 w-3.5 mr-1.5" />Camera
              </Button>
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                <IconUpload className="h-3.5 w-3.5 mr-1.5" />Choose photo
              </Button>
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => {
                  e.stopPropagation();
                  if (fileInputRef.current) {
                    fileInputRef.current.accept = 'application/pdf,.pdf';
                    fileInputRef.current.click();
                    setTimeout(() => { if (fileInputRef.current) fileInputRef.current.accept = 'image/*,application/pdf'; }, 100);
                  }
                }}>
                <IconFileText className="h-3.5 w-3.5 mr-1.5" />Document
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="titel">Titel</Label>
            <Input
              id="titel"
              value={fields.titel ?? ''}
              onChange={e => setFields(f => ({ ...f, titel: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="autor_vorname">Autor Vorname</Label>
            <Input
              id="autor_vorname"
              value={fields.autor_vorname ?? ''}
              onChange={e => setFields(f => ({ ...f, autor_vorname: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="autor_nachname">Autor Nachname</Label>
            <Input
              id="autor_nachname"
              value={fields.autor_nachname ?? ''}
              onChange={e => setFields(f => ({ ...f, autor_nachname: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="isbn">ISBN</Label>
            <Input
              id="isbn"
              value={fields.isbn ?? ''}
              onChange={e => setFields(f => ({ ...f, isbn: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="verlag">Verlag</Label>
            <Input
              id="verlag"
              value={fields.verlag ?? ''}
              onChange={e => setFields(f => ({ ...f, verlag: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="erscheinungsjahr">Erscheinungsjahr</Label>
            <Input
              id="erscheinungsjahr"
              type="number"
              value={fields.erscheinungsjahr ?? ''}
              onChange={e => setFields(f => ({ ...f, erscheinungsjahr: e.target.value ? Number(e.target.value) : undefined }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="seitenanzahl">Seitenanzahl</Label>
            <Input
              id="seitenanzahl"
              type="number"
              value={fields.seitenanzahl ?? ''}
              onChange={e => setFields(f => ({ ...f, seitenanzahl: e.target.value ? Number(e.target.value) : undefined }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="genre">Genre</Label>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_roman"
                  checked={lookupKeys(fields.genre).includes('roman')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'roman'] : current.filter(k => k !== 'roman');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_roman" className="font-normal">Roman</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_sachbuch"
                  checked={lookupKeys(fields.genre).includes('sachbuch')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'sachbuch'] : current.filter(k => k !== 'sachbuch');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_sachbuch" className="font-normal">Sachbuch</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_fantasy"
                  checked={lookupKeys(fields.genre).includes('fantasy')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'fantasy'] : current.filter(k => k !== 'fantasy');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_fantasy" className="font-normal">Fantasy</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_science_fiction"
                  checked={lookupKeys(fields.genre).includes('science_fiction')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'science_fiction'] : current.filter(k => k !== 'science_fiction');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_science_fiction" className="font-normal">Science-Fiction</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_krimi"
                  checked={lookupKeys(fields.genre).includes('krimi')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'krimi'] : current.filter(k => k !== 'krimi');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_krimi" className="font-normal">Krimi</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_thriller"
                  checked={lookupKeys(fields.genre).includes('thriller')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'thriller'] : current.filter(k => k !== 'thriller');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_thriller" className="font-normal">Thriller</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_biografie"
                  checked={lookupKeys(fields.genre).includes('biografie')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'biografie'] : current.filter(k => k !== 'biografie');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_biografie" className="font-normal">Biografie</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_geschichte"
                  checked={lookupKeys(fields.genre).includes('geschichte')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'geschichte'] : current.filter(k => k !== 'geschichte');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_geschichte" className="font-normal">Geschichte</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_philosophie"
                  checked={lookupKeys(fields.genre).includes('philosophie')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'philosophie'] : current.filter(k => k !== 'philosophie');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_philosophie" className="font-normal">Philosophie</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_lyrik"
                  checked={lookupKeys(fields.genre).includes('lyrik')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'lyrik'] : current.filter(k => k !== 'lyrik');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_lyrik" className="font-normal">Lyrik</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_kinder_jugendbuch"
                  checked={lookupKeys(fields.genre).includes('kinder_jugendbuch')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'kinder_jugendbuch'] : current.filter(k => k !== 'kinder_jugendbuch');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_kinder_jugendbuch" className="font-normal">Kinder- und Jugendbuch</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="genre_sonstiges"
                  checked={lookupKeys(fields.genre).includes('sonstiges')}
                  onCheckedChange={(checked) => {
                    setFields(f => {
                      const current = lookupKeys(f.genre);
                      const next = checked ? [...current, 'sonstiges'] : current.filter(k => k !== 'sonstiges');
                      return { ...f, genre: next.length ? next as any : undefined };
                    });
                  }}
                />
                <Label htmlFor="genre_sonstiges" className="font-normal">Sonstiges</Label>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="kaufdatum">Kaufdatum</Label>
            <Input
              id="kaufdatum"
              type="date"
              value={fields.kaufdatum ?? ''}
              onChange={e => setFields(f => ({ ...f, kaufdatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="kaufpreis">Kaufpreis (€)</Label>
            <Input
              id="kaufpreis"
              type="number"
              value={fields.kaufpreis ?? ''}
              onChange={e => setFields(f => ({ ...f, kaufpreis: e.target.value ? Number(e.target.value) : undefined }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="buchformat">Format</Label>
            <Select
              value={lookupKey(fields.buchformat) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, buchformat: v === 'none' ? undefined : v as any }))}
            >
              <SelectTrigger id="buchformat"><SelectValue placeholder="Select..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="taschenbuch">Taschenbuch</SelectItem>
                <SelectItem value="hardcover">Hardcover</SelectItem>
                <SelectItem value="ebook">E-Book</SelectItem>
                <SelectItem value="hoerbuch">Hörbuch</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="lesestatus">Lesestatus</Label>
            <Select
              value={lookupKey(fields.lesestatus) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, lesestatus: v === 'none' ? undefined : v as any }))}
            >
              <SelectTrigger id="lesestatus"><SelectValue placeholder="Select..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="ungelesen">Ungelesen</SelectItem>
                <SelectItem value="wird_gelesen">Wird gerade gelesen</SelectItem>
                <SelectItem value="abgebrochen">Abgebrochen</SelectItem>
                <SelectItem value="gelesen">Gelesen</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="startdatum">Startdatum (Lesen begonnen)</Label>
            <Input
              id="startdatum"
              type="date"
              value={fields.startdatum ?? ''}
              onChange={e => setFields(f => ({ ...f, startdatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="enddatum">Enddatum (Lesen beendet)</Label>
            <Input
              id="enddatum"
              type="date"
              value={fields.enddatum ?? ''}
              onChange={e => setFields(f => ({ ...f, enddatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="aktuelle_seite">Aktuelle Seite</Label>
            <Input
              id="aktuelle_seite"
              type="number"
              value={fields.aktuelle_seite ?? ''}
              onChange={e => setFields(f => ({ ...f, aktuelle_seite: e.target.value ? Number(e.target.value) : undefined }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bewertung">Bewertung</Label>
            <Select
              value={lookupKey(fields.bewertung) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, bewertung: v === 'none' ? undefined : v as any }))}
            >
              <SelectTrigger id="bewertung"><SelectValue placeholder="Select..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="eins">★☆☆☆☆ (1/5)</SelectItem>
                <SelectItem value="zwei">★★☆☆☆ (2/5)</SelectItem>
                <SelectItem value="drei">★★★☆☆ (3/5)</SelectItem>
                <SelectItem value="vier">★★★★☆ (4/5)</SelectItem>
                <SelectItem value="fuenf">★★★★★ (5/5)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="notizen">Notizen</Label>
            <Textarea
              id="notizen"
              value={fields.notizen ?? ''}
              onChange={e => setFields(f => ({ ...f, notizen: e.target.value }))}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cover">Cover-Bild</Label>
            {fields.cover ? (
              <div className="flex items-center gap-3 rounded-lg border p-2">
                <div className="relative h-14 w-14 shrink-0 rounded-md bg-muted overflow-hidden">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <IconFileText size={20} className="text-muted-foreground" />
                  </div>
                  <img
                    src={fields.cover}
                    alt=""
                    className="relative h-full w-full object-cover"
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate text-foreground">{fields.cover.split("/").pop()}</p>
                  <div className="flex gap-2 mt-1">
                    <label
                      className="text-xs text-primary hover:underline cursor-pointer"
                    >
                      Change
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const fileUrl = await uploadFile(file, file.name);
                            setFields(f => ({ ...f, cover: fileUrl }));
                          } catch (err) { console.error('Upload failed:', err); }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-destructive"
                      onClick={() => setFields(f => ({ ...f, cover: undefined }))}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-muted-foreground/25 p-4 cursor-pointer hover:border-primary/50 hover:bg-muted/50 transition-colors"
              >
                <IconUpload size={20} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Upload file</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const fileUrl = await uploadFile(file, file.name);
                      setFields(f => ({ ...f, cover: fileUrl }));
                    } catch (err) { console.error('Upload failed:', err); }
                  }}
                />
              </label>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : defaultValues ? 'Save' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}