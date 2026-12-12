"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function KaryakartaLiveQueueRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/karyakarta/live-polling");
  }, [router]);
  return null;
}
