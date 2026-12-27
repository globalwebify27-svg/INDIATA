"use client";

import { useUiText } from "@/context/app-language";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function KaryakartaLoginPage() {
  const ui = useUiText("karyakarta");
  const router = useRouter();

  useEffect(() => {
    router.replace("/login");
  }, [router]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center items-center py-12 px-4">
      <div className="w-8 h-8 rounded-full border-2 border-[#6256d9] border-t-transparent animate-spin mb-3" />
      <span className="text-xs font-semibold text-slate-500">
        {ui("Redirecting to Central Platform SSO...")}
      </span>
    </div>
  );
}
