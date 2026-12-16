"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmProjectPayment, readPaymentProject, stageProjectOpen, type PaymentOutcome } from "@/lib/payments";

export default function CheckoutReturnPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Checking payment status…");

  useEffect(() => {
    const projectId = readPaymentProject();
    let cancelled = false;
    const show = (next: string) => {
      if (!cancelled) setMessage(next);
    };
    if (!projectId) {
      Promise.resolve().then(() => {
        show("Return to your project and confirm the payment. The link alone does not mark escrow as funded.");
      });
      return () => {
        cancelled = true;
      };
    }
    confirmProjectPayment(projectId)
      .then((result: PaymentOutcome) => {
        show(result.message);
        if (result.state === "funded") {
          stageProjectOpen(projectId);
          window.setTimeout(() => {
            if (!cancelled) router.push("/");
          }, 600);
        }
      })
      .catch((error: unknown) => {
        show(error instanceof Error ? error.message : "Payment status could not be confirmed.");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-6">
      <h1 className="text-xl font-semibold text-zinc-900">Payment status</h1>
      <p className="text-sm leading-6 text-zinc-600">{message}</p>
      <Link href="/" className="text-sm font-medium text-blue-700">
        Back to ShareWork
      </Link>
    </main>
  );
}
