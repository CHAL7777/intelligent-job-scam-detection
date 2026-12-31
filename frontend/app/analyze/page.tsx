import type { Metadata } from "next";
import ad from "@/art/ad.webp";
import { FullCheck } from "@/components/job-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Check an ad" };

export default function Page() {
  return (
    <div className="wrap">
      <PageHeader title="Check an ad in detail" art={ad}>
        Copy over what the ad says. The more of it you include, the better the estimate. The server scores it and does not store it.
      </PageHeader>
      <FullCheck />
    </div>
  );
}
