# MK3 Solutions

MK3 Solutions is a business document website for three issuers, **Mustak**, **Mushahid**, and **Mujahid**. Staff sign in to create, edit, delete, and download bills. Customers use QR links on the PDFs to verify documents and can open a UPI app to pay when payment links are available. The homepage totals the saved invoices for each issuer. Customers confirm payment in their UPI app.

## Start a new AI chat

Attach or paste this README. If the assistant can access the repository, also point it to [AGENTS.md](AGENTS.md) for repository conventions.

> This is the MK3 Solutions repository, a Next.js App Router app for Mustak, Mushahid, and Mujahid billing. Read this README and AGENTS.md before making changes. For a bill workflow, check the affected issuer pages and trace the form through history, save, PDF, and verification where relevant. Keep existing records and document numbers compatible. My task is: [describe the change here].

## Pages and features

The issuer route prefixes are `/mustak`, `/mushahid`, and `/mujahid`. For example, a Mustak invoice opens at `/mustak/invoice`.

| Suffix | What it does |
| --- | --- |
| `/invoice` | Creates a standard invoice with quantities, rates, line totals, and the total in words. |
| `/gst` | Creates a GST invoice. The current form calculates a fixed 18% GST, split into 9% CGST and 9% SGST. |
| `/proformainvoice` | Creates a proforma invoice using a separate PDF template and the same invoice collection and numbering sequence. |
| `/quotation` | Creates a quotation with editable products, quantities, and rates. It starts with the issuer's standard product list. |
| `/quotationdiscountrate` | Creates a quotation showing original and discounted unit prices. In the code, `discountRate` is the discounted price per unit. |

Each form collects the bill date, client name and address, email or mobile number, optional GSTIN and notes, and line items. The forms convert the browser date from `YYYY-MM-DD` to the stored `DD/MM/YYYY` format and use Indian currency conventions.

Every bill form has a **Saved bills** sidebar scoped to the issuer and document type. Staff can open earlier bills, save edits under the existing number, download the saved PDF, confirm deletion, or choose **New bill**. **Load older bills** pages through history. Item editors support inserting rows, deleting rows, and reordering by drag, buttons, or keyboard. Row numbers follow the displayed order.

| Other page | Purpose |
| --- | --- |
| `/` | Homepage with a separate earnings card for each issuer. |
| `/verifyqrcodefrontendmustak`, `/verifyqrcodefrontendmushahid`, `/verifyqrcodefrontendmujahid` | Customer QR verification pages. Each link authorizes retrieval of one bill. |
| `/upi-pay` | Opens a UPI payment link with an optional preset amount. |
| `/upi-payquotation` | Opens a UPI payment link and lets the customer enter the amount. |

## Repository map

Built with Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, MongoDB, Puppeteer, and `qrcode`. Turbopack runs the development and production builds. The `@/*` import alias points to `src/*`.

```text
src/
  app/
    page.tsx, layout.tsx, LayoutWrapper.tsx, globals.css
    mustak/                          Five Mustak bill forms
    mushahid/                        Five Mushahid bill forms
    mujahid/                         Five Mujahid bill forms
    api/
      documents/[issuer]/[kind]/      Paginated history, record details, and deletion
      <issuer>save*/                  Bill creation and editing
      <issuer>generate*/              HTML templates and PDF rendering
      earnings/<issuer>/             Invoice and GST totals
      session/                      Shared-password sign-in and session check
      verifyqrcode/                  Token-authorized bill verification
    verifyqrcodefrontend*/            Issuer-specific verification pages
    upi-pay*/                        Payment pages
  components/
    bill-forms/                     Forms shared by Mustak and Mujahid
    BillHistory.tsx, useBillEditor.ts  Shared history, editing, and PDF actions
    ClientDetails.tsx                Client information fields
    ItemsDetails*.tsx                Four shared line-item editors
    useDocumentItems.ts              Insert, remove, reorder, and renumber rows
    DocumentItemActions.tsx          Row controls
    VerifyInvoicePage.tsx            Shared verification view
    Homepagecardstotalearning/       Issuer earnings cards
    PasswordProtection.tsx           Sign-in UI
    Navbar.tsx, Footer.tsx           Shared navigation and footer
  lib/
    mongodb.ts                       Shared MongoDB connection
    bill-records.ts                  Collection filters, number allocation, and updates
    bill-session.ts                  Server session validation
    bill-pdfs/                       PDF templates shared by Mustak and Mujahid
    bill-pdf-issuers.ts              Mustak and Mujahid issuer details for PDFs
    bill-verification.ts             Per-bill verification tokens and QR generation
default_data/                        Four quotation product lists
public/                              Static images, QR assets, PDFs, and reference files
AGENTS.md                            Repository and contribution conventions
```

## Where to make common changes

