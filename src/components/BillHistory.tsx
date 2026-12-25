'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { FileDown, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { billRequest, downloadBillPdf } from '@/components/useBillEditor';

type Entry = {
  id: string;
  invoiceNumber: string;
  clientName: string;
  date: string;
  legacyInvoice: boolean;
};

type HistoryPage = { entries: Entry[]; next: string | null };

interface BillHistoryProps {
  endpoint: string;
  pdfEndpoint: string;
  version: number;
  selected: { id: string; invoiceNumber: string } | null;
  onOpen: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNew: () => void;
  saving: boolean;
  children: ReactNode;
}

export default function BillHistory({
  endpoint, pdfEndpoint, version, selected, onOpen, onDelete, onNew, saving, children,
}: BillHistoryProps) {
  const [page, setPage] = useState<HistoryPage>({ entries: [], next: null });
  const [listing, setListing] = useState(true);
  const [listError, setListError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loadedVersion, setLoadedVersion] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    billRequest(endpoint, { signal: controller.signal })
      .then((response) => response.json())
      .then((data: HistoryPage) => {
        setPage(data);
        setListError('');
        setLoadedVersion(version);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setListError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setListing(false);
      });
    return () => controller.abort();
  }, [endpoint, retry, version]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The bill action failed.');
    } finally {
      setBusy(false);
    }
  }

  function loadOlder() {
    const before = page.next;
    if (!before) return;
    void run(async () => {
      const response = await billRequest(`${endpoint}?before=${encodeURIComponent(before)}`);
      const older: HistoryPage = await response.json();
      setPage((current) => ({ next: older.next, entries: [...current.entries, ...older.entries] }));
    });
  }

  function remove(entry: Entry) {
    if (!window.confirm(`Delete ${entry.invoiceNumber} for ${entry.clientName}?`)) return;
    void run(async () => {
      await onDelete(entry.id);
      setPage((current) => ({ ...current, entries: current.entries.filter((bill) => bill.id !== entry.id) }));
      toast.success(`Deleted ${entry.invoiceNumber}.`);
    });
  }

  const disabled = busy || saving;

  return (
    <div className="mx-auto grid max-w-[84rem] items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside aria-label="Saved bills" className="flex min-w-0 flex-col rounded-lg border border-gray-200 bg-white p-4 shadow-sm lg:sticky lg:top-4 lg:max-h-[max(16rem,calc(100dvh-10rem))]">
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
          <h2 className="font-semibold text-gray-900">Saved bills</h2>
          <button type="button" disabled={disabled} onClick={onNew} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50">
            <Plus size={16} aria-hidden="true" /> New bill
          </button>
        </div>
        {listing && <p className="text-sm text-gray-500" role="status">Loading saved bills...</p>}
        {listError && (
          <div role="alert" className="space-y-2 text-sm text-red-700">
            <p>{listError}</p>
            <button type="button" className="underline" onClick={() => { setListing(true); setRetry((value) => value + 1); }}>
              Retry
            </button>
          </div>
        )}
        {!listing && !listError && page.entries.length === 0 && (
          <p className="text-sm text-gray-600">No saved bills yet.</p>
        )}
        <ul aria-label="Bill history" tabIndex={page.entries.length > 0 ? 0 : undefined} className="min-h-0 max-h-56 space-y-2 overflow-y-auto overscroll-y-contain rounded-sm pr-2 focus-visible:outline-2 focus-visible:outline-blue-600 [scrollbar-width:thin] [scrollbar-color:var(--color-slate-400)_transparent] lg:max-h-none">
          {page.entries.map((entry) => (
            <li key={entry.id} className={selected?.id === entry.id ? 'rounded-md border border-blue-300 bg-blue-50 p-2' : 'rounded-md border border-gray-200 p-2'}>
              <button
                type="button"
                disabled={disabled}
                aria-current={selected?.id === entry.id ? 'true' : undefined}
                onClick={() => void run(() => onOpen(entry.id))}
                className="block w-full break-words text-left text-sm hover:text-blue-700 disabled:opacity-50"
              >
                <span className="block font-semibold">{entry.invoiceNumber}</span>
                {entry.clientName?.trim() && entry.clientName.trim() !== '-' && (
                  <span className="block text-gray-700">{entry.clientName}</span>
                )}
                <span className="block text-xs text-gray-600">{entry.date}{entry.legacyInvoice && ' · Legacy invoice'}</span>
              </button>
              <div className="mt-2 flex gap-2 text-xs">
                <button type="button" disabled={disabled} onClick={() => void run(() => downloadBillPdf(pdfEndpoint, entry.id, entry.invoiceNumber))} aria-label={`Download PDF for ${entry.invoiceNumber}`} className="inline-flex items-center gap-1 rounded px-1 py-1 text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                  <FileDown size={14} aria-hidden="true" /> PDF
                </button>
                <button type="button" disabled={disabled} onClick={() => remove(entry)} aria-label={`Delete ${entry.invoiceNumber}`} className="inline-flex items-center gap-1 rounded px-1 py-1 text-red-700 hover:bg-red-100 disabled:opacity-50">
                  <Trash2 size={14} aria-hidden="true" /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
        {page.next && !listError && (
          <button type="button" disabled={disabled || loadedVersion !== version} onClick={loadOlder} className="mt-3 shrink-0 self-start rounded-md px-2 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50">
            Load older bills
          </button>
        )}
      </aside>
      <fieldset disabled={busy || saving} className="min-w-0">
        {selected && (
          <p role="status" className="mb-4 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900">
            Editing {selected.invoiceNumber}
          </p>
        )}
        {children}
      </fieldset>
    </div>
  );
}
