import { Suspense } from 'react';
import VerifyInvoicePage from '@/components/VerifyInvoicePage';

export default function VerifyQRCodeFrontendMujahid() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Loading bill verification...</p>}>
      <VerifyInvoicePage issuer="mujahid" title="Mujahid Bill Verification" />
    </Suspense>
  );
}
