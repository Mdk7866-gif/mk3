'use client';

import { useMemo, useEffect, useState } from 'react';
import type { Issuer } from '@/lib/bill-issuers';

type DocumentType = 'gst' | 'invoice' | 'proformainvoice' | 'quotation' | 'quotationdiscountrate' | undefined;

interface InvoiceItem {
  no: number;
  description: string;
  hsn?: string;
  quantity: number;
  rate?: number;
  originalRate?: number;
  discountRate?: number;
  taxableAmount?: number;
  gst?: number;
  totalAmount?: number;
  amount?: number;
}

interface InvoiceData {
  verified: boolean;
  message: string;
  issuer?: string;
  documentType?: DocumentType;
  invoiceNumber: string;
  date?: string;
  clientName: string;
  clientAddress: string;
  email?: string;
  mobile?: string;
  gstin?: string;
  notes?: string;
  items?: InvoiceItem[];
  totalAmountBeforeTax?: number;
  cgst?: number;
  sgst?: number;
  totalTaxAmount?: number;
  totalAmountAfterTax?: number;
  totalAmount?: number;
  amountInWords?: string;
  createdAt?: string;
}

interface VerifyInvoicePageProps {
  issuer: Issuer;
  title?: string;
}

const toCurrency = (value?: number) => {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return '—';
  }
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const humanizeDocumentType = (type?: DocumentType) => {
  switch (type) {
    case 'gst':
      return 'GST Invoice';
    case 'invoice':
      return 'Invoice';
    case 'proformainvoice':
      return 'Proforma Invoice';
    case 'quotation':
      return 'Quotation';
    case 'quotationdiscountrate':
      return 'Quotation (Discount)';
    default:
      return 'Document';
  }
};

