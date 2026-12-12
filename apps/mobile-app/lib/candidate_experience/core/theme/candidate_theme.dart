import 'package:flutter/material.dart';
import '../../../shared/design_system/portal_tokens.dart';

class CandidateColors {
  final bool isDark;
  final PortalTokens _tokens;

  CandidateColors(this.isDark) : _tokens = PortalTokens.candidate(isDark);

  // Candidate Web Portal Master Palette (`apps/web/src/app/globals.css`)
  static const Color primaryLight = Color(0xFF2087FE);
  static const Color primaryDark = Color(0xFF1D61E0);
  static const Color primaryHover = Color(0xFF2563EB);
  static const Color secondaryLight = Color(0xFF12CF94);
  static const Color secondaryDark = Color(0xFF10B981);
  static const Color warningLight = Color(0xFFFC7C36);
  static const Color warningDark = Color(0xFFF59E0B);

  // Obsidian Sidebar Tokens (`apps/web/src/components/layout/sidebar.tsx`)
  static const Color sidebarBg = Color(0xFF080D16);
  static const Color sidebarBorder = Color(0xFF29364A);
  static const Color sidebarActive = Color(0xFF1D61E0);

  // Reserved AI / Directive Accent Tokens (`apps/web/src/components/layout/header.tsx`)
  static const Color brandViolet = Color(0xFF6256D9);
  static const Color violetDeep = Color(0xFF4F46E5);
  static const Color violetNeon = Color(0xFFA855F7);
  static const Color violetLight = Color(0xFF7C3AED);

  // Backward compatibility aliases mapped to Candidate Web Slate Surfaces
  static const Color navyDark = Color(0xFF101827);
  static const Color navyDeep = Color(0xFF151E2D);
  static const Color charcoalDark = Color(0xFF101827);
  static const Color charcoalSurface = Color(0xFF151E2D);
  static const Color charcoalElevated = Color(0xFF1B2638);
  static const Color indigoAccent = Color(0xFF1D61E0);
  static const Color royalBlue = Color(0xFF2087FE);

  // Adaptive Web-Matched Surfaces
  Color get scaffoldBg => _tokens.scaffoldBg;
  Color get cardBg => _tokens.cardBg;
  Color get surfaceElevated => _tokens.surfaceElevated;
  Color get softBlue => _tokens.softBlue;
  Color get borderColor => _tokens.border;
  Color get cardBorder => _tokens.border;
  Color get appBarBg => _tokens.appBarBg;

  // Typography
  Color get textPrimary => _tokens.textPrimary;
  Color get textSecondary => _tokens.textSecondary;
  Color get textMuted => _tokens.textMuted;

  // Brand & Status Colors
  Color get primary => _tokens.primary;
  Color get indigo => _tokens.primary;
  Color get accentIndigo => _tokens.primaryHover;
  Color get aiAccent => _tokens.aiAccent;
  Color get green => _tokens.secondary;
  Color get amber => _tokens.warning;
  Color get red => _tokens.danger;
  Color get cyan => _tokens.cyan;
  Color get purple => _tokens.purple;
}

class CandidateTheme {
  static ThemeData buildDarkTheme() =>
      PortalTokens.candidate(true).toMaterialTheme();

  static ThemeData buildLightTheme() =>
      PortalTokens.candidate(false).toMaterialTheme();
}
