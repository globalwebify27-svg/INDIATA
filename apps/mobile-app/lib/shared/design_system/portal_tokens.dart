import 'package:flutter/material.dart';

/// Standardized border radius tokens aligned with Web (`globals.css` & Tailwind UI).
class PortalRadius {
  static const double card = 16.0; // rounded-2xl
  static const double modal = 20.0; // rounded-2xl/3xl bottom sheet
  static const double control = 12.0; // rounded-xl buttons & inputs
  static const double chip = 8.0; // rounded-lg badges & pills
  static const double full = 999.0; // rounded-full
}

/// Standardized spacing tokens matching Web layout density.
class PortalSpacing {
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 20.0;
  static const double xxl = 24.0;
}

/// Standardized 5-point Voter Classification palette matching Web `@rajtantra/common-types`
/// (`STRONG_SUPPORTER`, `LEANING_SUPPORTER`, `NEUTRAL`, `LEANING_OPPOSITION`, `STRONG_OPPOSITION`).
class PortalSentimentTokens {
  final String code;
  final String label;
  final Color fg;
  final Color bg;
  final Color border;

  const PortalSentimentTokens({
    required this.code,
    required this.label,
    required this.fg,
    required this.bg,
    required this.border,
  });

  static PortalSentimentTokens forCode(String code, {required bool isDark}) {
    final normalized = normalizeCode(code);
    switch (normalized) {
      case 'STRONG_SUPPORTER':
        return PortalSentimentTokens(
          code: normalized,
          label: 'Strong Supporter',
          fg: isDark ? const Color(0xFF6EE7B7) : const Color(0xFF065F46),
          bg: isDark ? const Color(0xFF064E3B).withOpacity(0.6) : const Color(0xFFD1FAE5),
          border: isDark ? const Color(0xFF059669) : const Color(0xFF6EE7B7),
        );
      case 'LEANING_SUPPORTER':
        return PortalSentimentTokens(
          code: normalized,
          label: 'Leaning Supporter',
          fg: isDark ? const Color(0xFF5EEAD4) : const Color(0xFF115E59),
          bg: isDark ? const Color(0xFF134E4A).withOpacity(0.6) : const Color(0xFFCCFBF1),
          border: isDark ? const Color(0xFF0D9488) : const Color(0xFF5EEAD4),
        );
      case 'LEANING_OPPOSITION':
        return PortalSentimentTokens(
          code: normalized,
          label: 'Leaning Opposition',
          fg: isDark ? const Color(0xFFFDBA74) : const Color(0xFF9A3412),
          bg: isDark ? const Color(0xFF7C2D12).withOpacity(0.6) : const Color(0xFFFFEDD5),
          border: isDark ? const Color(0xFFEA580C) : const Color(0xFFFDBA74),
        );
      case 'STRONG_OPPOSITION':
        return PortalSentimentTokens(
          code: normalized,
          label: 'Strong Opposition',
          fg: isDark ? const Color(0xFFFDA4AF) : const Color(0xFF9F1239),
          bg: isDark ? const Color(0xFF881337).withOpacity(0.6) : const Color(0xFFFFE4E6),
          border: isDark ? const Color(0xFFE11D48) : const Color(0xFFFDA4AF),
        );
      case 'NEUTRAL':
      default:
        return PortalSentimentTokens(
          code: 'NEUTRAL',
          label: 'Neutral',
          fg: isDark ? const Color(0xFFFCD34D) : const Color(0xFF92400E),
          bg: isDark ? const Color(0xFF78350F).withOpacity(0.6) : const Color(0xFFFEF3C7),
          border: isDark ? const Color(0xFFD97706) : const Color(0xFFFCD34D),
        );
    }
  }

  /// Safe migration normalizer mapping legacy strings to the approved 5-point enum.
  static String normalizeCode(String raw) {
    switch (raw.trim().toUpperCase()) {
      case 'STRONG_SUPPORTER':
      case 'SUPPORTER':
      case 'FAVORABLE':
        return 'STRONG_SUPPORTER';
      case 'LEANING_SUPPORTER':
        return 'LEANING_SUPPORTER';
      case 'LEANING_OPPOSITION':
        return 'LEANING_OPPOSITION';
      case 'STRONG_OPPOSITION':
      case 'OPPONENT':
      case 'OPPOSITION':
        return 'STRONG_OPPOSITION';
      case 'NEUTRAL':
      case 'DOUBTFUL':
      case 'UNDECIDED':
      case 'SWING':
      case 'UNCLASSIFIED':
      default:
        return 'NEUTRAL';
    }
  }
}

