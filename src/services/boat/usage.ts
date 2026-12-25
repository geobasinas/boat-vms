import type { BoatApi } from "@boatdev/sdk";
import type { UsageSummary } from "../../types";

export async function fetchUsage(api: BoatApi): Promise<UsageSummary> {
  const res = await api.limits({});
  const vmHoursRemaining =
    typeof res.planIncluded?.vmHoursRemaining === "number"
      ? res.planIncluded.vmHoursRemaining
      : typeof res.subscriptionRemainingSeconds === "number"
        ? res.subscriptionRemainingSeconds / 3600
        : null;
  const vmHoursTotal =
    typeof res.planIncluded?.vmHours === "number"
      ? res.planIncluded.vmHours
      : typeof res.subscriptionQuotaSeconds === "number"
        ? res.subscriptionQuotaSeconds / 3600
        : null;

  const usedSeconds =
    (typeof res.creditUsedSeconds === "number" ? res.creditUsedSeconds : 0) +
    (typeof res.liveUsageSeconds === "number" ? res.liveUsageSeconds : 0);
  const secPerDollar =
    typeof res.creditSecondsPerDollar === "number" && res.creditSecondsPerDollar > 0
      ? res.creditSecondsPerDollar
      : null;
  const usageDollars = secPerDollar ? usedSeconds / secPerDollar : null;
  const planDollars = typeof res.sandboxPlanDollars === "number" ? res.sandboxPlanDollars : null;

  const rawEnd = res.subscriptionCurrentPeriodEnd ?? res.planIncluded?.periodEnd ?? null;
  const renewsAt =
    rawEnd instanceof Date
      ? rawEnd.toISOString()
      : typeof rawEnd === "string" && rawEnd
        ? rawEnd
        : null;

  return {
    vmHoursRemaining,
    vmHoursTotal,
    usageDollars,
    planDollars,
    renewsAt,
  };
}
