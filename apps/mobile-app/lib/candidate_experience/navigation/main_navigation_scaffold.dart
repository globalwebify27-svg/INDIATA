import 'package:flutter/material.dart';
import '../core/theme/candidate_theme.dart';
import '../core/components/candidate_app_bar.dart';
import 'candidate_drawer.dart';
import '../features/dashboard/dashboard_screen.dart';
import '../features/voters/voters_screen.dart';
import '../features/voters/models/voter_model.dart';
import '../features/voters/screens/voter_profile_screen.dart';
import '../features/voters/data/voters_mock_data.dart';
import '../../shared/design_system/portal_tokens.dart';
import '../../shared/portal_modules/live_polling_module.dart';
import '../../shared/portal_modules/live_queue_module.dart';
import '../../shared/portal_modules/harkat_objections_module.dart';
import '../../shared/portal_modules/households_influencers_module.dart';
import '../../shared/portal_modules/slip_analytics_module.dart';
import '../../shared/portal_modules/knowledge_compliance_pr_modules.dart';
import '../features/field_operations/field_operations_screen.dart';
import '../features/campaigns/campaigns_screen.dart';
import '../features/more/more_menu_screen.dart';
import '../features/karyakartas/screens/update_requests_screen.dart';
import '../features/karyakartas/screens/candidate_phone_book_screen.dart';
import '../features/field_operations/screens/blo_directory_screen.dart';
import '../features/reports/screens/reports_screen.dart';
import '../features/strategy/screens/previous_election_screen.dart';
import '../features/office_issues/screens/office_issues_screen.dart';
import '../features/ai_mode/screens/ai_mode_screen.dart';
import '../features/notifications/screens/notifications_screen.dart';
import '../features/audit_log/screens/audit_log_screen.dart';
import '../features/settings/screens/settings_screen.dart';
import '../features/subscriptions/screens/subscriptions_screen.dart';
import '../features/filters/screens/filters_management_screen.dart';
import '../features/feedback/screens/live_feedback_screen.dart';
import '../features/karyakartas/screens/karyakarta_list_screen.dart';
import '../features/karyakartas/screens/add_karyakarta_sheet.dart';
import '../features/micro_briefings/models/booth_briefing_model.dart';
import '../features/micro_briefings/screens/geo_briefing_center_screen.dart';
import '../features/micro_briefings/services/geo_briefing_service.dart';
import '../features/micro_briefings/widgets/geo_push_banner.dart';
import '../features/micro_briefings/widgets/micro_briefing_sheet.dart';

class MainNavigationScaffold extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;
  final VoidCallback onToggleTheme;
  final VoidCallback onLogout;

  const MainNavigationScaffold({
    super.key,
    required this.c,
    required this.isDark,
    required this.onToggleTheme,
    required this.onLogout,
  });

  @override
  State<MainNavigationScaffold> createState() => _MainNavigationScaffoldState();
}

class _MainNavigationScaffoldState extends State<MainNavigationScaffold> {
  // Slot 3 (Center Anchor): Home Dashboard (Index 2)
  int _currentTab = 2;
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  final GeoBriefingService _geoService = GeoBriefingService();

  @override
  void initState() {
    super.initState();
    _geoService.addListener(_onGeoUpdate);
  }

  @override
  void dispose() {
    _geoService.removeListener(_onGeoUpdate);
    super.dispose();
  }

  void _onGeoUpdate() {
    if (mounted) setState(() {});
  }

