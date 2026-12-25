'use client';

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import type { ClientFormData } from '@/components/ClientDetails';
import type { BillKind, Issuer } from '@/lib/bill-records';

type Row = { id: string; hsn?: string };
type SavedBill = { id: string; invoiceNumber: string; revision: number };
type BillForm<T extends Row> = SavedBill & ClientFormData & { items: Omit<T, 'id'>[] };

export async function billRequest(url: string, options?: RequestInit) {
  const response = await fetch(url, { ...options, cache: 'no-store' });
  if (response.ok) return response;
  const result = await response.json().catch(() => null);
  const message = response.status === 401
    ? 'Your session expired. Reload the page to sign in again.'
    : result?.message || 'The bill request failed. Please try again.';
  throw new Error(message);
}

export async function downloadBillPdf(endpoint: string, id: string, invoiceNumber: string) {
  const response = await billRequest(`${endpoint}?id=${encodeURIComponent(id)}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || `${invoiceNumber}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function useBillEditor<T extends Row>(
  issuer: Issuer,
  kind: BillKind,
  saveEndpoint: string,
  pdfEndpoint: string,
) {
  const [selected, setSelected] = useState<SavedBill | null>(null);
  const [initial, setInitial] = useState<{ client: ClientFormData; items: T[] }>();
  const [formKey, setFormKey] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const historyEndpoint = `/api/documents/${issuer}/${kind}`;

  async function openBill(id: string) {
    const response = await billRequest(`${historyEndpoint}?id=${encodeURIComponent(id)}`);
    const saved: BillForm<T> = await response.json();
    const [day, month, year] = saved.date?.split('/') ?? [];
    const date = year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : saved.date;
    setInitial({
      client: {
        date: date || '',
        clientName: saved.clientName ?? '',
        clientAddress: saved.clientAddress ?? '',
        email: saved.email ?? '',
        mobile: saved.mobile ?? '',
        gstin: saved.gstin ?? '',
        notes: saved.notes ?? '',
      },
      items: (saved.items ?? []).map((item, index) => ({
        ...item,
        hsn: item.hsn ?? '',
        id: `saved-${index}`,
      } as T)),
    });
    setSelected({ id: saved.id, invoiceNumber: saved.invoiceNumber, revision: saved.revision });
    setMessage(null);
    setFormKey((key) => key + 1);
  }

  function newBill() {
    setSelected(null);
    setInitial(undefined);
    setMessage(null);
    setFormKey((key) => key + 1);
  }

  async function deleteBill(id: string) {
    await billRequest(`${historyEndpoint}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (selected?.id === id) newBill();
    setHistoryVersion((version) => version + 1);
  }

  async function saveBill(payload: object, includePdf: boolean) {
    setIsProcessing(true);
    setMessage(null);
    const action = toast.loading('Saving bill...');
    let saved = false;
    try {
      const query = new URLSearchParams();
      if (kind === 'proformainvoice') query.set('variant', 'proforma');
      if (selected) {
        query.set('id', selected.id);
        query.set('revision', String(selected.revision));
      }
      const response = await billRequest(`${saveEndpoint}?${query}`, {
        method: selected ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result: SavedBill = await response.json();
      saved = true;
      setSelected(result);
      setHistoryVersion((version) => version + 1);

      if (includePdf) {
        toast.loading('Bill saved. Generating PDF...', { id: action });
        await downloadBillPdf(pdfEndpoint, result.id, result.invoiceNumber);
      }
      const success = includePdf ? `Saved ${result.invoiceNumber} and downloaded its PDF.` : `Saved ${result.invoiceNumber}.`;
      toast.success(success, { id: action });
      setMessage(success);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Please try again.';
      const failure = saved ? `Bill saved. PDF download failed. ${reason}` : reason;
      toast.error(failure, { id: action });
      setMessage(`Error: ${failure}`);
    } finally {
      setIsProcessing(false);
    }
  }

  return {
    initial, formKey, selected, isProcessing, message, saveBill,
    history: {
      endpoint: historyEndpoint,
      pdfEndpoint,
      version: historyVersion,
      selected,
      onOpen: openBill,
      onDelete: deleteBill,
      onNew: newBill,
    },
  };
}