/// Approved 5 standardized Issue categories shared across Web & Mobile.
class PortalIssueStandards {
  static const List<String> categories = [
    'Water Supply & Drainage',
    'Roads & Streetlights',
    'Garbage & Sanitation',
    'Ration Card & Govt. Schemes',
    'Voter ID / Slip Corrections',
  ];
}

/// Centralized Portal Design Tokens synced 1:1 with the approved Web Portals (`globals.css`).
/// Keeps Candidate and Karyakarta identities cleanly separated under a unified token contract.
class PortalTokens {
  final String portalId; // 'candidate' | 'karyakarta'
  final bool isDark;

  // Surfaces & Backgrounds (matched to globals.css Light & .dark)
  final Color scaffoldBg;
  final Color cardBg;
  final Color surfaceElevated;
  final Color surfaceHover;
  final Color softBlue;
  final Color border;
  final Color divider;
  final Color appBarBg;

  // Brand & Interactive Accents
  final Color primary;
  final Color primaryHover;
  final Color primaryFixed;
  final Color secondary; // Emerald/Mint success green
  final Color warning;
  final Color danger;
  final Color cyan;
  final Color purple;
  final Color aiAccent; // Reserved strictly for AI / Directives CTA
  final List<Color> brandGradient;
  final List<Color> aiGradient;

  // Typography
  final Color textPrimary;
  final Color textSecondary;
  final Color textMuted;

  // Persistent Obsidian Sidebar / Drawer (matches Web Sidebar & KaryakartaSidebar)
  final Color sidebarBg;
  final Color sidebarHeaderBg;
  final Color sidebarBorder;
  final Color sidebarActiveBg;
  final Color sidebarText;
  final Color sidebarMuted;

  const PortalTokens({
    required this.portalId,
    required this.isDark,
    required this.scaffoldBg,
    required this.cardBg,
    required this.surfaceElevated,
    required this.surfaceHover,
    required this.softBlue,
    required this.border,
    required this.divider,
    required this.appBarBg,
    required this.primary,
    required this.primaryHover,
    required this.primaryFixed,
    required this.secondary,
    required this.warning,
    required this.danger,
    required this.cyan,
    required this.purple,
    required this.aiAccent,
    required this.brandGradient,
    required this.aiGradient,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.sidebarBg,
    required this.sidebarHeaderBg,
    required this.sidebarBorder,
    required this.sidebarActiveBg,
    required this.sidebarText,
    required this.sidebarMuted,
  });

