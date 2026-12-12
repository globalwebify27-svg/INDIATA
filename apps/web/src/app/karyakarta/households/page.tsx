"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function KaryakartaHouseholdsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/karyakarta/search-voter");
  }, [router]);
  return null;
}
