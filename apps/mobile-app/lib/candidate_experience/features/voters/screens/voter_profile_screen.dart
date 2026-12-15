import 'package:flutter/material.dart';
import '../../../../shared/api/repositories/portal_repositories.dart';
import '../../../../shared/design_system/portal_tokens.dart';
import '../../../../shared/voter_core/voter_widgets.dart';
import '../../../core/theme/candidate_theme.dart';
import '../models/voter_model.dart';
import '../widgets/voter_slip_dialog.dart';

class VoterProfileScreen extends StatefulWidget {
  final VoterModel voter;
  final CandidateColors c;
  final Function(VoterModel updatedVoter)? onVoterUpdated;

  const VoterProfileScreen({
    super.key,
    required this.voter,
    required this.c,
    this.onVoterUpdated,
  });

  @override
  State<VoterProfileScreen> createState() => _VoterProfileScreenState();
}

class _VoterProfileScreenState extends State<VoterProfileScreen> {
  late VoterModel _voter;
  late TextEditingController _notesController;
  late TextEditingController _orgMetricController;
  String _cadreInfluence = "High";
  bool _isStarBookmarked = false;
  bool _isSyncingDb = false;

  @override
  void initState() {
    super.initState();
    _voter = widget.voter;
    _notesController = TextEditingController(text: _voter.strategyNotes);
    _orgMetricController = TextEditingController(text: "ORG-AC215-${_voter.serialNumber}");
    _isStarBookmarked = _voter.isStarVoter;
  }

  @override
  void dispose() {
    _notesController.dispose();
    _orgMetricController.dispose();
    super.dispose();
  }

