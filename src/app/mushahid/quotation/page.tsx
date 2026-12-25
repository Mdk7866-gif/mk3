// src/app/mushahid/quotation/page.tsx
"use client";

import React, { useState, useCallback } from "react";
import ClientDetails, { ClientFormData } from "@/components/ClientDetails";
import ItemsDetailsQuotation, {
  QuotationItem,
} from "@/components/ItemsDetailsQuotation";
import Link from "next/link";
import { toast, Toaster } from "react-hot-toast";
import PasswordProtection from "@/components/PasswordProtection";
import BillHistory from "@/components/BillHistory";
import useBillEditor from "@/components/useBillEditor";
import defaultProducts from "../../../../default_data/mushahid-quotation-defaults.json";

const DEFAULT_ITEMS: QuotationItem[] = defaultProducts.map((item) => ({
  ...item,
  id: `default-${item.no}`,
}));

// Shape expected by /api/mushahidsavequotation
interface QuotationData {
  date: string; // DD/MM/YYYY
  clientName: string;
  clientAddress: string;
  email?: string;
  mobile?: string;
  gstin?: string;
  notes?: string;
  items: Array<{
    no: number;
    description: string;
    hsn?: string;
    quantity: number;
    rate: number;
  }>;
}

const CreateQuotationPageContent: React.FC = () => {
  const [clientData, setClientData] = useState<ClientFormData | null>(null);
  const [quotationItems, setQuotationItems] = useState<QuotationItem[]>([]);
  const editor = useBillEditor<QuotationItem>(
    "mushahid", "quotation", "/api/mushahidsavequotation", "/api/mushahidgeneratequotationpdff",
  );
  const { isProcessing, message } = editor;

  const handleClientDataChange = useCallback((data: ClientFormData) => {
    setClientData(data);
  }, []);

  const handleQuotationItemsChange = useCallback(
    (items: QuotationItem[]) => {
      setQuotationItems(items);
    },
    []
  );

  // Build & validate payload for API
  const getQuotationPayload = (): QuotationData | null => {
    if (
      !clientData ||
      !clientData.clientName ||
      !clientData.clientAddress ||
      (!clientData.email && !clientData.mobile)
    ) {
      toast.error(
        "Client Name, Address, and at least one of Email or Mobile are required.",
        { id: "quotationError" }
      );
      return null;
    }

    if (!clientData.date) {
      toast.error("Please select quotation date.", { id: "quotationError" });
      return null;
    }

    // Filter valid items
    const validItems = quotationItems.filter((item) => {
      if (item.description.trim() === "") return false;
      const qty =
        typeof item.quantity === "string"
          ? parseFloat(item.quantity)
          : item.quantity;
      const rate =
        typeof item.rate === "string" ? parseFloat(item.rate) : item.rate;
      return !!qty && qty > 0 && !!rate && rate > 0;
    });

    if (validItems.length === 0) {
      toast.error(
        "Please add at least one valid work item with description, quantity, and rate.",
        { id: "quotationError" }
      );
      return null;
    }

    // Convert date from YYYY-MM-DD to DD/MM/YYYY
    const dateParts = clientData.date.split("-");
    if (dateParts.length !== 3) {
      toast.error("Invalid date format.", { id: "quotationError" });
      return null;
    }
    const formattedDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

    return {
      date: formattedDate,
      clientName: clientData.clientName,
      clientAddress: clientData.clientAddress,
      email: clientData.email || "",
      mobile: clientData.mobile || "",
      gstin: clientData.gstin || "",
      notes: clientData.notes || "",
      items: validItems.map((item) => ({
        no: item.no,
        description: item.description,
        hsn: item.hsn || "",
        quantity:
          typeof item.quantity === "string"
            ? parseFloat(item.quantity) || 0
            : item.quantity,
        rate:
          typeof item.rate === "string"
            ? parseFloat(item.rate) || 0
            : item.rate,
      })),
    };
  };

  const handleSave = (includePdf: boolean) => {
    const payload = getQuotationPayload();
    if (payload) void editor.saveBill(payload, includePdf);
  };

  // Button disabled logic
  const hasClientBasic =
    !!clientData &&
    !!clientData.clientName &&
    !!clientData.clientAddress &&
    (!!clientData.email || !!clientData.mobile);

  const hasAnyItems = quotationItems.length > 0;

  const isButtonDisabled = isProcessing || !hasClientBasic || !hasAnyItems;

  // For small summary
  const validItemsCount = quotationItems.filter((item) => {
    if (item.description.trim() === "") return false;
    const qty =
      typeof item.quantity === "string"
        ? parseFloat(item.quantity)
        : item.quantity;
    const rate =
      typeof item.rate === "string" ? parseFloat(item.rate) : item.rate;
    return !!qty && qty > 0 && !!rate && rate > 0;
  }).length;

  return (
    <div className="min-h-screen bg-gray-100 p-4 sm:p-6 md:p-8">
      <Toaster />

      {/* Top loading bar */}
      {isProcessing && (
        <div className="fixed top-0 left-0 right-0 z-50">
          <div className="h-1 w-full bg-gradient-to-r from-green-400 via-blue-500 to-purple-500 animate-pulse" />
        </div>
      )}

      <header className="mx-auto max-w-[84rem] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-8">
        <h1 className="text-3xl font-extrabold text-gray-900">
          Create Quotation for Mushahid Khan
        </h1>
        <span className="text-sm text-gray-500">
          Fill client details & work items, then generate a quotation PDF.
        </span>
      </header>

      <BillHistory {...editor.history} saving={isProcessing}>
        <main key={editor.formKey} className="space-y-8 lg:space-y-10">
          {/* Client details */}
          <ClientDetails initialData={editor.initial?.client} onDataChange={handleClientDataChange} />

          {/* Quotation items */}
          <ItemsDetailsQuotation
            onItemsChange={handleQuotationItemsChange}
            initialItems={editor.initial?.items ?? DEFAULT_ITEMS}
          />

          {/* Small summary card */}
          <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4 sm:p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">
              Quotation Summary
            </h2>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-gray-700">
              <div>
                <div>
                  <span className="font-medium">Total Items Entered: </span>
                  {quotationItems.length}
                </div>
                <div>
                  <span className="font-medium">Valid Items: </span>
                  {validItemsCount}
                </div>
              </div>
              <div className="text-xs sm:text-sm text-gray-600 max-w-md">
                Only valid items (with description, quantity & rate) will be saved
                and included in the PDF.
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="flex flex-col sm:flex-row justify-center sm:justify-end gap-4 mt-8">
            {editor.selected && (
              <button
                type="button"
                onClick={() => handleSave(false)}
                disabled={isButtonDisabled}
                className="rounded-md border border-blue-200 bg-white px-6 py-3 font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
              >
                Save changes
              </button>
            )}
            <button
              onClick={() => handleSave(true)}
              disabled={isButtonDisabled}
              className={`w-full sm:w-auto px-8 py-3 rounded-md text-lg font-semibold shadow-md transition-all duration-200 ${
                isButtonDisabled
                  ? "bg-gray-400 cursor-not-allowed text-gray-100"
                  : "bg-green-600 hover:bg-green-700 text-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
              }`}
            >
              {isProcessing ? (
                <>
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white inline-block"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Processing...
                </>
              ) : (
                "Save & Generate PDF"
              )}
            </button>
          </div>

          {/* Status message */}
          {message && (
            <div
              className={`mt-4 p-4 rounded-md text-center text-base sm:text-lg ${
                message.startsWith("Error")
                  ? "bg-red-100 text-red-800"
                  : "bg-blue-100 text-blue-800"
              }`}
            >
              <p>{message}</p>
            </div>
          )}

          <div className="text-center mt-10">
            <Link href="/mushahid" className="text-blue-600 hover:underline">
              ← Back to Home
            </Link>
          </div>
        </main>

        <footer className="mt-12 text-center text-gray-500 text-sm py-4 border-t border-gray-200">
          &copy; {new Date().getFullYear()} MK3. All rights reserved.
        </footer>
      </BillHistory>
    </div>
  );
};

export default function CreateQuotationPage() {
  return (
    <PasswordProtection>
      <CreateQuotationPageContent />
    </PasswordProtection>
  );
}
