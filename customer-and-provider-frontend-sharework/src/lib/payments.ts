import { api } from "@/lib/api";

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const PENDING_PROJECT_KEY = "sharework.paymentProject";
const OPEN_PROJECT_KEY = "sharework.checkoutProject";

type RazorpayCheckoutResponse = {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
};

type RazorpayCheckout = {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
};

type RazorpayFactory = new (options: Record<string, unknown>) => RazorpayCheckout;

declare global {
  interface Window {
    Razorpay?: RazorpayFactory;
  }
}

export type PaymentOutcome =
  | { state: "funded"; alreadyProcessed: boolean; message: string }
  | { state: "pending"; message: string }
  | { state: "failed"; message: string };

type OrderResponse = {
  orderId?: string;
  razorpayOrderId?: string;
  keyId?: string;
  amount?: number;
  currency?: string;
  mode?: string;
  alreadyFunded?: boolean;
  funded?: boolean;
};

type VerifyResponse = {
  funded?: boolean;
  alreadyProcessed?: boolean;
  status?: string;
  message?: string;
};

type CheckoutResponse = OrderResponse & {
  funded?: boolean;
  status?: string;
  message?: string;
};

type CheckoutProof = {
  razorpayPaymentId: string;
  razorpayOrderId: string;
  razorpaySignature: string;
};

let scriptLoading: Promise<void> | null = null;

function loadRazorpay(): Promise<RazorpayFactory> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Checkout can only open in the browser."));
  }
  if (!scriptLoading) {
    const pending = new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        if (scriptLoading === pending) scriptLoading = null;
        reject(new Error(message));
      };
      const finish = () => {
        if (typeof window.Razorpay !== "function") {
          fail("Razorpay checkout failed to load. Try again.");
          return;
        }
        resolve();
      };
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
      if (existing && typeof window.Razorpay === "function") {
        queueMicrotask(finish);
        return;
      }
      const script = existing ?? document.createElement("script");
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => finish();
      script.onerror = () => fail("Could not load the payment checkout. Try again.");
      if (!existing) document.head.appendChild(script);
    });
    scriptLoading = pending;
  }
  return scriptLoading.then(() => {
    const factory = window.Razorpay;
    if (typeof factory !== "function") {
      throw new Error("Razorpay checkout failed to load. Try again.");
    }
    return factory;
  });
}

export function rememberPaymentProject(projectId: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(PENDING_PROJECT_KEY, projectId);
}

export function readPaymentProject() {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(PENDING_PROJECT_KEY) || "";
}

export function stageProjectOpen(projectId: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(OPEN_PROJECT_KEY, projectId);
}

export function takeStagedProject() {
  if (typeof window === "undefined") return "";
  const projectId = window.sessionStorage.getItem(OPEN_PROJECT_KEY) || "";
  if (projectId) window.sessionStorage.removeItem(OPEN_PROJECT_KEY);
  return projectId;
}

function outcomeFromVerify(result: VerifyResponse): PaymentOutcome {
  if (result.funded) {
    return {
      state: "funded",
      alreadyProcessed: Boolean(result.alreadyProcessed),
      message: result.alreadyProcessed
        ? "Escrow is already funded."
        : "Payment confirmed. Escrow is locked.",
    };
  }
  if (result.status === "reconciliation_required" || result.status === "reconciled") {
    return {
      state: "failed",
      message: result.message || "Payment was collected for a project that changed. Escrow was not funded.",
    };
  }
  if (result.status === "failed") {
    return {
      state: "failed",
      message: "Payment was not completed. No escrow was funded.",
    };
  }
  return {
    state: "pending",
    message: result.message || "Payment is not confirmed yet. If you finished paying, wait a moment and confirm again.",
  };
}

export async function confirmProjectPayment(projectId: string, proof?: CheckoutProof): Promise<PaymentOutcome> {
  const result = await api<VerifyResponse>("/api/payments/verify-checkout", {
    method: "POST",
    body: JSON.stringify({
      projectId,
      ...(proof || {}),
    }),
  });
  return outcomeFromVerify(result);
}

function openCheckout(factory: RazorpayFactory, order: OrderResponse): Promise<CheckoutProof | null> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (value: CheckoutProof | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const checkout = new factory({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency || "INR",
      order_id: order.razorpayOrderId,
      name: "Sharework",
      handler: (response: RazorpayCheckoutResponse) => {
        if (!response.razorpay_payment_id || !response.razorpay_order_id || !response.razorpay_signature) {
          finish(null);
          return;
        }
        finish({
          razorpayPaymentId: response.razorpay_payment_id,
          razorpayOrderId: response.razorpay_order_id,
          razorpaySignature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => finish(null),
      },
    });
    checkout.on("payment.failed", () => finish(null));
    try {
      checkout.open();
    } catch (error) {
      reject(error);
    }
  });
}

export async function fundProjectEscrow(projectId: string): Promise<PaymentOutcome> {
  rememberPaymentProject(projectId);
  const order = await api<CheckoutResponse>("/api/payments/create-order", {
    method: "POST",
    body: JSON.stringify({ projectId }),
  });
  if (order.status === "reconciliation_required" || order.status === "reconciled") {
    return {
      state: "failed",
      message: order.message || "Payment was collected for a project that changed. Escrow was not funded.",
    };
  }
  if (order.alreadyFunded || order.funded) {
    return confirmProjectPayment(projectId);
  }
  if (!order.keyId || !order.razorpayOrderId || !order.amount || order.currency !== "INR") {
    throw new Error("Payment checkout is unavailable. No escrow was funded.");
  }
  if (order.mode !== "test" && order.mode !== "live") {
    throw new Error("Payment checkout is unavailable. No escrow was funded.");
  }
  const factory = await loadRazorpay();
  let proof: CheckoutProof | null = null;
  try {
    proof = await openCheckout(factory, order);
  } catch {
    return {
      state: "pending",
      message: "Checkout did not finish in this window. Confirm payment before trying again.",
    };
  }
  if (!proof) {
    return confirmProjectPayment(projectId);
  }
  return confirmProjectPayment(projectId, proof);
}
