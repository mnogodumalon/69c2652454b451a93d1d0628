import { useState, useMemo } from 'react';
import { useDashboardData } from '@/hooks/useDashboardData';
import type { Buchverwaltung } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { BuchverwaltungDialog } from '@/components/dialogs/BuchverwaltungDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatCard } from '@/components/StatCard';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  IconAlertCircle, IconPlus, IconBook, IconBookmark, IconCheck,
  IconStarFilled, IconPencil, IconTrash, IconSearch, IconBooks,
  IconClock, IconMoodSmile,
} from '@tabler/icons-react';

const STATUS_COLUMNS = [
  { key: 'wird_gelesen', label: 'Wird gelesen', color: 'bg-amber-500', textColor: 'text-amber-700', bgLight: 'bg-amber-50', borderColor: 'border-amber-200' },
  { key: 'ungelesen', label: 'Ungelesen', color: 'bg-slate-400', textColor: 'text-slate-600', bgLight: 'bg-slate-50', borderColor: 'border-slate-200' },
  { key: 'gelesen', label: 'Gelesen', color: 'bg-emerald-500', textColor: 'text-emerald-700', bgLight: 'bg-emerald-50', borderColor: 'border-emerald-200' },
  { key: 'abgebrochen', label: 'Abgebrochen', color: 'bg-rose-400', textColor: 'text-rose-600', bgLight: 'bg-rose-50', borderColor: 'border-rose-200' },
];

const RATING_MAP: Record<string, number> = { eins: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5 };

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <IconStarFilled
          key={i}
          size={11}
          className={i <= rating ? 'text-amber-400' : 'text-muted-foreground/20'}
        />
      ))}
    </div>
  );
}

function ReadingProgress({ current, total }: { current: number; total: number }) {
  const pct = Math.min(100, Math.round((current / total) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Seite {current} / {total}</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-amber-500 rounded-full transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function BookCard({
  book,
  onEdit,
  onDelete,
}: {
  book: Buchverwaltung;
  onEdit: (b: Buchverwaltung) => void;
  onDelete: (b: Buchverwaltung) => void;
}) {
  const f = book.fields;
  const ratingKey = f.bewertung?.key;
  const rating = ratingKey ? (RATING_MAP[ratingKey] ?? 0) : 0;
  const genres = f.genre?.map(g => g.label) ?? [];
  const hasProgress = f.aktuelle_seite != null && f.seitenanzahl != null && f.seitenanzahl > 0;

  return (
    <div className="group bg-card border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col">
      {/* Cover */}
      <div className="relative w-full aspect-[2/3] bg-muted overflow-hidden shrink-0" style={{ minHeight: 120, maxHeight: 200 }}>
        {f.cover ? (
          <img src={f.cover} alt={f.titel ?? ''} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-primary/5">
            <IconBook size={40} className="text-primary/30" stroke={1.5} />
          </div>
        )}
        {/* Actions overlay */}
        <div className="absolute top-2 right-2 flex gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); onEdit(book); }}
            className="w-7 h-7 rounded-lg bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white shadow-sm transition-colors"
            title="Bearbeiten"
          >
            <IconPencil size={13} className="text-foreground" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(book); }}
            className="w-7 h-7 rounded-lg bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white shadow-sm transition-colors"
            title="Löschen"
          >
            <IconTrash size={13} className="text-destructive" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col gap-1.5 flex-1 min-w-0">
        <div className="min-w-0">
          <p className="font-semibold text-sm leading-snug line-clamp-2 text-foreground">
            {f.titel ?? 'Ohne Titel'}
          </p>
          {(f.autor_vorname || f.autor_nachname) && (
            <p className="text-xs text-muted-foreground truncate">
              {[f.autor_vorname, f.autor_nachname].filter(Boolean).join(' ')}
            </p>
          )}
        </div>

        {rating > 0 && <StarRating rating={rating} />}

        {genres.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {genres.slice(0, 2).map(g => (
              <span key={g} className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-md font-medium">
                {g}
              </span>
            ))}
            {genres.length > 2 && (
              <span className="text-xs text-muted-foreground">+{genres.length - 2}</span>
            )}
          </div>
        )}

        {hasProgress && (
          <ReadingProgress current={f.aktuelle_seite!} total={f.seitenanzahl!} />
        )}

        {f.buchformat?.label && (
          <p className="text-xs text-muted-foreground">{f.buchformat.label}</p>
        )}
      </div>
    </div>
  );
}