| Change | Start here |
| --- | --- |
| Add or change a default quotation product | Edit the matching issuer and quotation JSON file in [default_data/](default_data/). Mujahid shares Mustak's lists. Saved quotations load their own MongoDB items. |
| Change a bill field or calculation | Check the applicable issuer pages, then follow the field through the shared form components, save routes, PDF templates, and verification view. |
| Change a PDF's layout or issuer information | Start with `src/lib/bill-pdfs/` for Mustak and Mujahid or the corresponding Mushahid PDF route. Update Mujahid's issuer details in `src/lib/bill-pdf-issuers.ts`. |
| Change the history sidebar or editing flow | Start with [BillHistory.tsx](src/components/BillHistory.tsx), [useBillEditor.ts](src/components/useBillEditor.ts), and the [documents API](src/app/api/documents/%5Bissuer%5D/%5Bkind%5D/route.ts). |
| Change QR verification or payments | Start with [VerifyInvoicePage.tsx](src/components/VerifyInvoicePage.tsx), [the verification API](src/app/api/verifyqrcode/route.ts), and the `upi-pay*` routes. The verification QR is generated in `src/lib/bill-verification.ts`. |

All four quotation lists currently contain 21 default items, including **Curve Ceiling** at item 10 and **Gypsum Xpert Section (Gyproc)**. Use numeric values in the JSON. Standard items use `rate`. Discount items use `originalRate` and `discountRate`.

## Bill data and API behavior

- MongoDB uses the `mk3` database. Each issuer has four collections named `<issuer>invoice`, `<issuer>gst`, `<issuer>quotation`, and `<issuer>quotationdiscountrate`. Bills store client details, line items, a bill number, and totals where applicable. PDFs and their verification QR codes are rendered on demand.
- `POST /api/<issuer>save<kind>` creates a bill. `PATCH` on the same route takes `id` and `revision`, updates the existing bill number, and checks for concurrent edits. Proforma uses `saveinvoice?variant=proforma`.
- `GET /api/documents/<issuer>/<kind>` lists records. Use `?before=<id>` for older results or `?id=<id>` to open a bill. `DELETE` sets `deletedAt`. Deleted bills are excluded from history, PDFs, verification, and earnings, and their numbers stay reserved.
- `billNumberCounters` allocates numbers per collection and year. Standard and GST invoices use `INV`, quotations use `QT`, and discount quotations use `QTDR` for Mustak and `MQTDR` for Mushahid. Mujahid uses the Mustak prefixes within his own collections and numbering sequences.
- New standard and proforma invoices store an `invoiceVariant`. Older records without that marker appear in both histories as **Legacy invoice**. The page determines their PDF template. Proforma shares the invoice collection for QR verification and contributes to invoice earnings totals.
- Bill forms and history pass the saved MongoDB ID to the PDF endpoints. The proforma endpoint ends in `generateinvoiceproformapdff`. PDF generation is separate from saving, so a saved bill can be downloaded again after a rendering error. Signed-in requests that omit an ID use the latest active bill for that endpoint.

## Local setup

Use Node.js 20.9 or later, npm, a development MongoDB instance, and a machine that can run Puppeteer's Chromium browser.

```sh
npm ci
```

Create `.env.local` with values for your development environment:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/mk3
MK3_PASSWORD=<your-local-password>
WEBSITE_DEPLOYEMENT=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

```sh
npm run dev
```

Open `http://localhost:3000` and sign in. Keep `.env.local` and actual credentials out of Git and AI chat attachments. Set `MK3_PASSWORD` separately in the deployment environment. The existing `WEBSITE_DEPLOYEMENT` spelling is used when creating PDF verification links. Use a consistent public HTTPS origin for deployment. PDF templates also check `NEXT_PUBLIC_BASE_URL`, `SITE_URL`, and `VERCEL_URL` when resolving their base URLs.

Saving, history, and PDF generation require the eight-hour server session issued by `/api/session`. Earnings endpoints return issuer totals. Verification requires the bill token from its PDF. The UPI pages launch a payment app. The app has no payment callback or reconciliation. Files in `public/`, including `public/credentials/`, are directly served.

## QR verification and existing PDFs

A signed-in PDF download assigns a random verification token to the bill on first use. Subsequent downloads reuse the token. The QR and the clickable image use the same URL, with the bill ID, document type, and token in the fragment. The verification page sends them to the API in a POST body. The API checks the token against the exact bill and excludes deleted records.

Previously issued PDFs that use bill-number-only verification links must be downloaded again from **Saved bills** and resent. The bill number stays the same. Anyone you share a current QR link with can view that bill.

Set `MUJAHID_BANK_ACCOUNT` and `MUJAHID_PAN` in the server environment to enable Mujahid PDF downloads. For local development, add both values to `.env.local`. His PDF profile labels the supplied GSTIN as a placeholder. When replacing it with his registered GSTIN, update the profile and set `gstinPlaceholder` to `false`.

## Validation

- `npx tsc --noEmit` checks TypeScript.
- `npm run build` builds the production site. `npm run start` serves that build.
- `npm run lint` runs ESLint. The current configuration reports a circular-structure error.
- There is no automated test suite configured. Use a development database for bill changes. Check all three issuers, totals, item order, editing, deletion, PDF download, QR verification, and mobile layout. Include a long description and a multi-item bill when checking PDFs.
