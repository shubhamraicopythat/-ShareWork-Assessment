import { feeBreakdown } from "@/lib/constants";
import { useLocale } from "@/lib/i18n/LocaleContext";

/**
 * Fee breakdown for one side of the deal only. A customer never sees the
 * provider's payout math and a provider never sees the customer's checkout fee.
 * Every amount is the exact rupee value, never a rounded ₹3k style figure.
 */
export function FeeBreakdown({ price, role }: { price: number; role: string | undefined }) {
  const { formatMoney } = useLocale();
  const fees = feeBreakdown(price);
  const isCustomer = role === "customer";
  const isProvider = role === "provider";
  if (!isCustomer && !isProvider) return null;

  return (
    <div className="mt-4 rounded-[8px] border border-zinc-200 bg-zinc-50 p-2.5 text-[11px]">
      <div className="font-medium">Fee Breakdown</div>
      <div className="mt-1 flex justify-between">
        <span>Project total</span>
        <span>{formatMoney(price)}</span>
      </div>
      {isCustomer ? (
        <>
          <div className="flex justify-between text-zinc-500">
            <span>Platform fee (customer)</span>
            <span>{formatMoney(fees.customerPlatformFee)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>You pay</span>
            <span>{formatMoney(fees.customerTotal)}</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex justify-between text-zinc-500">
            <span>Platform fee (10%)</span>
            <span>−{formatMoney(fees.platformFee)}</span>
          </div>
          <div className="flex justify-between text-zinc-500">
            <span>GST on fee (18%)</span>
            <span>−{formatMoney(fees.gst)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>You receive</span>
            <span>{formatMoney(fees.netToProvider)}</span>
          </div>
        </>
      )}
    </div>
  );
}