  void _openMicroBriefingSheet(GeoBriefingTriggerEvent event) {
    _geoService.dismissNotification();
    MicroBriefingSheet.show(
      context,
      event: event,
      activeRadiusMeters: _geoService.effectiveRadiusForBooth(event.booth),
      candidateDisplayName: "Anand Shinde",
      c: widget.c,
      onContactKaryakarta: () {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFF2E6CC4),
            content: Text(
              "Dialing ${event.booth.localKaryakartaName} (${event.booth.localKaryakartaPhone})...",
            ),
          ),
        );
      },
      onViewUnvotedVoters: () {
        Navigator.pop(context);
        _navigateToTab(0);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              "Showing Booth #${event.booth.boothNumber} (${event.booth.unvotedVotersCount} Unvoted) in Voter Directory.",
            ),
          ),
        );
      },
    );
  }

  void _navigateToTab(int index) {
    setState(() {
      _currentTab = index;
    });
  }

  void _handleOpenModule(String moduleKey) {
    if (moduleKey == "feedback" || moduleKey == "Live Feedback" || moduleKey == "live_feedback") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => LiveFeedbackScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "all_users" ||
        moduleKey == "user_dashboard" ||
        moduleKey == "members" ||
        moduleKey == "users" ||
        moduleKey == "Users & Karyakarta") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => KaryakartaListScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "add_user" || moduleKey == "+ Add User") {
      AddKaryakartaSheet.show(context, widget.c, (newWorker) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text("User ${newWorker.name} added to cadre successfully.")),
        );
      });
      return;
    }

    if (moduleKey == "update_requests" || moduleKey == "Update Requests") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => UpdateRequestsScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "phone_book" || moduleKey == "Phone Book") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => CandidatePhoneBookScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "blo" || moduleKey == "BLO Information Directory" || moduleKey == "blo_directory") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => BloDirectoryScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "reports" || moduleKey == "Reports & Analytics") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => ReportsScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "previous_election" ||
        moduleKey == "Previous Election & Strategy" ||
        moduleKey == "Previous Election Strategy") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => PreviousElectionScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "office_issues" ||
        moduleKey == "Office & Issues" ||
        moduleKey == "Office & Grievances") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => OfficeIssuesScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "ai_mode" ||
        moduleKey == "AI Strategic Copilot" ||
        moduleKey == "Agentic AI Mode" ||
        moduleKey == "Global AI Mode (Agentic Copilot)") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => AiModeScreen(
            c: widget.c,
            isDark: widget.isDark,
            onExecuteAction: (actionKey) {
              if (actionKey == "VIEW_SWING_BOOTHS" ||
                  actionKey == "OPEN_VOTERS" ||
                  actionKey == "VIEW_BENEFICIARIES") {
                _navigateToTab(0);
              } else if (actionKey == "OPEN_FIELD_MAP" ||
                  actionKey == "DEPLOY_WORKERS") {
                _navigateToTab(1);
              } else if (actionKey == "LAUNCH_CAMPAIGN" ||
                  actionKey == "BROADCAST_LADKI_BAHIN") {
                _navigateToTab(3);
              } else if (actionKey == "OPEN_REPORT_14" ||
                  actionKey == "SIMULATE_TURNOUT") {
                _handleOpenModule("reports");
              }
            },
          ),
        ),
      );
      return;
    }

    if (moduleKey == "notifications" ||
        moduleKey == "Notifications Stream (4 Channels)" ||
        moduleKey == "Notifications (4 Streams)") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => NotificationsScreen(
            c: widget.c,
            isDark: widget.isDark,
            onOpenModule: _handleOpenModule,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "audit_log" ||
        moduleKey == "User Activities & Security Audit" ||
        moduleKey == "Audit Ledger") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => AuditLogScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "settings" ||
        moduleKey == "Profile, Party & App Settings" ||
        moduleKey == "Profile & App Appearance") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => SettingsScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "subscriptions" ||
        moduleKey == "Subscription & Commercial Plans" ||
        moduleKey == "Subscriptions & Plans") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => SubscriptionsScreen(c: widget.c, isDark: widget.isDark),
        ),
      );
      return;
    }

    if (moduleKey == "filters" ||
        moduleKey == "Master Filters Management") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => FiltersManagementScreen(
            c: widget.c,
            isDark: widget.isDark,
            onNavigateTab: _navigateToTab,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "live_polling" || moduleKey == "Live Polling") {
      final targets = VotersMockData.voters
          .map(
            (v) => SharedPollingVoterTarget(
              id: v.id,
              name: v.name,
              boothNumber: '${v.boothNumber}',
              phone: v.mobile,
              hasVoted: v.hasVoted,
              classificationCode: v.sentiment.code,
            ),
          )
          .toList();
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => LivePollingModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
            voters: targets,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "live_queue" || moduleKey == "Live Queue & Alerts") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => LiveQueueModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "households" || moduleKey == "Households & Influencers") {
      final households = VotersMockData.voters
          .where((v) => v.isHeadOfFamily)
          .map(
            (v) => SharedHouseholdCardData(
              familyId: v.familyId,
              boothNumber: '${v.boothNumber}',
              houseNo: v.houseNumber,
              headName: v.name,
              membersCount: v.familyMembers.isEmpty ? 1 : v.familyMembers.length,
              supportersCount: v.familyMembers
                  .where((m) => m.sentiment == VoterSentiment.strongSupporter ||
                      m.sentiment == VoterSentiment.leaningSupporter)
                  .length,
              dominantSentimentCode: v.sentiment.code,
            ),
          )
          .toList();
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => HouseholdsInfluencersModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
            households: households,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "harkat" || moduleKey == "Claims & Objections (Harkat)") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => HarkatObjectionsModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "slip_analytics" || moduleKey == "Slip Distribution Analytics") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => SlipAnalyticsModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "knowledge_center" || moduleKey == "Knowledge Center & Forms") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => KnowledgeCenterModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "compliance" || moduleKey == "ECI Expense & DPDP") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => ComplianceGuardrailModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "pr_office" || moduleKey == "PR Office CRM") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => PrOfficeCrmModuleScreen(
            tokens: PortalTokens.candidate(widget.isDark),
            isCandidateMode: true,
          ),
        ),
      );
      return;
    }

    if (moduleKey == "micro_briefings" ||
        moduleKey == "Micro-Issue Briefing" ||
        moduleKey == "geo_briefings") {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => GeoBriefingCenterScreen(
            c: widget.c,
            isDark: widget.isDark,
            candidateDisplayName: "Anand Shinde",
            onOpenBoothUnvotedVoters: (boothNo) {
              _navigateToTab(0);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text("Showing Booth #$boothNo unvoted voters in Directory."),
                ),
              );
            },
          ),
        ),
      );
      return;
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: widget.c.cardBg,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) {
        return Container(
          padding: const EdgeInsets.all(20),
          height: MediaQuery.of(context).size.height * 0.65,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    "MODULE: ${moduleKey.toUpperCase()}",
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: widget.c.primary,
                      letterSpacing: 1,
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const Divider(),
              const SizedBox(height: 10),
              Text(
                "INDIATA Candidate War Room Module Active",
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: widget.c.textPrimary),
              ),
              const SizedBox(height: 8),
              Text(
                "This module is initialized in Phase 1 Foundation and connects to the central candidate backend in the upcoming phase execution.",
                style: TextStyle(fontSize: 12, color: widget.c.textSecondary, height: 1.5),
              ),
              const Spacer(),
              ElevatedButton(
                onPressed: () => Navigator.pop(ctx),
                style: ElevatedButton.styleFrom(
                  backgroundColor: widget.c.primary,
                  minimumSize: const Size.fromHeight(48),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: const Text("Return to War Room", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        );
      },
    );
  }

  void _handleOpenVoterDossier(String voterId) {
    final voter = VotersMockData.voters.firstWhere(
      (v) => v.id == voterId || v.epic == voterId,
      orElse: () => VotersMockData.voters.first,
    );

    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => VoterProfileScreen(
          voter: voter,
          c: widget.c,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: c.scaffoldBg,
      appBar: CandidateAppBar(
        c: c,
        isDark: widget.isDark,
        onToggleTheme: widget.onToggleTheme,
        onOpenDrawer: () => _scaffoldKey.currentState?.openDrawer(),
        onNotificationsTap: () => _handleOpenModule("notifications"),
      ),
      drawer: CandidateDrawer(
        c: c,
        isDark: widget.isDark,
        currentTab: _currentTab,
        onToggleTheme: widget.onToggleTheme,
        onNavigateTab: _navigateToTab,
        onOpenModule: _handleOpenModule,
        onLogout: widget.onLogout,
      ),
      body: Stack(
        children: [
          IndexedStack(
            index: _currentTab,
            children: [
              // Slot 1: Voter Directory (Index 0)
              VotersScreen(
                c: c,
                isDark: widget.isDark,
                onOpenVoterDossier: _handleOpenVoterDossier,
              ),
              // Slot 2: Field Tracking (Index 1)
              FieldOperationsScreen(
                c: c,
                isDark: widget.isDark,
              ),
              // Slot 3 (Center Anchor): Home Dashboard (Index 2)
              DashboardScreen(
                c: c,
                isDark: widget.isDark,
                onNavigateTab: _navigateToTab,
                onOpenModule: _handleOpenModule,
              ),
              // Slot 4: Broadcasts (Index 3)
              CampaignsScreen(
                c: c,
                isDark: widget.isDark,
              ),
              // Slot 5: Office / Profile (Index 4)
              MoreMenuScreen(
                c: c,
                isDark: widget.isDark,
                onToggleTheme: widget.onToggleTheme,
                onOpenModule: _handleOpenModule,
                onLogout: widget.onLogout,
              ),
            ],
          ),
          if (_geoService.activeNotification != null)
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: SafeArea(
                bottom: false,
                child: GeoPushBanner(
                  event: _geoService.activeNotification!,
                  c: c,
                  onTap: () => _openMicroBriefingSheet(_geoService.activeNotification!),
                  onDismiss: _geoService.dismissNotification,
                ),
              ),
            ),
        ],
      ),
      bottomNavigationBar: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        decoration: BoxDecoration(
          color: c.cardBg,
          border: Border(
            top: BorderSide(
              color: c.borderColor.withOpacity(widget.isDark ? 0.4 : 0.8),
              width: 1.2,
            ),
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(widget.isDark ? 0.35 : 0.05),
              blurRadius: 10,
              offset: const Offset(0, -3),
            ),
          ],
        ),
        child: SafeArea(
          top: false,
          child: Row(
            children: [
              _buildNavTab(
                index: 0,
                label: "Voters",
                sublabel: "Directory",
                icon: Icons.how_to_reg_rounded,
                isCenter: false,
                c: c,
              ),
              _buildNavDivider(c),
              _buildNavTab(
                index: 1,
                label: "Field",
                sublabel: "Tracking",
                icon: Icons.map_rounded,
                isCenter: false,
                c: c,
              ),
              _buildNavDivider(c),
              _buildNavTab(
                index: 2,
                label: "Home",
                sublabel: "Dashboard",
                icon: Icons.dashboard_rounded,
                isCenter: true,
                c: c,
              ),
              _buildNavDivider(c),
              _buildNavTab(
                index: 3,
                label: "Broadcasts",
                sublabel: "Campaign",
                icon: Icons.campaign_rounded,
                isCenter: false,
                c: c,
              ),
              _buildNavDivider(c),
              _buildNavTab(
                index: 4,
                label: "Office",
                sublabel: "Profile",
                icon: Icons.account_circle_rounded,
                isCenter: false,
                c: c,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildNavTab({
    required int index,
    required String label,
    required String sublabel,
    required IconData icon,
    required bool isCenter,
    required CandidateColors c,
  }) {
    final isSelected = _currentTab == index;

    if (isCenter) {
      return Expanded(
        flex: 12,
        child: InkWell(
          onTap: () => _navigateToTab(index),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 4),
            decoration: BoxDecoration(
              gradient: isSelected
                  ? const LinearGradient(
                      colors: [Color(0xFF2563EB), Color(0xFF1D61E0)],
                    )
                  : null,
              color: isSelected
                  ? null
                  : c.softBlue,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: isSelected
                    ? c.primary
                    : c.borderColor,
                width: 1.2,
              ),
              boxShadow: isSelected
                  ? [
                      BoxShadow(
                        color: c.primary.withOpacity(0.3),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      ),
                    ]
                  : null,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  icon,
                  size: 21,
                  color: isSelected
                      ? Colors.white
                      : c.primary,
                ),
                const SizedBox(height: 2),
                Text(
                  label,
                  maxLines: 1,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w900,
                    color: isSelected
                        ? Colors.white
                        : c.primary,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Expanded(
      flex: 11,
      child: InkWell(
        onTap: () => _navigateToTab(index),
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),
          decoration: BoxDecoration(
            color: isSelected
                ? c.softBlue
                : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: isSelected
                  ? c.primary.withOpacity(0.45)
                  : Colors.transparent,
              width: 1,
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 20,
                color: isSelected ? c.primary : c.textSecondary,
              ),
              const SizedBox(height: 2),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 9.5,
                  fontWeight: isSelected ? FontWeight.w800 : FontWeight.w500,
                  color: isSelected ? c.primary : c.textSecondary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildNavDivider(CandidateColors c) {
    return Container(
      width: 1,
      height: 26,
      margin: const EdgeInsets.symmetric(horizontal: 2),
      color: (widget.isDark ? Colors.white : Colors.black).withOpacity(0.06),
    );
  }
}