  /// Candidate Web Portal Reference Tokens (`apps/web/src/app/globals.css`, `candidate/layout.tsx`, `sidebar.tsx`, `header.tsx`)
  factory PortalTokens.candidate(bool isDark) {
    return PortalTokens(
      portalId: 'candidate',
      isDark: isDark,
      scaffoldBg: isDark ? const Color(0xFF101827) : const Color(0xFFF8FAFC),
      cardBg: isDark ? const Color(0xFF151E2D) : Colors.white,
      surfaceElevated: isDark ? const Color(0xFF1B2638) : const Color(0xFFF1F5F9),
      surfaceHover: isDark ? const Color(0xFF202D40) : const Color(0xFFF8FAFC),
      softBlue: isDark ? const Color(0xFF1B2638) : const Color(0xFFE0EDFE),
      border: isDark ? const Color(0xFF29364A) : const Color(0xFFE2E8F0),
      divider: isDark ? const Color(0xFF29364A) : const Color(0xFFE2E8F0),
      appBarBg: isDark ? const Color(0xFF0B101A) : Colors.white,
      primary: isDark ? const Color(0xFF1D61E0) : const Color(0xFF2087FE),
      primaryHover: isDark ? const Color(0xFF2563EB) : const Color(0xFF1A6ED1),
      primaryFixed: isDark ? const Color(0xFF1B2638) : const Color(0xFFE0EDFE),
      secondary: isDark ? const Color(0xFF10B981) : const Color(0xFF12CF94),
      warning: isDark ? const Color(0xFFF59E0B) : const Color(0xFFFC7C36),
      danger: isDark ? const Color(0xFFE11D48) : const Color(0xFFDC2626),
      cyan: isDark ? const Color(0xFF06B6D4) : const Color(0xFF0891B2),
      purple: isDark ? const Color(0xFFA855F7) : const Color(0xFF9333EA),
      aiAccent: isDark ? const Color(0xFF6D5DF0) : const Color(0xFF6256D9),
      brandGradient: const [Color(0xFF2563EB), Color(0xFF4F46E5), Color(0xFF9333EA)],
      aiGradient: const [Color(0xFF7C3AED), Color(0xFF4F46E5)],
      textPrimary: isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A),
      textSecondary: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B),
      textMuted: const Color(0xFF64748B),
      sidebarBg: const Color(0xFF080D16),
      sidebarHeaderBg: const Color(0xFF080D16),
      sidebarBorder: const Color(0xFF29364A),
      sidebarActiveBg: const Color(0xFF1D61E0),
      sidebarText: const Color(0xFFCBD5E1),
      sidebarMuted: const Color(0xFF94A3B8),
    );
  }

  /// Karyakarta Web Portal Reference Tokens (`apps/web/src/app/globals.css`, `karyakarta-layout.tsx`, `karyakarta-sidebar.tsx`, `karyakarta-header.tsx`)
  factory PortalTokens.karyakarta(bool isDark) {
    return PortalTokens(
      portalId: 'karyakarta',
      isDark: isDark,
      scaffoldBg: isDark ? const Color(0xFF101827) : const Color(0xFFF8FAFC),
      cardBg: isDark ? const Color(0xFF151E2D) : Colors.white,
      surfaceElevated: isDark ? const Color(0xFF1B2638) : const Color(0xFFF1F5F9),
      surfaceHover: isDark ? const Color(0xFF202D40) : const Color(0xFFF8FAFC),
      softBlue: isDark ? const Color(0xFF1B2638) : const Color(0xFFE0EDFE),
      border: isDark ? const Color(0xFF29364A) : const Color(0xFFE2E8F0),
      divider: isDark ? const Color(0xFF29364A) : const Color(0xFFE2E8F0),
      appBarBg: isDark ? const Color(0xFF151E2D) : Colors.white,
      primary: isDark ? const Color(0xFF2087FE) : const Color(0xFF2087FE),
      primaryHover: isDark ? const Color(0xFF2563EB) : const Color(0xFF1A6ED1),
      primaryFixed: isDark ? const Color(0xFF1B2638) : const Color(0xFFE0EDFE),
      secondary: isDark ? const Color(0xFF10B981) : const Color(0xFF12CF94),
      warning: isDark ? const Color(0xFFF59E0B) : const Color(0xFFFC7C36),
      danger: isDark ? const Color(0xFFE11D48) : const Color(0xFFDC2626),
      cyan: isDark ? const Color(0xFF06B6D4) : const Color(0xFF0891B2),
      purple: isDark ? const Color(0xFFA855F7) : const Color(0xFF9333EA),
      aiAccent: const Color(0xFF2087FE),
      brandGradient: const [Color(0xFF2563EB), Color(0xFF4F46E5), Color(0xFF9333EA)],
      aiGradient: const [Color(0xFF2087FE), Color(0xFF4F46E5)],
      textPrimary: isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A),
      textSecondary: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B),
      textMuted: const Color(0xFF64748B),
      sidebarBg: const Color(0xFF020617),
      sidebarHeaderBg: const Color(0xFF0F172A),
      sidebarBorder: const Color(0xFF1E293B),
      sidebarActiveBg: const Color(0xFF2087FE),
      sidebarText: const Color(0xFFCBD5E1),
      sidebarMuted: const Color(0xFF94A3B8),
    );
  }

  /// Builds a Material 3 [ThemeData] directly from these Web-matched portal tokens.
  ThemeData toMaterialTheme() {
    final brightness = isDark ? Brightness.dark : Brightness.light;
    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: scaffoldBg,
      cardColor: cardBg,
      dividerColor: divider,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: primary,
        onPrimary: Colors.white,
        secondary: secondary,
        onSecondary: Colors.white,
        error: danger,
        onError: Colors.white,
        surface: cardBg,
        onSurface: textPrimary,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: appBarBg,
        foregroundColor: textPrimary,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardTheme(
        color: cardBg,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PortalRadius.card),
          side: BorderSide(color: border),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: primary,
          foregroundColor: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PortalRadius.control),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceElevated,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PortalRadius.control),
          borderSide: BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PortalRadius.control),
          borderSide: BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PortalRadius.control),
          borderSide: BorderSide(color: primary, width: 1.8),
        ),
      ),
    );
  }
}
