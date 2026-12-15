import 'package:flutter/material.dart';
import 'candidate_experience/core/theme/candidate_theme.dart';
import 'candidate_experience/features/auth/models/candidate_user.dart';
import 'candidate_experience/features/auth/screens/status_gate_screen.dart';
import 'candidate_experience/navigation/main_navigation_scaffold.dart';
import 'karyakarta_experience/karyakarta_experience.dart';
import 'shared/auth/unified_login_screen.dart';
import 'shared/auth/unified_session_controller.dart';
import 'shared/design_system/portal_tokens.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const RajtantraUnifiedApp());
}

/// The Single Unified Mobile Application for INDIATA (Rajtantra).
/// Uses role-based authentication to route Candidate Admins and Karyakartas
/// into their respective portals after a single unified login.
class RajtantraUnifiedApp extends StatefulWidget {
  const RajtantraUnifiedApp({super.key});

  @override
  State<RajtantraUnifiedApp> createState() => _RajtantraUnifiedAppState();
}

class _RajtantraUnifiedAppState extends State<RajtantraUnifiedApp> {
  ThemeMode _themeMode = ThemeMode.light;
  final UnifiedSessionController _sessionController =
      UnifiedSessionController.instance;

  @override
  void initState() {
    super.initState();
    _sessionController.bootstrap();
  }

  void _toggleTheme() {
    setState(() {
      _themeMode =
          _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  void _setTheme(ThemeMode mode) {
    setState(() {
      _themeMode = mode;
    });
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _sessionController,
      builder: (context, _) {
        final session = _sessionController.session;

        if (_sessionController.isBootstrapping) {
          return MaterialApp(
            title: 'INDIATA',
            debugShowCheckedModeBanner: false,
            themeMode: _themeMode,
            theme: CandidateTheme.buildLightTheme(),
            darkTheme: CandidateTheme.buildDarkTheme(),
            home: const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            ),
          );
        }

        if (session == null) {
          return MaterialApp(
            title: 'INDIATA - Sign In',
            debugShowCheckedModeBanner: false,
            themeMode: _themeMode,
            theme: CandidateTheme.buildLightTheme(),
            darkTheme: CandidateTheme.buildDarkTheme(),
            home: UnifiedLoginScreen(
              isDark: _themeMode == ThemeMode.dark,
              onToggleTheme: _toggleTheme,
            ),
          );
        }

        if (!session.isActive) {
          final gatedUser = CandidateUser(
            id: session.id,
            name: session.name,
            mobile: session.phone,
            email: session.email,
            constituencyCode: '',
            constituencyName: session.constituencyName,
            partyName: 'INDIATA',
            status: session.isPending
                ? CandidateAccountStatus.pendingApproval
                : CandidateAccountStatus.suspended,
            token: '',
            lastLoginAt: DateTime.now(),
            organizationId: session.organizationId ?? '',
          );
          return MaterialApp(
            title: 'INDIATA - Account Status',
            debugShowCheckedModeBanner: false,
            themeMode: _themeMode,
            theme: CandidateTheme.buildLightTheme(),
            darkTheme: CandidateTheme.buildDarkTheme(),
            home: StatusGateScreen(
              user: gatedUser,
              onRefreshSuccess: () => _sessionController.refreshProfile(),
              onLogout: () => _sessionController.logout(),
            ),
          );
        }

        if (session.isKaryakarta) {
          return MaterialApp(
            title: 'INDIATA - Karyakarta Field Worker',
            debugShowCheckedModeBanner: false,
            themeMode: _themeMode,
            theme: PortalTokens.karyakarta(false).toMaterialTheme(),
            darkTheme: PortalTokens.karyakarta(true).toMaterialTheme(),
            home: KaryakartaExperienceWrapper(
              themeMode: _themeMode,
              onToggleTheme: _toggleTheme,
              onSetTheme: _setTheme,
              onSignOut: () => _sessionController.logout(),
            ),
          );
        }

        return MaterialApp(
          title: 'INDIATA - Candidate War Room',
          debugShowCheckedModeBanner: false,
          themeMode: _themeMode,
          theme: CandidateTheme.buildLightTheme(),
          darkTheme: CandidateTheme.buildDarkTheme(),
          home: CandidateExperienceWrapper(
            themeMode: _themeMode,
            onToggleTheme: _toggleTheme,
            onSignOut: () => _sessionController.logout(),
          ),
        );
      },
    );
  }
}

// ==============================================================================
// CANDIDATE EXPERIENCE WRAPPER
// ==============================================================================
class CandidateExperienceWrapper extends StatelessWidget {
  final ThemeMode themeMode;
  final VoidCallback onToggleTheme;
  final VoidCallback onSignOut;

  const CandidateExperienceWrapper({
    super.key,
    required this.themeMode,
    required this.onToggleTheme,
    required this.onSignOut,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = themeMode == ThemeMode.dark;
    final c = CandidateColors(isDark);

    return Scaffold(
      body: MainNavigationScaffold(
        c: c,
        isDark: isDark,
        onToggleTheme: onToggleTheme,
        onLogout: onSignOut,
      ),
    );
  }
}

// ==============================================================================
// KARYAKARTA EXPERIENCE WRAPPER
// ==============================================================================
class KaryakartaExperienceWrapper extends StatelessWidget {
  final ThemeMode themeMode;
  final VoidCallback onToggleTheme;
  final Function(ThemeMode) onSetTheme;
  final VoidCallback onSignOut;