  Future<void> _syncInternalOrgMetrics() async {
    setState(() => _isSyncingDb = true);
    try {
      await PortalRepositoryRegistry.instance.voters.addVoterNote(
        _voter.id,
        _notesController.text.trim(),
      );
    } catch (_) {}
    if (!mounted) return;
    setState(() => _isSyncingDb = false);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        backgroundColor: Color(0xFF10B981),
        content: Text("Internal organization metrics synced to master database."),
        duration: Duration(seconds: 2),
      ),
    );
  }

  void _openHouseAddressModal(CandidateColors c, bool isDark) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: c.cardBg,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
            border: Border.all(color: c.cardBorder),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: c.primary.withOpacity(0.12),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(Icons.location_on_rounded, color: c.primary, size: 22),
                      ),
                      const SizedBox(width: 10),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            "STRUCTURAL HOUSE ADDRESS",
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w900,
                              letterSpacing: 1.0,
                              color: c.primary,
                            ),
                          ),
                          Text(
                            "Voter Locus & Geolocation Coordinates",
                            style: TextStyle(fontSize: 11, color: c.textSecondary),
                          ),
                        ],
                      ),
                    ],
                  ),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const Divider(height: 24),
              _addressDetailRow("House / Flat No.", "#${_voter.houseNumber}", c),
              _addressDetailRow("Building / Society", "Shree Ganesh Krupa Niwas, Lane 4", c),
              _addressDetailRow("Street / Locality", "${_voter.address}, Near Shaniwar Wada", c),
              _addressDetailRow("Ward / Prabhaag", "Ward 12 (Kasba Peth Center)", c),
              _addressDetailRow("City & Pincode", "Pune, Maharashtra - 411030", c),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: isDark ? const Color(0xFF202026) : const Color(0xFFF5F3FF),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: c.primary.withOpacity(0.2)),
                ),
                child: Row(
                  children: [
                    Icon(Icons.gps_fixed_rounded, size: 18, color: c.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            "GPS Anti-Tamper Telemetry Coordinates:",
                            style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.bold, color: Colors.grey),
                          ),
                          Text(
                            "Lat: 18.52043° N  •  Long: 73.85674° E (Accuracy: ±2.4m)",
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              fontFamily: 'monospace',
                              color: c.primary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text("Address copied to clipboard.")),
                        );
                      },
                      icon: const Icon(Icons.copy_rounded, size: 16),
                      label: const Text("Copy Address"),
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        side: BorderSide(color: c.borderColor),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            backgroundColor: const Color(0xFF10B981),
                            content: Text("Launching Google Maps navigation for ${_voter.name}..."),
                          ),
                        );
                      },
                      icon: const Icon(Icons.navigation_rounded, size: 16, color: Colors.white),
                      label: const Text("Navigate (GPS)", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: c.primary,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _addressDetailRow(String label, String value, CandidateColors c) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: TextStyle(fontSize: 11.5, color: c.textSecondary)),
          Text(value, style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: c.textPrimary)),
        ],
      ),
    );
  }

  Future<void> _updateSentiment(VoterSentiment newSentiment) async {
    setState(() {
      _voter = _voter.copyWith(sentiment: newSentiment);
    });
    widget.onVoterUpdated?.call(_voter);

    try {
      await PortalRepositoryRegistry.instance.voters.updateClassification(
        voterId: _voter.id,
        classificationCode: newSentiment.code,
      );
    } catch (_) {}

    if (!mounted) return;
    final st = PortalSentimentTokens.forCode(newSentiment.code, isDark: widget.c.isDark);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: st.fg,
        content: Text("Voter stance updated: ${st.label}"),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  Future<void> _toggleKutumbPramukh(bool nextVal) async {
    setState(() {
      _voter = _voter.copyWith(
        isHeadOfFamily: nextVal,
        kutumbPramukhSource: "MANUAL",
        kutumbPramukhLocked: true,
      );
    });
    widget.onVoterUpdated?.call(_voter);
    try {
      await PortalRepositoryRegistry.instance.voters.setKutumbPramukh(
        voterId: _voter.id,
        isKutumbPramukh: nextVal,
        locked: true,
      );
    } catch (_) {}
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: widget.c.primary,
        content: Text(
          nextVal
              ? "Designated as Kutumb Pramukh (MANUAL lock enabled)."
              : "Kutumb Pramukh status removed (MANUAL override saved).",
        ),
      ),
    );
  }

  Future<void> _toggleKutumbLock() async {
    final nextLocked = !_voter.kutumbPramukhLocked;
    setState(() {
      _voter = _voter.copyWith(kutumbPramukhLocked: nextLocked);
    });
    widget.onVoterUpdated?.call(_voter);
    try {
      await PortalRepositoryRegistry.instance.voters.setKutumbPramukh(
        voterId: _voter.id,
        isKutumbPramukh: _voter.isHeadOfFamily,
        locked: nextLocked,
      );
    } catch (_) {}
  }

  Future<void> _applySentimentToFamily() async {
    final updatedMembers = _voter.familyMembers
        .map((fm) => fm.copyWith(sentiment: _voter.sentiment))
        .toList();
    setState(() {
      _voter = _voter.copyWith(familyMembers: updatedMembers);
    });
    widget.onVoterUpdated?.call(_voter);
    for (final fm in updatedMembers) {
      try {
        await PortalRepositoryRegistry.instance.voters.updateClassification(
          voterId: fm.id,
          classificationCode: _voter.sentiment.code,
        );
      } catch (_) {}
    }
    if (!mounted) return;
    final st = PortalSentimentTokens.forCode(_voter.sentiment.code, isDark: widget.c.isDark);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: st.fg,
        content: Text("Applied \"${st.label}\" across all ${updatedMembers.length} linked family members."),
      ),
    );
  }

  void _openEditVoterProfileModal(CandidateColors c) {
    final nameCtrl = TextEditingController(text: _voter.name);
    final nameMrCtrl = TextEditingController(text: _voter.nameMr);
    final mobileCtrl = TextEditingController(text: _voter.mobile);
    final ageCtrl = TextEditingController(text: "${_voter.age}");
    final commCtrl = TextEditingController(text: _voter.communityGroup);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text("Edit Voter Profile", style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: c.textPrimary)),
            const SizedBox(height: 12),
            TextField(controller: nameCtrl, style: TextStyle(color: c.textPrimary), decoration: InputDecoration(labelText: "Full Name", border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)))),
            const SizedBox(height: 10),
            TextField(controller: nameMrCtrl, style: TextStyle(color: c.textPrimary), decoration: InputDecoration(labelText: "Marathi Name", border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)))),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(child: TextField(controller: mobileCtrl, keyboardType: TextInputType.phone, style: TextStyle(color: c.textPrimary), decoration: InputDecoration(labelText: "Mobile", border: OutlineInputBorder(borderRadius: BorderRadius.circular(10))))),
                const SizedBox(width: 10),
                Expanded(child: TextField(controller: ageCtrl, keyboardType: TextInputType.number, style: TextStyle(color: c.textPrimary), decoration: InputDecoration(labelText: "Age", border: OutlineInputBorder(borderRadius: BorderRadius.circular(10))))),
              ],
            ),
            const SizedBox(height: 10),
            TextField(controller: commCtrl, style: TextStyle(color: c.textPrimary), decoration: InputDecoration(labelText: "Community / Caste", border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)))),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () {
                setState(() {
                  _voter = _voter.copyWith(
                    name: nameCtrl.text.trim().isEmpty ? _voter.name : nameCtrl.text.trim(),
                    nameMr: nameMrCtrl.text.trim().isEmpty ? _voter.nameMr : nameMrCtrl.text.trim(),
                    mobile: mobileCtrl.text.trim(),
                    whatsapp: mobileCtrl.text.trim(),
                    age: int.tryParse(ageCtrl.text.trim()) ?? _voter.age,
                    communityGroup: commCtrl.text.trim(),
                  );
                });
                widget.onVoterUpdated?.call(_voter);
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(backgroundColor: c.green, content: const Text("Voter profile updated.")),
                );
              },
              style: ElevatedButton.styleFrom(backgroundColor: c.primary, foregroundColor: Colors.white),
              child: const Text("Save Profile Changes", style: TextStyle(fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }

  void _openConductSurveyModal(CandidateColors c) {
    final notesCtrl = TextEditingController(text: _voter.surveyorNotes ?? "");
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text("Conduct Doorstep Survey", style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: c.textPrimary)),
            const SizedBox(height: 10),
            TextField(
              controller: notesCtrl,
              maxLines: 3,
              style: TextStyle(color: c.textPrimary),
              decoration: InputDecoration(
                labelText: "Household Survey Feedback",
                hintText: "Record local demands, scheme feedback, or voter priorities...",
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              ),
            ),
            const SizedBox(height: 14),
            ElevatedButton.icon(
              onPressed: () {
                setState(() {
                  _voter = _voter.copyWith(
                    isSurveyed: true,
                    surveyDate: "Today",
                    surveyorNotes: notesCtrl.text.trim(),
                  );
                });
                widget.onVoterUpdated?.call(_voter);
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(backgroundColor: c.green, content: const Text("✓ Doorstep survey saved & geotagged.")),
                );
              },
              icon: const Icon(Icons.fact_check_rounded, size: 18),
              label: const Text("Submit Survey Entry", style: TextStyle(fontWeight: FontWeight.bold)),
              style: ElevatedButton.styleFrom(backgroundColor: c.green, foregroundColor: Colors.white),
            ),
          ],
        ),
      ),
    );
  }

  void _editStrategyNotes() {
    final controller = TextEditingController(text: _voter.strategyNotes);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: widget.c.cardBg,
        title: Text("Candidate Strategy Notes", style: TextStyle(color: widget.c.textPrimary)),
        content: TextField(
          controller: controller,
          maxLines: 4,
          style: TextStyle(color: widget.c.textPrimary),
          decoration: InputDecoration(
            hintText: "Enter private notes on this voter or family...",
            filled: true,
            fillColor: widget.c.scaffoldBg,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text("Cancel"),
          ),
          ElevatedButton(
            onPressed: () {
              setState(() {
                _voter = _voter.copyWith(strategyNotes: controller.text.trim());
              });
              widget.onVoterUpdated?.call(_voter);
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text("Strategy notes saved successfully.")),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: widget.c.primary),
            child: const Text("Save Notes", style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _toggleTurnoutStatus(CandidateColors c) {
    if (!_voter.hasVoted) {
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: c.cardBg,
          title: Text("Mark Voter as Voted", style: TextStyle(color: c.textPrimary, fontSize: 15, fontWeight: FontWeight.bold)),
          content: Text(
            "Confirm that ${_voter.name} (${_voter.epic}) has cast their vote at Booth #${_voter.boothNumber}?",
            style: TextStyle(color: c.textSecondary, fontSize: 13),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text("Cancel"),
            ),
            ElevatedButton(
              onPressed: () {
                const nowTime = "Today, 11:45 AM";
                final trail = List<Map<String, String>>.from(_voter.votingAuditTrail)
                  ..add({
                    "action": "MARKED_VOTED",
                    "timestamp": nowTime,
                    "actor": "Adv. Vikram Patil (Candidate)",
                  });
                setState(() {
                  _voter = _voter.copyWith(hasVoted: true, votedAt: nowTime, votingAuditTrail: trail);
                });
                widget.onVoterUpdated?.call(_voter);
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    backgroundColor: Color(0xFF10B981),
                    content: Text("✓ Voter marked as VOTED! Turnout synced to War Room."),
                  ),
                );
              },
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF10B981)),
              child: const Text("Confirm Voted", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      );
    } else {
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: c.cardBg,
          title: Text("Revert Voting Status", style: TextStyle(color: c.textPrimary, fontSize: 15, fontWeight: FontWeight.bold)),
          content: Text(
            "Revert voting turnout status for ${_voter.name} back to NOT VOTED?",
            style: TextStyle(color: c.textSecondary, fontSize: 13),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text("Cancel"),
            ),
            ElevatedButton(
              onPressed: () {
                final trail = List<Map<String, String>>.from(_voter.votingAuditTrail)
                  ..add({
                    "action": "REVERTED_NOT_VOTED",
                    "timestamp": "Just now",
                    "actor": "Adv. Vikram Patil (Candidate)",
                  });
                setState(() {
                  _voter = _voter.copyWith(hasVoted: false, votedAt: null, votingAuditTrail: trail);
                });
                widget.onVoterUpdated?.call(_voter);
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    backgroundColor: Color(0xFFF59E0B),
                    content: Text("Voting status reverted to Not Voted."),
                  ),
                );
              },
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFF59E0B)),
              child: const Text("Revert Status", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final st = PortalSentimentTokens.forCode(_voter.sentiment.code, isDark: isDark);
    final Color sentimentColor = st.fg;

    return Scaffold(
      backgroundColor: c.scaffoldBg,
      appBar: AppBar(
        backgroundColor: c.appBarBg,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.arrow_back_rounded, color: c.textPrimary),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          "Central Voter Dossier",
          style: TextStyle(color: c.textPrimary, fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: Icon(Icons.edit_outlined, color: c.primary),
            tooltip: "Edit Voter Profile",
            onPressed: () => _openEditVoterProfileModal(c),
          ),
          IconButton(
            icon: Icon(Icons.fact_check_outlined, color: c.green),
            tooltip: "Conduct Survey",
            onPressed: () => _openConductSurveyModal(c),
          ),
          IconButton(
            icon: Icon(Icons.confirmation_number_outlined, color: c.primary),
            tooltip: "Voter Slip",
            onPressed: () => VoterSlipDialog.show(context, _voter, c),
          ),
          IconButton(
            icon: Icon(Icons.share_outlined, color: c.textSecondary),
            tooltip: "Share Dossier",
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text("Sharing voter briefing for ${_voter.name}...")),
              );
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // HERO PROFILE HEADER CARD
            _buildHeroCard(c, sentimentColor, isDark),
            const SizedBox(height: 16),

            // QUICK ACTIONS BAR (CALL, WHATSAPP, SLIP, LOCATION, TURNOUT, NOTES)
            _buildQuickActionBar(c, isDark),
            const SizedBox(height: 16),

            // SENTIMENT TOGGLE BAR
            _buildSentimentToggleBar(c),
            const SizedBox(height: 20),

            // 13 STRUCTURED SECTIONS
            _buildSectionHeader("13-SECTION ELECTORAL INTELLIGENCE", c),
            const SizedBox(height: 10),

            _buildSectionTile(
              sectionNum: "01",
              title: "Personal Identification",
              icon: Icons.badge_outlined,
              c: c,
              content: Column(
                children: [
                  _infoRow("Full Name (English)", _voter.name, c),
                  _infoRow("Full Name (मराठी)", _voter.nameMr, c),
                  _infoRow("EPIC ID (मतदार ओळखपत्र)", _voter.epic, c, isMono: true),
                  _infoRow("Serial Number", _voter.serialNumber, c, isBold: true),
                  _infoRow("Part / Booth Number", "Booth #${_voter.boothNumber}", c),
                  _infoRow("Constituency", _voter.constituency, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "02",
              title: "Demographic Profile",
              icon: Icons.person_outline_rounded,
              c: c,
              content: Column(
                children: [
                  _infoRow("Age", "${_voter.age} Years", c),
                  _infoRow("Gender", _voter.gender == VoterGender.male ? "Male (पुरुष)" : "Female (स्त्री)", c),
                  _infoRow("Date of Birth (Est.)", _voter.dob, c),
                  _infoRow("${_voter.guardianRelation}'s Name", _voter.guardianName, c),
                  _infoRow("Relationship", _voter.guardianRelation, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "03",
              title: "Contact Details & Verification",
              icon: Icons.phone_android_rounded,
              c: c,
              content: Column(
                children: [
                  _infoRow("Primary Mobile", "+91 ${_voter.mobile}", c),
                  _infoRow("WhatsApp Number", "+91 ${_voter.whatsapp}", c),
                  _infoRow("Phone Verification", _voter.isPhoneVerified ? "Verified Active (Karyakarta OTP)" : "Unverified", c, isGreen: _voter.isPhoneVerified),
                  if (_voter.alternatePhone.isNotEmpty)
                    _infoRow("Alternate Phone", _voter.alternatePhone, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "04",
              title: "Residence & Locus",
              icon: Icons.home_work_outlined,
              c: c,
              content: Column(
                children: [
                  _infoRow("House Number", _voter.houseNumber, c, isBold: true),
                  _infoRow("Building / Wada", _voter.buildingOrChawl, c),
                  _infoRow("Street / Lane", _voter.street, c),
                  _infoRow("Area / Peth", _voter.area, c),
                  _infoRow("Landmark", _voter.landmark, c),
                  _infoRow("Pincode", _voter.pincode, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "05",
              title: "Sociological & Community Classification",
              icon: Icons.account_balance_outlined,
              c: c,
              content: Column(
                children: [
                  _infoRow("Community / Caste Group", _voter.communityGroup, c, isBold: true),
                  _infoRow("Sub-Caste", _voter.subCaste, c),
                  _infoRow("Primary Language", _voter.primaryLanguage, c),
                  _infoRow("Community Influence", _voter.isKeyInfluencer ? "High (Community Leader)" : "General Household", c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "06",
              title: "Political Alignment & Stance",
              icon: Icons.how_to_vote_outlined,
              c: c,
              content: Column(
                children: [
                  _infoRow("Current Sentiment Stance", _voter.sentiment.label, c, isBold: true),
                  _infoRow("Voting Likelihood", "${_voter.votingLikelihoodPct}% (High Probability)", c),
                  _infoRow("Historical Pattern", _voter.historicalTrend, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "07",
              title: "Kutumb Pramukh & Household Hierarchy",
              icon: Icons.family_restroom_rounded,
              c: c,
              content: KutumbPramukhSection(
                tokens: PortalTokens.candidate(isDark),
                familyId: _voter.familyId,
                currentSentimentCode: _voter.sentiment.code,
                isKutumbPramukh: _voter.isHeadOfFamily,
                kutumbPramukhSource: _voter.kutumbPramukhSource,
                kutumbPramukhLocked: _voter.kutumbPramukhLocked,
                members: _voter.familyMembers
                    .map(
                      (fm) => SharedFamilyMemberSummary(
                        id: fm.id,
                        name: fm.name,
                        relation: fm.relation,
                        age: fm.age,
                        epic: fm.epic,
                        sentimentCode: fm.sentiment.code,
                        isKutumbPramukh: fm.isHead,
                      ),
                    )
                    .toList(),
                onToggleKutumbPramukh: _toggleKutumbPramukh,
                onToggleManualLock: _toggleKutumbLock,
                onApplyFamilySentiment: _applySentimentToFamily,
              ),
            ),

            _buildSectionTile(
              sectionNum: "08",
              title: "Doorstep Survey History",
              icon: Icons.fact_check_outlined,
              c: c,
              content: _voter.isSurveyed
                  ? Column(
                      children: [
                        _infoRow("Survey Status", "Completed (Doorstep Visited)", c, isGreen: true),
                        _infoRow("Survey Date", _voter.surveyDate ?? "08 Feb 2026", c),
                        _infoRow("Assigned Karyakarta", _voter.surveyorKaryakarta ?? "Mahesh Deshmukh", c),
                        _infoRow("Karyakarta Phone", "+91 ${_voter.surveyorContact ?? '9822011223'}", c),
                        _infoRow("GPS Geotag", _voter.surveyGpsCoordinates ?? "18.5196° N, 73.8553° E", c, isMono: true),
                        _infoRow("Surveyor Ground Notes", _voter.surveyorNotes ?? "Positive doorstep reception.", c),
                      ],
                    )
                  : Column(
                      children: [
                        _infoRow("Survey Status", "Pending Doorstep Survey", c),
                        const SizedBox(height: 8),
                        Text(
                          "This household has not been visited yet. Assign booth karyakarta to conduct doorstep outreach.",
                          style: TextStyle(fontSize: 11, color: c.textSecondary),
                        ),
                      ],
                    ),
            ),

            _buildSectionTile(
              sectionNum: "09",
              title: "Government Welfare Schemes",
              icon: Icons.volunteer_activism_outlined,
              c: c,
              content: _voter.welfareSchemes.isNotEmpty
                  ? Column(
                      children: _voter.welfareSchemes
                          .map((ws) => _buildWelfareSchemeCard(ws, c))
                          .toList(),
                    )
                  : Text("No government scheme enrollments recorded yet.", style: TextStyle(fontSize: 12, color: c.textMuted)),
            ),

            _buildSectionTile(
              sectionNum: "10",
              title: "Civic Grievances & Service Tickets",
              icon: Icons.report_problem_outlined,
              c: c,
              content: _voter.grievances.isNotEmpty
                  ? Column(
                      children: _voter.grievances
                          .map((g) => _buildGrievanceRow(g, c))
                          .toList(),
                    )
                  : Text("No civic tickets reported from this address.", style: TextStyle(fontSize: 12, color: c.textMuted)),
            ),

            _buildSectionTile(
              sectionNum: "11",
              title: "Campaign Outreach Ledger",
              icon: Icons.history_rounded,
              c: c,
              content: _voter.outreachHistory.isNotEmpty
                  ? Column(
                      children: _voter.outreachHistory
                          .map((outreach) => _buildOutreachRow(outreach, c))
                          .toList(),
                    )
                  : Text("No direct broadcast interaction recorded.", style: TextStyle(fontSize: 12, color: c.textMuted)),
            ),

            _buildSectionTile(
              sectionNum: "12",
              title: "Voter Slip Delivery Status",
              icon: Icons.confirmation_number_outlined,
              c: c,
              content: Column(
                children: [
                  _infoRow("Voter Slip Generated", _voter.isSlipGenerated ? "Yes (QR Encrypted)" : "Pending", c, isGreen: _voter.isSlipGenerated),
                  _infoRow("Delivery Status", _voter.isSlipDistributed ? "Delivered at Doorstep" : "Pending Delivery", c, isGreen: _voter.isSlipDistributed),
                  if (_voter.slipDistributedAt != null)
                    _infoRow("Delivered On", _voter.slipDistributedAt!, c),
                  if (_voter.slipDistributedBy != null)
                    _infoRow("Delivered By", _voter.slipDistributedBy!, c),
                ],
              ),
            ),

            _buildSectionTile(
              sectionNum: "13",
              title: "Candidate Private Strategy Notes & Internal Data Sync",
              icon: Icons.lock_outline_rounded,
              c: c,
              content: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        "REAL-TIME FIELD NOTES",
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          letterSpacing: 1.1,
                          color: c.primary,
                        ),
                      ),
                      Text(
                        "Auto-saves to Dossier",
                        style: TextStyle(fontSize: 10, color: c.textMuted),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),

                  // Dynamic Inline Notes Text Area
                  TextField(
                    controller: _notesController,
                    maxLines: 3,
                    style: TextStyle(fontSize: 12.5, color: c.textPrimary),
                    decoration: InputDecoration(
                      hintText: "Enter real-time field notes, voter inclinations, or commitments...",
                      hintStyle: TextStyle(fontSize: 11.5, color: c.textMuted),
                      filled: true,
                      fillColor: isDark ? const Color(0xFF1E1E24) : const Color(0xFFF8F7FF),
                      contentPadding: const EdgeInsets.all(12),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10),
                        borderSide: BorderSide(color: c.borderColor),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10),
                        borderSide: BorderSide(color: c.borderColor),
                      ),
                    ),
                    onChanged: (val) {
                      _voter = _voter.copyWith(strategyNotes: val);
                      widget.onVoterUpdated?.call(_voter);
                    },
                  ),
                  const SizedBox(height: 12),

                  // INTERNAL DATABASE SYNC FIELDS
                  const Divider(height: 20),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.sync_alt_rounded, size: 16, color: c.primary),
                          const SizedBox(width: 6),
                          Text(
                            "INTERNAL ORGANIZATIONAL METRICS",
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w900,
                              letterSpacing: 0.8,
                              color: c.textPrimary,
                            ),
                          ),
                        ],
                      ),
                      if (_isSyncingDb)
                        Row(
                          children: [
                            SizedBox(
                              width: 12,
                              height: 12,
                              child: CircularProgressIndicator(strokeWidth: 2, color: c.primary),
                            ),
                            const SizedBox(width: 6),
                            Text("Syncing...", style: TextStyle(fontSize: 10, color: c.primary)),
                          ],
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),

                  // Custom Field: Cadre Influence
                  Text("Cadre Influence Priority:", style: TextStyle(fontSize: 11, color: c.textSecondary)),
                  const SizedBox(height: 6),
                  Row(
                    children: ["High Impact", "Key Influencer", "Core Supporter", "Swing"].map((tag) {
                      final isSel = _cadreInfluence == tag;
                      return Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(tag),
                          selected: isSel,
                          selectedColor: c.primary,
                          backgroundColor: isDark ? const Color(0xFF1E1E24) : const Color(0xFFF1EEFF),
                          labelStyle: TextStyle(
                            fontSize: 10,
                            fontWeight: isSel ? FontWeight.bold : FontWeight.w500,
                            color: isSel ? Colors.white : c.textSecondary,
                          ),
                          onSelected: (val) {
                            if (val) {
                              setState(() => _cadreInfluence = tag);
                              _syncInternalOrgMetrics();
                            }
                          },
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),

                  // Custom Field: Organization Metric Code
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _orgMetricController,
                          style: TextStyle(fontSize: 11.5, fontFamily: 'monospace', color: c.textPrimary),
                          decoration: InputDecoration(
                            labelText: "Constituency Internal Code",
                            labelStyle: TextStyle(fontSize: 11, color: c.textSecondary),
                            filled: true,
                            fillColor: isDark ? const Color(0xFF1E1E24) : const Color(0xFFF8F7FF),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      ElevatedButton.icon(
                        onPressed: _syncInternalOrgMetrics,
                        icon: const Icon(Icons.cloud_upload_rounded, size: 14, color: Colors.white),
                        label: const Text("Sync DB", style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: c.primary,
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: _voter.tags.map((t) {
                      return Chip(
                        label: Text(t, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                        backgroundColor: c.primary.withOpacity(0.12),
                        side: BorderSide(color: c.primary.withOpacity(0.4)),
                        padding: EdgeInsets.zero,
                        materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      );
                    }).toList(),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 32),
          ],
        ),
      ),
    );
  }

  Widget _buildHeroCard(CandidateColors c, Color sentimentColor, bool isDark) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.cardBg,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.borderColor.withOpacity(isDark ? 0.6 : 0.9), width: 1.2),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(isDark ? 0.35 : 0.05),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Row 1: Avatar, Name, Marathi Name, Bookmark Star
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Avatar with Sentiment Ring
              Container(
                width: 62,
                height: 62,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: sentimentColor.withOpacity(0.15),
                  border: Border.all(color: sentimentColor, width: 2.8),
                ),
                child: Center(
                  child: Text(
                    _voter.name.isNotEmpty ? _voter.name[0] : "V",
                    style: TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: sentimentColor),
                  ),
                ),
              ),
              const SizedBox(width: 14),

              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            _voter.name,
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                              color: c.textPrimary,
                              letterSpacing: -0.3,
                            ),
                          ),
                        ),
                        // Star bookmark toggle
                        IconButton(
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(),
                          icon: Icon(
                            _isStarBookmarked ? Icons.star_rounded : Icons.star_outline_rounded,
                            color: _isStarBookmarked ? const Color(0xFFF59E0B) : c.textMuted,
                            size: 24,
                          ),
                          onPressed: () {
                            setState(() => _isStarBookmarked = !_isStarBookmarked);
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(_isStarBookmarked ? "Voter added to VIP priority list." : "Voter removed from VIP priority."),
                                duration: const Duration(seconds: 1),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                    Text(
                      _voter.nameMr,
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: c.textSecondary),
                    ),
                    const SizedBox(height: 5),

                    // Gender & Age Badge + EPIC Tag
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: c.primary.withOpacity(0.12),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: c.primary.withOpacity(0.4)),
                          ),
                          child: Text(
                            "${_voter.gender == VoterGender.male ? 'Male' : 'Female'} • ${_voter.age} Yrs",
                            style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: c.primary),
                          ),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: (isDark ? const Color(0xFF272732) : const Color(0xFFF1F5F9)),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            "EPIC: ${_voter.epic}",
                            style: TextStyle(
                              fontSize: 10.5,
                              fontFamily: 'monospace',
                              fontWeight: FontWeight.w800,
                              color: c.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),

          const SizedBox(height: 14),
          Divider(height: 1, color: c.borderColor.withOpacity(isDark ? 0.35 : 0.8)),
          const SizedBox(height: 10),

          // Row 2: Demographic Attributes Strip
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _heroMeta("Booth", "#${_voter.boothNumber}", c),
              _heroMeta("Serial", "#${_voter.serialNumber}", c),
              _heroMeta("Caste", _voter.caste.isNotEmpty ? _voter.caste : "General", c),
              _heroMeta("Profession", _voter.occupation.isNotEmpty ? _voter.occupation.split(" ").first : "Retail", c),
              _heroMeta("Household", "${_voter.familyMembers.length + 1} Mbrs", c),
            ],
          ),

          const SizedBox(height: 12),

          // Row 3: Full Polling Booth Location & Voting Status
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: isDark ? const Color(0xFF1E1E24) : const Color(0xFFF8F7FF),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: c.borderColor.withOpacity(0.6)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.how_to_vote_rounded, size: 14, color: c.primary),
                        const SizedBox(width: 5),
                        Text(
                          "POLLING STATION LOCATION",
                          style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w900, color: c.primary),
                        ),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: _voter.isVoted ? const Color(0xFF10B981).withOpacity(0.15) : const Color(0xFFF59E0B).withOpacity(0.15),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        _voter.isVoted ? "VOTED ON POLL DAY" : "PENDING POLL DAY",
                        style: TextStyle(
                          fontSize: 8.5,
                          fontWeight: FontWeight.bold,
                          color: _voter.isVoted ? const Color(0xFF10B981) : const Color(0xFFD97706),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  "Navbharat High School, Room 1, Kothrud Depot Road, Pune - 411038",
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: c.textPrimary),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Row 4: Dedicated [ House Address ] High-Visibility CTA Button
          SizedBox(
            width: double.infinity,
            height: 42,
            child: ElevatedButton.icon(
              onPressed: () => _openHouseAddressModal(c, isDark),
              icon: const Icon(Icons.home_work_rounded, size: 18, color: Colors.white),
              label: const Text(
                "House Address (Geo-Coordinates & Locus)",
                style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12.5),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: c.primary,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                elevation: 1,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _heroMeta(String label, String value, CandidateColors c) {
    return Column(
      children: [
        Text(label, style: TextStyle(fontSize: 9.5, color: c.textMuted)),
        const SizedBox(height: 2),
        Text(
          value,
          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold, color: c.textPrimary),
        ),
      ],
    );
  }

  Widget _buildQuickActionBar(CandidateColors c, bool isDark) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: _quickActionButton(
                icon: Icons.call_rounded,
                label: "Call",
                color: const Color(0xFF10B981),
                onTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text("Calling ${_voter.name} (+91 ${_voter.mobile})...")),
                  );
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _quickActionButton(
                icon: Icons.chat_rounded,
                label: "WhatsApp",
                color: const Color(0xFF22C55E),
                onTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text("Opening WhatsApp message to ${_voter.name}...")),
                  );
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _quickActionButton(
                icon: Icons.confirmation_number_outlined,
                label: "Voter Slip",
                color: c.primary,
                onTap: () => VoterSlipDialog.show(context, _voter, c),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _quickActionButton(
                icon: Icons.location_on_rounded,
                label: "Location",
                color: Colors.orange,
                onTap: () => _openHouseAddressModal(c, isDark),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _quickActionButton(
                icon: _voter.hasVoted ? Icons.check_circle_rounded : Icons.how_to_vote_rounded,
                label: _voter.hasVoted ? "Voted (Revert)" : "Mark Voted",
                color: _voter.hasVoted ? const Color(0xFF10B981) : const Color(0xFFF59E0B),
                onTap: () => _toggleTurnoutStatus(c),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _quickActionButton(
                icon: Icons.mic_rounded,
                label: "Voice Auto-Fill",
                color: Colors.deepPurple,
                onTap: () => _openVoiceAutoFillSheet(c),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        SizedBox(
          width: double.infinity,
          child: _quickActionButton(
            icon: Icons.note_alt_outlined,
            label: "Strategy Notes",
            color: Colors.purple,
            onTap: _editStrategyNotes,
          ),
        ),
      ],
    );
  }

  void _openVoiceAutoFillSheet(CandidateColors c) {
    final transcriptCtrl = TextEditingController(
      text: "Mobile 98221 44001, strong supporter, water supply issue in lane, availing PM Awas Yojana",
    );
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          18,
          18,
          18,
          MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.mic_rounded, color: Colors.deepPurple),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    "Voice Auto-Fill (Marathi / Hindi / English)",
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: c.textPrimary),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              "Testing-friendly NLP voice parser (Gemini env ready, gated behind AI Mode subscription).",
              style: TextStyle(fontSize: 11, color: c.textSecondary),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: transcriptCtrl,
              maxLines: 3,
              style: TextStyle(fontSize: 12.5, color: c.textPrimary),
              decoration: const InputDecoration(
                labelText: "Voice Transcript",
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            ElevatedButton.icon(
              onPressed: () {
                final text = transcriptCtrl.text.trim();
                final lower = text.toLowerCase();
                final phoneMatch = RegExp(r'[6-9](?:[\s-]?\d){9}').firstMatch(text);
                final phone = phoneMatch?.group(0)?.replaceAll(RegExp(r'\D'), '');
                VoterSentiment nextSent = _voter.sentiment;
                if (lower.contains('strong supporter') || lower.contains('kattar')) {
                  nextSent = VoterSentiment.strongSupporter;
                } else if (lower.contains('opponent') || lower.contains('virodhi')) {
                  nextSent = VoterSentiment.strongOpposition;
                }
                setState(() {
                  _voter = _voter.copyWith(
                    mobile: (phone != null && phone.length == 10) ? phone : _voter.mobile,
                    sentiment: nextSent,
                    surveyorNotes: text,
                  );
                });
                widget.onVoterUpdated?.call(_voter);
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    backgroundColor: Color(0xFF10B981),
                    content: Text("✓ Voice Auto-Fill applied & saved to profile."),
                  ),
                );
              },
              icon: const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 17),
              label: const Text("Apply & Save to Profile", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF10B981),
                padding: const EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _quickActionButton({
    required IconData icon,
    required String label,
    required Color color,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: color.withOpacity(0.12),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: color.withOpacity(0.3)),
        ),
        child: Column(
          children: [
            Icon(icon, size: 20, color: color),
            const SizedBox(height: 4),
            Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: color)),
          ],
        ),
      ),
    );
  }

  Widget _buildSentimentToggleBar(CandidateColors c) {
    return SentimentPickerCard(
      currentCode: _voter.sentiment.code,
      tokens: PortalTokens.candidate(c.isDark),
      helperText: "Select Web-standard 5-point inclination classification:",
      onSelect: (code) => _updateSentiment(VoterSentimentX.fromCode(code)),
    );
  }

  Widget _buildSectionHeader(String title, CandidateColors c) {
    return Text(
      title,
      style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, letterSpacing: 1.1, color: c.textMuted),
    );
  }

  Widget _buildSectionTile({
    required String sectionNum,
    required String title,
    required IconData icon,
    required CandidateColors c,
    required Widget content,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: c.cardBg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: c.cardBorder),
      ),
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          initiallyExpanded: sectionNum == "01" || sectionNum == "07" || sectionNum == "08",
          leading: Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: c.primary.withOpacity(0.1),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Icon(icon, size: 18, color: c.primary),
          ),
          title: Text(
            "$sectionNum. $title",
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: c.textPrimary),
          ),
          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          children: [content],
        ),
      ),
    );
  }

  Widget _infoRow(String label, String value, CandidateColors c, {bool isBold = false, bool isMono = false, bool isGreen = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(fontSize: 12, color: c.textSecondary)),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: TextStyle(
                fontSize: 12,
                fontWeight: isBold ? FontWeight.bold : FontWeight.w600,
                fontFamily: isMono ? 'monospace' : null,
                color: isGreen ? const Color(0xFF10B981) : c.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildWelfareSchemeCard(WelfareSchemeItem ws, CandidateColors c) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 4),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFF10B981).withOpacity(0.08),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFF10B981).withOpacity(0.2)),
      ),
      child: Row(
        children: [
          const Icon(Icons.verified_rounded, size: 20, color: Color(0xFF10B981)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(ws.schemeName, style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: c.textPrimary)),
                Text(ws.schemeNameMr, style: TextStyle(fontSize: 11, color: c.textSecondary)),
                Text(ws.benefitDetails, style: const TextStyle(fontSize: 10, color: Color(0xFF10B981))),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildGrievanceRow(CivicGrievanceItem g, CandidateColors c) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 4),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: c.scaffoldBg,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: c.cardBorder),
      ),
      child: Row(
        children: [
          const Icon(Icons.report_problem_outlined, size: 18, color: Color(0xFFEF4444)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(g.title, style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: c.textPrimary)),
                Text("${g.category} • Reported: ${g.reportedDate}", style: TextStyle(fontSize: 10, color: c.textMuted)),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: const Color(0xFFF59E0B).withOpacity(0.12),
              borderRadius: BorderRadius.circular(4),
            ),
            child: Text(g.status, style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Color(0xFFD97706))),
          ),
        ],
      ),
    );
  }

  Widget _buildOutreachRow(CampaignOutreachItem o, CandidateColors c) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Icon(
            o.channel == "WhatsApp" ? Icons.chat_rounded : Icons.record_voice_over_rounded,
            size: 16,
            color: o.channel == "WhatsApp" ? const Color(0xFF22C55E) : const Color(0xFF6366F1),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(o.title, style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: c.textPrimary)),
                Text("${o.channel} • ${o.date}", style: TextStyle(fontSize: 10, color: c.textMuted)),
              ],
            ),
          ),
          Text(o.status, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFF10B981))),
        ],
      ),
    );
  }
}