export default function DashboardOverview() {
  const { buchverwaltung, loading, error, fetchAll } = useDashboardData();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editBook, setEditBook] = useState<Buchverwaltung | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Buchverwaltung | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const filtered = useMemo(() => {
    let books = buchverwaltung;
    if (search.trim()) {
      const q = search.toLowerCase();
      books = books.filter(b => {
        const f = b.fields;
        return (
          f.titel?.toLowerCase().includes(q) ||
          f.autor_vorname?.toLowerCase().includes(q) ||
          f.autor_nachname?.toLowerCase().includes(q) ||
          f.verlag?.toLowerCase().includes(q) ||
          f.genre?.some(g => g.label.toLowerCase().includes(q))
        );
      });
    }
    if (activeFilter) {
      books = books.filter(b => b.fields.lesestatus?.key === activeFilter);
    }
    return books;
  }, [buchverwaltung, search, activeFilter]);

  const stats = useMemo(() => {
    const total = buchverwaltung.length;
    const gelesen = buchverwaltung.filter(b => b.fields.lesestatus?.key === 'gelesen').length;
    const wirdGelesen = buchverwaltung.filter(b => b.fields.lesestatus?.key === 'wird_gelesen').length;
    const totalPages = buchverwaltung.reduce((sum, b) => sum + (b.fields.seitenanzahl ?? 0), 0);
    return { total, gelesen, wirdGelesen, totalPages };
  }, [buchverwaltung]);

  const columnedBooks = useMemo(() => {
    return STATUS_COLUMNS.map(col => ({
      ...col,
      books: filtered.filter(b => b.fields.lesestatus?.key === col.key),
    }));
  }, [filtered]);

  const noStatusBooks = useMemo(
    () => filtered.filter(b => !b.fields.lesestatus?.key),
    [filtered]
  );

  const handleEdit = (book: Buchverwaltung) => {
    setEditBook(book);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteBuchverwaltungEntry(deleteTarget.record_id);
    fetchAll();
    setDeleteTarget(null);
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Meine Bibliothek</h1>
          <p className="text-sm text-muted-foreground">{stats.total} Bücher in deiner Sammlung</p>
        </div>
        <Button
          onClick={() => { setEditBook(null); setDialogOpen(true); }}
          className="shrink-0 gap-2"
        >
          <IconPlus size={16} />
          Buch hinzufügen
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Gesamt"
          value={String(stats.total)}
          description="Bücher"
          icon={<IconBooks size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Gelesen"
          value={String(stats.gelesen)}
          description="Abgeschlossen"
          icon={<IconCheck size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Aktuell"
          value={String(stats.wirdGelesen)}
          description="Wird gelesen"
          icon={<IconClock size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Seiten"
          value={stats.totalPages > 0 ? stats.totalPages.toLocaleString('de-DE') : '—'}
          description="Insgesamt"
          icon={<IconMoodSmile size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Search + Filter bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48 max-w-xs">
          <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buch suchen..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 h-9"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setActiveFilter(null)}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
              activeFilter === null
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            Alle ({buchverwaltung.length})
          </button>
          {STATUS_COLUMNS.map(col => {
            const count = buchverwaltung.filter(b => b.fields.lesestatus?.key === col.key).length;
            return (
              <button
                key={col.key}
                onClick={() => setActiveFilter(activeFilter === col.key ? null : col.key)}
                className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
                  activeFilter === col.key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                {col.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main content */}
      {buchverwaltung.length === 0 ? (
        <EmptyState onAdd={() => { setEditBook(null); setDialogOpen(true); }} />
      ) : filtered.length === 0 ? (
        <div className="text-center py-24 text-muted-foreground">
          <IconSearch size={40} className="mx-auto mb-3 opacity-30" stroke={1.5} />
          <p className="font-medium">Keine Bücher gefunden</p>
          <p className="text-sm">Versuche einen anderen Suchbegriff</p>
        </div>
      ) : (
        <div className="space-y-8">
          {columnedBooks.map(col => {
            if (col.books.length === 0 && activeFilter) return null;
            if (col.books.length === 0) return null;
            return (
              <section key={col.key}>
                <div className="flex items-center gap-2 mb-4">
                  <span className={`w-2.5 h-2.5 rounded-full ${col.color} shrink-0`} />
                  <h2 className="font-semibold text-foreground">{col.label}</h2>
                  <Badge variant="secondary" className="text-xs">{col.books.length}</Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {col.books.map(book => (
                    <BookCard
                      key={book.record_id}
                      book={book}
                      onEdit={handleEdit}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              </section>
            );
          })}

          {noStatusBooks.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-4">
                <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40 shrink-0" />
                <h2 className="font-semibold text-foreground">Ohne Status</h2>
                <Badge variant="secondary" className="text-xs">{noStatusBooks.length}</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {noStatusBooks.map(book => (
                  <BookCard
                    key={book.record_id}
                    book={book}
                    onEdit={handleEdit}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Recently read section if any */}
      {!activeFilter && !search && (() => {
        const recentlyRead = buchverwaltung
          .filter(b => b.fields.lesestatus?.key === 'gelesen' && b.fields.enddatum)
          .sort((a, b) => (b.fields.enddatum ?? '').localeCompare(a.fields.enddatum ?? ''))
          .slice(0, 5);
        if (recentlyRead.length === 0) return null;
        return (
          <section className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <IconBookmark size={16} className="text-primary shrink-0" />
              <h2 className="font-semibold text-foreground">Zuletzt gelesen</h2>
            </div>
            <div className="space-y-3">
              {recentlyRead.map(book => {
                const f = book.fields;
                const ratingKey = f.bewertung?.key;
                const rating = ratingKey ? (RATING_MAP[ratingKey] ?? 0) : 0;
                return (
                  <div
                    key={book.record_id}
                    className="flex items-center gap-3 group cursor-pointer hover:bg-muted/40 rounded-xl p-2 -mx-2 transition-colors"
                    onClick={() => handleEdit(book)}
                  >
                    <div className="w-10 h-14 rounded-lg bg-muted overflow-hidden shrink-0">
                      {f.cover ? (
                        <img src={f.cover} alt={f.titel ?? ''} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <IconBook size={16} className="text-muted-foreground/50" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{f.titel ?? 'Ohne Titel'}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[f.autor_vorname, f.autor_nachname].filter(Boolean).join(' ')}
                      </p>
                      {rating > 0 && <StarRating rating={rating} />}
                    </div>
                    <div className="text-xs text-muted-foreground shrink-0">
                      {f.enddatum ? formatDate(f.enddatum) : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Dialog */}
      <BuchverwaltungDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditBook(null); }}
        onSubmit={async (fields) => {
          if (editBook) {
            await LivingAppsService.updateBuchverwaltungEntry(editBook.record_id, fields);
          } else {
            await LivingAppsService.createBuchverwaltungEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editBook?.fields}
        enablePhotoScan={AI_PHOTO_SCAN['Buchverwaltung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Buchverwaltung']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Buch löschen"
        description={`"${deleteTarget?.fields.titel ?? 'Dieses Buch'}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
        <IconBooks size={32} className="text-primary" stroke={1.5} />
      </div>
      <div>
        <h3 className="font-semibold text-foreground mb-1">Deine Bibliothek ist leer</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          Füge dein erstes Buch hinzu und beginne deine persönliche Bibliothek aufzubauen.
        </p>
      </div>
      <Button onClick={onAdd} className="gap-2">
        <IconPlus size={16} />
        Erstes Buch hinzufügen
      </Button>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-8 w-72" />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {[...Array(10)].map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">{error.message}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>Erneut versuchen</Button>
    </div>
  );
}