  const KaryakartaExperienceWrapper({
    super.key,
    required this.themeMode,
    required this.onToggleTheme,
    required this.onSetTheme,
    required this.onSignOut,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: MainMobileScaffold(
        themeMode: themeMode,
        onToggleTheme: onToggleTheme,
        onSetTheme: onSetTheme,
        onSignOut: onSignOut,
      ),
    );
  }
}

// ==============================================================================
// UNIFIED PORTAL GATEWAY (Landing Role Switcher)
// ==============================================================================
class UnifiedPortalGateway extends StatelessWidget {
  final bool isDark;
  final VoidCallback onToggleTheme;
  final VoidCallback onSelectCandidate;
  final VoidCallback onSelectKaryakarta;

  const UnifiedPortalGateway({
    super.key,
    required this.isDark,
    required this.onToggleTheme,
    required this.onSelectCandidate,
    required this.onSelectKaryakarta,
  });

  @override
  Widget build(BuildContext context) {
    final bgColor = isDark ? const Color(0xFF101827) : const Color(0xFFF8FAFC);
    final cardBg = isDark ? const Color(0xFF151E2D) : Colors.white;
    final borderColor = isDark ? const Color(0xFF29364A) : const Color(0xFFE2E8F0);
    final textPrimary = isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A);
    final textSecondary = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    return Scaffold(
      backgroundColor: bgColor,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 24.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // Theme switcher top bar
              Align(
                alignment: Alignment.topRight,
                child: IconButton(
                  icon: Icon(
                    isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                    color: textSecondary,
                  ),
                  onPressed: onToggleTheme,
                ),
              ),
              const SizedBox(height: 10),

              // Logo & App Name
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF2563EB), Color(0xFF4F46E5), Color(0xFF9333EA)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF4F46E5).withOpacity(0.35),
                      blurRadius: 18,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: const Center(
                  child: Text(
                    'IN',
                    style: TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.w900,
                      color: Colors.white,
                      letterSpacing: 0.5,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 18),

              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'INDIATA',
                    style: TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w900,
                      letterSpacing: 1.5,
                      color: textPrimary,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: const Color(0xFF22D3EE),
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF22D3EE).withOpacity(0.8),
                          blurRadius: 6,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              ShaderMask(
                shaderCallback: (bounds) => const LinearGradient(
                  colors: [Color(0xFFFBBF24), Color(0xFFF472B6), Color(0xFF22D3EE)],
                ).createShader(bounds),
                child: const Text(
                  'UNIFIED ELECTION MANAGEMENT PLATFORM',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.2,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(height: 36),

              // Option 1: Candidate Admin
              _buildWorkspaceCard(
                title: 'Candidate Admin',
                tag: 'WAR ROOM COMMAND CENTER',
                tagColor: const Color(0xFF0891B2),
                accentColor: const Color(0xFF2087FE),
                icon: Icons.dashboard_customize_rounded,
                description:
                    'War Room Dashboard, Constituency Voters, Turnout Analytics, Karyakarta Fleet, AI Strategy Copilot, and Reports.',
                colorSchemeText: 'Login requires: Candidate Mobile / ID & Security Passcode',
                cardBg: cardBg,
                borderColor: borderColor,
                textPrimary: textPrimary,
                textSecondary: textSecondary,
                onTap: onSelectCandidate,
              ),

              const SizedBox(height: 20),

              // Option 2: Ground Karyakarta
              _buildWorkspaceCard(
                title: 'Ground Karyakarta',
                tag: 'FIELD WORKER OPERATIONS',
                tagColor: const Color(0xFF10B981),
                accentColor: const Color(0xFF2087FE),
                icon: Icons.how_to_vote_rounded,
                description:
                    'Assigned Polling Booths, 6-Char Key Activation, Offline Voter Search, Doorstep Surveys, and 58mm Thermal Slip Printing.',
                colorSchemeText: 'Activation requires: 6-Character Key & Registered Mobile',
                cardBg: cardBg,
                borderColor: borderColor,
                textPrimary: textPrimary,
                textSecondary: textSecondary,
                onTap: onSelectKaryakarta,
              ),

              const SizedBox(height: 36),

              // Bottom note
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.verified_user_outlined, size: 16, color: textSecondary),
                    const SizedBox(width: 8),
                    Text(
                      'Single APK Binary • Role Isolated & Secure',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textSecondary),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildWorkspaceCard({
    required String title,
    required String tag,
    required Color tagColor,
    required Color accentColor,
    required IconData icon,
    required String description,
    required String colorSchemeText,
    required Color cardBg,
    required Color borderColor,
    required Color textPrimary,
    required Color textSecondary,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: cardBg,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: borderColor),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.08),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: accentColor.withOpacity(0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(icon, color: accentColor, size: 24),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                        decoration: BoxDecoration(
                          color: tagColor.withOpacity(0.12),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          tag,
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.5,
                            color: tagColor,
                          ),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        title,
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.arrow_forward_ios_rounded, size: 16, color: textSecondary),
              ],
            ),
            const SizedBox(height: 14),
            Text(
              description,
              style: TextStyle(fontSize: 12.5, height: 1.4, color: textSecondary),
            ),
            const SizedBox(height: 12),
            Divider(color: borderColor, height: 1),
            const SizedBox(height: 10),
            Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: accentColor,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    colorSchemeText,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: accentColor,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