export default function VerifyInvoicePage({ issuer, title }: VerifyInvoicePageProps) {
  const [data, setData] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let request: AbortController | undefined;

    async function verifyLink() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const params = new URLSearchParams(window.location.hash.slice(1));
      const id = params.get('id');
      const type = params.get('type');
      const token = params.get('token');

      setData(null);
      setError('');
      if (!id || !type || !token) {
        setError('This verification link is outdated or incomplete. Ask the issuer for a fresh PDF.');
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const response = await fetch('/api/verifyqrcode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ issuer, id, type, token }),
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok) setData(result);
        else setError(result.message);
      } catch {
        if (!controller.signal.aborted) setError('Verification is temporarily unavailable.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void verifyLink();
    window.addEventListener('hashchange', verifyLink);
    return () => {
      request?.abort();
      window.removeEventListener('hashchange', verifyLink);
    };
  }, [issuer]);

  const items = useMemo<InvoiceItem[]>(() => {
    return data?.items ?? [];
  }, [data?.items]);

  // ✅ These now depend on a stable `items` reference
  const hasHsnColumn = useMemo(
    () => items.some((item) => Boolean(item.hsn)),
    [items]
  );
  const hasTaxableColumn = useMemo(
    () => items.some((item) => item.taxableAmount !== undefined),
    [items]
  );
  const hasGstColumn = useMemo(
    () => items.some((item) => item.gst !== undefined),
    [items]
  );
  const hasItemTotalColumn = useMemo(
    () => items.some((item) => item.totalAmount !== undefined),
    [items]
  );
  const hasAmountColumn = useMemo(
    () => items.some((item) => item.amount !== undefined),
    [items]
  );
  const hasDiscountRateColumn = useMemo(
    () => items.some((item) => item.originalRate !== undefined || item.discountRate !== undefined),
    [items]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-700 font-medium">
        Loading invoice details...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-red-600 font-semibold text-lg text-center px-4">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-600">No invoice data found</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-12">
      <div className="max-w-5xl mx-auto bg-white rounded-2xl shadow-md p-6 sm:p-10 border border-gray-200">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">
              {title || 'Invoice Verified'}
            </h2>
            <p className="text-sm text-gray-600">{data.message}</p>
          </div>
          <div className="text-sm text-gray-600 space-y-0.5">
            <p>
              <b>Issuer:</b>{' '}
              <span className="capitalize">{data.issuer ?? issuer}</span>
            </p>
            <p>
              <b>Document Type:</b> {humanizeDocumentType(data.documentType)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8 text-sm sm:text-base">
          <div className="space-y-1 text-gray-700">
            <h3 className="font-semibold text-lg text-gray-800 mb-2">Client Details</h3>
            <p><b>Name:</b> {data.clientName}</p>
            <p><b>Address:</b> {data.clientAddress}</p>
            {data.email && <p><b>Email:</b> {data.email}</p>}
            {data.mobile && <p><b>Mobile:</b> {data.mobile}</p>}
            {data.gstin && <p><b>GSTIN:</b> {data.gstin}</p>}
          </div>

          <div className="space-y-1 text-gray-700">
            <h3 className="font-semibold text-lg text-gray-800 mb-2">Document Info</h3>
            <p><b>No:</b> {data.invoiceNumber}</p>
            {data.date && <p><b>Date:</b> {data.date}</p>}
            {data.createdAt && (
              <p>
                <b>Created At:</b>{' '}
                {new Date(data.createdAt).toLocaleString()}
              </p>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full border border-gray-300 rounded-lg overflow-hidden text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border px-3 py-2 text-left">#</th>
                  <th className="border px-3 py-2 text-left">Description</th>
                  {hasHsnColumn && <th className="border px-3 py-2 text-center">HSN</th>}
                  <th className="border px-3 py-2 text-center">Qty</th>
                  <th className="border px-3 py-2 text-right">Rate</th>
                  {hasDiscountRateColumn && <th className="border px-3 py-2 text-right">Discount Rate</th>}
                  {hasTaxableColumn && <th className="border px-3 py-2 text-right">Taxable</th>}
                  {hasGstColumn && <th className="border px-3 py-2 text-right">GST</th>}
                  {hasItemTotalColumn && <th className="border px-3 py-2 text-right">Total</th>}
                  {hasAmountColumn && <th className="border px-3 py-2 text-right">Amount</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.no} className="border-b hover:bg-gray-50">
                    <td className="border px-3 py-2">{item.no}</td>
                    <td className="border px-3 py-2">{item.description}</td>
                    {hasHsnColumn && (
                      <td className="border px-3 py-2 text-center">{item.hsn || '—'}</td>
                    )}
                    <td className="border px-3 py-2 text-center">{item.quantity}</td>
                    <td className="border px-3 py-2 text-right">
                       {item.originalRate !== undefined ? (
                         item.originalRate === item.discountRate ? (
                           toCurrency(item.originalRate)
                         ) : (
                           <span style={{ textDecoration: 'line-through', color: '#9ca3af', fontSize: '0.85em', marginRight: 4 }}>
                             {toCurrency(item.originalRate)}
                           </span>
                         )
                       ) : (
                         toCurrency(item.rate)
                       )}
                    </td>
                    {hasDiscountRateColumn && (
                       <td className="border px-3 py-2 text-right font-semibold text-green-700">
                         {item.discountRate !== undefined && item.originalRate !== item.discountRate
                           ? toCurrency(item.discountRate)
                           : '—'}
                       </td>
                     )}
                    {hasTaxableColumn && (
                      <td className="border px-3 py-2 text-right">
                        {toCurrency(item.taxableAmount)}
                      </td>
                    )}
                    {hasGstColumn && (
                      <td className="border px-3 py-2 text-right">
                        {toCurrency(item.gst)}
                      </td>
                    )}
                    {hasItemTotalColumn && (
                      <td className="border px-3 py-2 text-right">
                        {toCurrency(item.totalAmount)}
                      </td>
                    )}
                    {hasAmountColumn && (
                      <td className="border px-3 py-2 text-right">
                        {toCurrency(item.amount)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 bg-gray-50 p-5 rounded-lg border border-gray-200 space-y-2 text-gray-700 text-sm sm:text-base">
          <h3 className="text-lg font-semibold text-gray-800 mb-1">Summary</h3>
          {data.documentType === 'gst' ? (
            <>
              <p><b>Amount Before Tax:</b> {toCurrency(data.totalAmountBeforeTax)}</p>
              <p><b>CGST:</b> {toCurrency(data.cgst)}</p>
              <p><b>SGST:</b> {toCurrency(data.sgst)}</p>
              <p><b>Total Tax:</b> {toCurrency(data.totalTaxAmount)}</p>
              <p className="text-xl font-bold mt-2">
                Total After Tax: {toCurrency(data.totalAmountAfterTax)}
              </p>
              {data.amountInWords && <p className="text-gray-600">({data.amountInWords})</p>}
            </>
          ) : data.totalAmount !== undefined ? (
            <>
              <p><b>Total Amount:</b> {toCurrency(data.totalAmount)}</p>
              {data.amountInWords && <p className="text-gray-600">({data.amountInWords})</p>}
            </>
          ) : (
            <p>This quotation does not include final totals.</p>
          )}
          {data.notes && <p className="text-gray-600"><b>Notes:</b> {data.notes}</p>}
        </div>

        <div className="mt-8 flex flex-col items-center">
          {data.verified ? (
            <p className="text-green-600 font-semibold text-lg">
              ✅ Document Verified Successfully
            </p>
          ) : (
            <p className="text-red-600 font-semibold text-lg">
              ❌ Verification Failed
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

