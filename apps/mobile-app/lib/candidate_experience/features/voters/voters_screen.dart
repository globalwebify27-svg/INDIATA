import 'package:flutter/material.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../core/theme/candidate_theme.dart';
import 'models/voter_model.dart';
import 'data/voters_mock_data.dart';
import 'widgets/voter_card.dart';
import 'widgets/voter_filter_sheet.dart';
import 'screens/voter_profile_screen.dart';
import '../../../shared/design_system/portal_tokens.dart';
import '../../../shared/portal_modules/households_influencers_module.dart';

class VotersScreen extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;
  final Function(String)? onOpenVoterDossier;

  const VotersScreen({
    super.key,
    required this.c,
    required this.isDark,
    this.onOpenVoterDossier,
  });

  @override
  State<VotersScreen> createState() => _VotersScreenState();
}

class _VotersScreenState extends State<VotersScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<VoterModel> _allVoters = [];
  String _activeQuickFilter = "All";
  VoterFilterState _filterState = VoterFilterState();
  String _sortBy = "Serial"; // Serial, Name, Age, House

  final List<String> _quickFilterList = [
    "All",
    "Strong Supporter",
    "Leaning Supporter",
    "Neutral",
    "Leaning Opposition",
    "Strong Opposition",
    "Voted On Poll Day",
    "Not Voted",
    "Youth (<30)",
    "Middle Aged (30-59)",
    "Senior Citizens (60+)",
    "Female Voters",
    "Male Voters",
    "Unvisited Doorstep",
    "Survey Completed",
    "Key Influencers",
    "Head of Family",
    "Household & Influence",
    "Booth #42",
    "Booth #104",
    "Booth #78",
    "Booth #15",
    "Booth #162",
    "Booth #198",
    "Ladki Bahin Beneficiaries",
    "PM Awas Beneficiaries",
    "Open Grievance Tickets",
  ];

  @override
  void initState() {
    super.initState();
    _allVoters = List.from(VotersMockData.voters);
    _loadLiveVoters();
  }

  Future<void> _loadLiveVoters() async {
    try {
      final res = await PortalRepositoryRegistry.instance.voters.fetchVoters(
        page: 1,
        limit: 100,
      );
      final raw = res.data;
      final list = raw is List
          ? raw
          : (raw is Map && raw['items'] is List
              ? raw['items'] as List
              : (raw is Map && raw['voters'] is List
                  ? raw['voters'] as List
                  : []));
      if (mounted && list.isNotEmpty) {
        setState(() {
          _allVoters = list.whereType<Map>().map((rawItem) {
            final m = Map<String, dynamic>.from(rawItem);
            final g = (m['gender'] ?? 'MALE').toString().toUpperCase();
            final gender = g.startsWith('F')
                ? VoterGender.female
                : (g.startsWith('O') ? VoterGender.other : VoterGender.male);
            final cls = (m['classification'] ?? m['sentiment'] ?? 'NEUTRAL').toString();
            return VoterModel(
              id: (m['id'] ?? '').toString(),
              epic: (m['epicId'] ?? m['epic'] ?? '').toString(),
              serialNumber: (m['serialNumber'] ?? m['serialNo'] ?? '1').toString(),
              boothNumber: int.tryParse('${m['boothNumber'] ?? 101}') ?? 101,
              constituency: (m['constituencyName'] ?? '215 - Kasba Peth').toString(),
              name: (m['name'] ?? 'Voter').toString(),
              nameMr: (m['marathiName'] ?? m['nameMr'] ?? m['name'] ?? '').toString(),
              age: int.tryParse('${m['age'] ?? 35}') ?? 35,
              gender: gender,
              guardianName: (m['guardianName'] ?? m['fatherHusbandName'] ?? '—').toString(),
              mobile: (m['phone'] ?? m['mobile'] ?? '').toString(),
              whatsapp: (m['whatsapp'] ?? m['phone'] ?? '').toString(),
              houseNumber: (m['houseNumber'] ?? m['houseNo'] ?? '—').toString(),
              buildingOrChawl: (m['buildingName'] ?? '').toString(),
              street: (m['street'] ?? '').toString(),
              area: (m['area'] ?? m['ward'] ?? '').toString(),
              landmark: (m['landmark'] ?? '').toString(),
              communityGroup: (m['caste'] ?? m['communityGroup'] ?? 'General').toString(),
              subCaste: (m['subCaste'] ?? '').toString(),
              sentiment: VoterSentimentX.fromCode(cls),
              isKeyInfluencer: m['isImportant'] == true || m['isKeyInfluencer'] == true,
              familyId: (m['familyId'] ?? 'FAM-${m['boothNumber'] ?? 101}-${m['houseNo'] ?? 1}').toString(),
              isHeadOfFamily: m['isKutumbPramukh'] == true || m['isHeadOfFamily'] == true,
              kutumbPramukhSource: (m['kutumbPramukhSource'] ?? 'AUTO').toString(),
              kutumbPramukhLocked: m['kutumbPramukhLocked'] == true,
              isSurveyed: m['isVisited'] == true || m['isSurveyed'] == true,
              hasVoted: m['hasVoted'] == true,
            );
          }).toList();
        });
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<VoterModel> get _filteredVoters {
    final q = _searchController.text.trim().toLowerCase();

    return _allVoters.where((v) {
      // 1. Search Query (Bilingual English / Marathi / EPIC / House / Mobile)
      if (q.isNotEmpty) {
        final matchName = v.name.toLowerCase().contains(q);
        final matchNameMr = v.nameMr.contains(q);
        final matchEpic = v.epic.toLowerCase().contains(q);
        final matchHouse = v.houseNumber.toLowerCase().contains(q);
        final matchMobile = v.mobile.contains(q);
        final matchArea = v.area.toLowerCase().contains(q);

        if (!matchName && !matchNameMr && !matchEpic && !matchHouse && !matchMobile && !matchArea) {
          return false;
        }
      }

      // 2. Quick Filters (5-Point Sentiment + Polling Turnout + Demographics)
      if (_activeQuickFilter != "All") {
        if (_activeQuickFilter == "Strong Supporter" && v.sentiment != VoterSentiment.strongSupporter) return false;
        if (_activeQuickFilter == "Leaning Supporter" && v.sentiment != VoterSentiment.leaningSupporter) return false;
        if (_activeQuickFilter == "Neutral" && v.sentiment != VoterSentiment.neutral) return false;
        if (_activeQuickFilter == "Leaning Opposition" && v.sentiment != VoterSentiment.leaningOpposition) return false;
        if (_activeQuickFilter == "Strong Opposition" && v.sentiment != VoterSentiment.strongOpposition) return false;
        if (_activeQuickFilter == "Voted On Poll Day" && !v.hasVoted) return false;
        if (_activeQuickFilter == "Not Voted" && v.hasVoted) return false;
        if (_activeQuickFilter.startsWith("Youth") && v.age >= 30) return false;
        if (_activeQuickFilter.startsWith("Middle Aged") && (v.age < 30 || v.age >= 60)) return false;
        if (_activeQuickFilter.startsWith("Senior Citizens") && v.age < 60) return false;
        if (_activeQuickFilter == "Female Voters" && v.gender != VoterGender.female) return false;
        if (_activeQuickFilter == "Male Voters" && v.gender != VoterGender.male) return false;
        if (_activeQuickFilter == "Unvisited Doorstep" && v.isSurveyed) return false;
        if (_activeQuickFilter == "Survey Completed" && !v.isSurveyed) return false;
        if (_activeQuickFilter == "Key Influencers" && !v.isKeyInfluencer) return false;
        if (_activeQuickFilter == "Head of Family" && !v.isHeadOfFamily) return false;
        if (_activeQuickFilter == "Booth #42" && v.boothNumber != 42) return false;
        if (_activeQuickFilter == "Booth #104" && v.boothNumber != 104) return false;
        if (_activeQuickFilter == "Booth #78" && v.boothNumber != 78) return false;
        if (_activeQuickFilter == "Booth #15" && v.boothNumber != 15) return false;
        if (_activeQuickFilter == "Booth #162" && v.boothNumber != 162) return false;
        if (_activeQuickFilter == "Booth #198" && v.boothNumber != 198) return false;
        if (_activeQuickFilter.startsWith("Ladki Bahin") && !v.welfareSchemes.any((w) => w.schemeName.contains("Ladki Bahin"))) return false;
        if (_activeQuickFilter.startsWith("PM Awas") && !v.welfareSchemes.any((w) => w.schemeName.contains("Awas"))) return false;
        if (_activeQuickFilter.startsWith("Open Grievance") && v.grievances.isEmpty) return false;
      }

      // 3. Advanced Sheet Filter (Multi-Select Accordions Support)
      if (!_filterState.isDefault) {
        // Sentiment multi-select (Web 5-point labels)
        if (_filterState.sentiments.isNotEmpty) {
          if (!_filterState.sentiments.contains(v.sentiment.label)) return false;
        }

        // Community multi-select
        if (_filterState.communities.isNotEmpty && !_filterState.communities.contains(v.communityGroup)) {
          return false;
        }

        // Booths multi-select
        if (_filterState.booths.isNotEmpty && !_filterState.booths.contains(v.boothNumber)) {
          return false;
        }

        // Age brackets multi-select
        if (_filterState.ageBrackets.isNotEmpty) {
          bool ageMatch = false;
          for (final b in _filterState.ageBrackets) {
            if (b.startsWith("18-25") && v.age >= 18 && v.age <= 25) ageMatch = true;
            if (b.startsWith("26-40") && v.age >= 26 && v.age <= 40) ageMatch = true;
            if (b.startsWith("41-60") && v.age >= 41 && v.age <= 60) ageMatch = true;
            if (b.startsWith("60+") && v.age >= 60) ageMatch = true;
          }
          if (!ageMatch) return false;
        }

        if (_filterState.gender == "Male" && v.gender != VoterGender.male) return false;
        if (_filterState.gender == "Female" && v.gender != VoterGender.female) return false;

        if (_filterState.surveyStatus == "Survey Completed" && !v.isSurveyed) return false;
        if (_filterState.surveyStatus == "Unvisited Doorstep" && v.isSurveyed) return false;

        if (_filterState.slipStatus == "Delivered" && !v.isSlipDistributed) return false;
        if (_filterState.slipStatus == "Pending Delivery" && v.isSlipDistributed) return false;

        if (_filterState.onlyInfluencers && !v.isKeyInfluencer) return false;
        if (_filterState.onlyFamilyHeads && !v.isHeadOfFamily) return false;
        if (_filterState.onlyWelfareBeneficiaries && v.welfareSchemes.isEmpty) return false;
      }

      return true;
    }).toList()
      ..sort((a, b) {
        if (_sortBy == "Booth") {
          final cmp = a.boothNumber.compareTo(b.boothNumber);
          return cmp != 0 ? cmp : a.serialNumber.compareTo(b.serialNumber);
        }
        if (_sortBy == "Name") return a.name.compareTo(b.name);
        if (_sortBy == "Age") return a.age.compareTo(b.age);
        if (_sortBy == "House") return a.houseNumber.compareTo(b.houseNumber);
        return a.serialNumber.compareTo(b.serialNumber); // default
      });
  }

  void _openDossier(VoterModel voter) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => VoterProfileScreen(
          voter: voter,
          c: widget.c,
          onVoterUpdated: (updated) {
            setState(() {
              final idx = _allVoters.indexWhere((x) => x.id == updated.id);
              if (idx != -1) {
                _allVoters[idx] = updated;
              }
              final mockIdx = VotersMockData.voters.indexWhere((x) => x.id == updated.id);
              if (mockIdx != -1) {
                VotersMockData.voters[mockIdx] = updated;
              }
            });
          },
        ),
      ),
    );
  }

  void _openAddVoterSheet() {
    final nameCtrl = TextEditingController();
    final nameMrCtrl = TextEditingController();
    final epicCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final boothCtrl = TextEditingController(text: "42");
    final ageCtrl = TextEditingController(text: "32");
    final c = widget.c;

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
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Icon(Icons.person_add_alt_1_rounded, color: c.primary, size: 22),
                      const SizedBox(width: 8),
                      Text(
                        "Add New Elector",
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: c.textPrimary),
                      ),
                    ],
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: nameCtrl,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: InputDecoration(
                  labelText: "Full Name (English) *",
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: nameMrCtrl,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: InputDecoration(
                  labelText: "Marathi Name (मराठी नाव)",
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: TextField(
                      controller: epicCtrl,
                      style: TextStyle(color: c.textPrimary, fontSize: 13),
                      decoration: InputDecoration(
                        labelText: "EPIC ID *",
                        hintText: "MH/04/042/00999",
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: boothCtrl,
                      keyboardType: TextInputType.number,
                      style: TextStyle(color: c.textPrimary, fontSize: 13),
                      decoration: InputDecoration(
                        labelText: "Booth #",
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: TextField(
                      controller: phoneCtrl,
                      keyboardType: TextInputType.phone,
                      style: TextStyle(color: c.textPrimary, fontSize: 13),
                      decoration: InputDecoration(
                        labelText: "Mobile Number *",
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: ageCtrl,
                      keyboardType: TextInputType.number,
                      style: TextStyle(color: c.textPrimary, fontSize: 13),
                      decoration: InputDecoration(
                        labelText: "Age",
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: () {
                  if (nameCtrl.text.trim().isEmpty ||
                      epicCtrl.text.trim().isEmpty ||
                      phoneCtrl.text.trim().isEmpty) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        backgroundColor: Colors.red,
                        content: Text("Name, EPIC ID, and Mobile Number are required."),
                      ),
                    );
                    return;
                  }
                  final created = VoterModel(
                    id: "VOT-NEW-${DateTime.now().millisecondsSinceEpoch % 10000}",
                    epic: epicCtrl.text.trim(),
                    serialNumber: "${_allVoters.length + 1}",
                    boothNumber: int.tryParse(boothCtrl.text.trim()) ?? 42,
                    name: nameCtrl.text.trim(),
                    nameMr: nameMrCtrl.text.trim().isEmpty ? nameCtrl.text.trim() : nameMrCtrl.text.trim(),
                    age: int.tryParse(ageCtrl.text.trim()) ?? 32,
                    gender: VoterGender.male,
                    guardianName: "Self",
                    mobile: phoneCtrl.text.trim(),
                    whatsapp: phoneCtrl.text.trim(),
                    houseNumber: "NEW-01",
                    buildingOrChawl: "Constituency Roll Entry",
                    street: "Kasba Peth",
                    area: "Kasba Peth",
                    landmark: "Main Road",
                    communityGroup: "General",
                    subCaste: "General",
                    sentiment: VoterSentiment.neutral,
                    familyId: "FAM-NEW-${DateTime.now().millisecondsSinceEpoch % 1000}",
                    isSurveyed: false,
                  );
                  setState(() {
                    _allVoters.insert(0, created);
                    VotersMockData.voters.insert(0, created);
                  });
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      backgroundColor: c.green,
                      content: Text("Added ${created.name} (${created.epic}) to Voters Directory."),
                    ),
                  );
                },
                icon: const Icon(Icons.check_circle_outline_rounded, size: 18),
                label: const Text("Save New Elector", style: TextStyle(fontWeight: FontWeight.bold)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showSortDialog() {
    showDialog(
      context: context,
      builder: (ctx) => SimpleDialog(
        backgroundColor: widget.c.cardBg,
        title: Text("Sort Electorate By", style: TextStyle(color: widget.c.textPrimary)),
        children: [
          _sortOption("Booth Number", "Booth"),
          _sortOption("Serial Number (Electoral Roll)", "Serial"),
          _sortOption("Voter Name (A to Z)", "Name"),
          _sortOption("Voter Age (Ascending)", "Age"),
          _sortOption("House Number", "House"),
        ],
      ),
    );
  }

  Widget _sortOption(String label, String key) {
    final isSel = _sortBy == key;
    return SimpleDialogOption(
      onPressed: () {
        setState(() => _sortBy = key);
        Navigator.pop(context);
      },
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: TextStyle(fontSize: 13, fontWeight: isSel ? FontWeight.bold : FontWeight.normal, color: widget.c.textPrimary)),
          if (isSel) Icon(Icons.check_rounded, size: 18, color: widget.c.primary),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    final results = _filteredVoters;

    return Column(
      children: [
        // 1. Search Bar & Filter Buttons
        Container(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          color: c.appBarBg,
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _searchController,
                      style: TextStyle(color: c.textPrimary, fontSize: 13),
                      decoration: InputDecoration(
                        hintText: "Search Name, मराठी नाव, EPIC, House...",
                        hintStyle: TextStyle(fontSize: 12, color: c.textMuted),
                        prefixIcon: Icon(Icons.search_rounded, size: 20, color: c.primary),
                        suffixIcon: _searchController.text.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.clear_rounded, size: 18),
                                onPressed: () {
                                  _searchController.clear();
                                  setState(() {});
                                },
                              )
                            : null,
                        filled: true,
                        fillColor: c.cardBg,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(color: c.cardBorder),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(color: c.cardBorder),
                        ),
                      ),
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  const SizedBox(width: 8),

                  // + Add Voter Button (Matching Web Total Voters "+ Add Elector")
                  InkWell(
                    onTap: _openAddVoterSheet,
                    borderRadius: BorderRadius.circular(10),
                    child: Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: c.primary,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.person_add_alt_1_rounded, size: 20, color: Colors.white),
                    ),
                  ),
                  const SizedBox(width: 6),

                  // Filter Trigger Button
                  InkWell(
                    onTap: () {
                      VoterFilterSheet.show(context, _filterState, c, (applied) {
                        setState(() => _filterState = applied);
                      });
                    },
                    borderRadius: BorderRadius.circular(10),
                    child: Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: !_filterState.isDefault ? c.primary : c.cardBg,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: c.cardBorder),
                      ),
                      child: Icon(
                        Icons.tune_rounded,
                        size: 20,
                        color: !_filterState.isDefault ? Colors.white : c.textSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),

                  // Sort Button
                  InkWell(
                    onTap: _showSortDialog,
                    borderRadius: BorderRadius.circular(10),
                    child: Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: c.cardBg,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: c.cardBorder),
                      ),
                      child: Icon(Icons.sort_rounded, size: 20, color: c.textSecondary),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              // 2. Horizontal 22 Quick Filter Chips
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: _quickFilterList.map((filter) {
                    final isSel = _activeQuickFilter == filter;
                    return Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        label: Text(filter),
                        selected: isSel,
                        selectedColor: c.primary,
                        backgroundColor: c.cardBg,
                        labelStyle: TextStyle(
                          fontSize: 11,
                          fontWeight: isSel ? FontWeight.bold : FontWeight.w500,
                          color: isSel ? Colors.white : c.textSecondary,
                        ),
                        side: BorderSide(color: isSel ? c.primary : c.cardBorder),
                        onSelected: (val) {
                          if (filter == "Household & Influence") {
                            final households = _allVoters
                                .where((v) => v.isHeadOfFamily || v.isKeyInfluencer)
                                .map(
                                  (v) => SharedHouseholdCardData(
                                    familyId: v.familyId,
                                    boothNumber: '${v.boothNumber}',
                                    houseNo: v.houseNumber,
                                    headName: v.name,
                                    membersCount: v.familyMembers.isEmpty ? 1 : v.familyMembers.length,
                                    supportersCount: v.familyMembers
                                        .where((m) =>
                                            m.sentiment == VoterSentiment.strongSupporter ||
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
                          if (val) setState(() => _activeQuickFilter = filter);
                        },
                      ),
                    );
                  }).toList(),
                ),
              ),
            ],
          ),
        ),

        // 3. Electorate Results Counter
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          color: c.scaffoldBg,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                "Displaying ${results.length} of 248,510 Voters",
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: c.textMuted),
              ),
              Text(
                "Sort: $_sortBy",
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: c.primary),
              ),
            ],
          ),
        ),

        // 4. Voters List or Empty State
        Expanded(
          child: results.isNotEmpty
              ? ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
                  itemCount: results.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (context, index) {
                    final voter = results[index];
                    return VoterCard(
                      voter: voter,
                      c: c,
                      onTap: () => _openDossier(voter),
                    );
                  },
                )
              : Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.person_search_rounded, size: 54, color: c.textMuted),
                      const SizedBox(height: 12),
                      Text(
                        "No matching voters found",
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: c.textPrimary),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        "Try clearing your search query or reset filter parameters.",
                        style: TextStyle(fontSize: 12, color: c.textSecondary),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: () {
                          setState(() {
                            _searchController.clear();
                            _activeQuickFilter = "All";
                            _filterState.reset();
                          });
                        },
                        style: ElevatedButton.styleFrom(backgroundColor: c.primary),
                        child: const Text("Reset All Filters", style: TextStyle(color: Colors.white, fontSize: 12)),
                      ),
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}
