"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function KaryakartaPrOfficeRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/karyakarta/issues");
  }, [router]);
  return null;
}
