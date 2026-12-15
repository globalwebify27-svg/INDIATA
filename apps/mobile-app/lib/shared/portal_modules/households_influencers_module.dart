import 'package:flutter/material.dart';
import '../api/repositories/portal_repositories.dart';
import '../design_system/portal_tokens.dart';
import '../voter_core/voter_widgets.dart';

class SharedHouseholdCardData {
  final String familyId;
  final String boothNumber;
  final String houseNo;
  final String headName;
  final int membersCount;
  final int supportersCount;
  final String dominantSentimentCode;

  const SharedHouseholdCardData({
    required this.familyId,
    required this.boothNumber,
    required this.houseNo,
    required this.headName,
    required this.membersCount,
    required this.supportersCount,
    required this.dominantSentimentCode,
  });
}

class _LocalInfluencerItem {
  final String id;
  final String name;
  final String category;
  final String boothNumber;
  final int estimatedReach;
  final String leaningCode;
  int outreachCount;

  _LocalInfluencerItem({
    required this.id,
    required this.name,
    required this.category,
    required this.boothNumber,
    required this.estimatedReach,
    required this.leaningCode,
    this.outreachCount = 0,
  });
}

class HouseholdsInfluencersModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final List<SharedHouseholdCardData> households;
  final bool wrapInScaffold;

  const HouseholdsInfluencersModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.households = const [],
    this.wrapInScaffold = true,
  });

  @override
  State<HouseholdsInfluencersModuleScreen> createState() =>
      _HouseholdsInfluencersModuleScreenState();
}

class _HouseholdsInfluencersModuleScreenState
    extends State<HouseholdsInfluencersModuleScreen> {
  int _tab = 0; // 0 = Households, 1 = Influencers
  String _search = '';
  List<SharedHouseholdCardData> _liveHouseholds = [];

  @override
  void initState() {
    super.initState();
    _syncLiveHouseholdsAndInfluencers();
  }

  Future<void> _syncLiveHouseholdsAndInfluencers() async {
    final repo = PortalRepositoryRegistry.instance;
    if (!repo.client.hasSession) return;
    try {
      final hRes = await repo.operations.fetchHouseholds();
      final hRaw = hRes.data;
      final hList = hRaw is List
          ? hRaw
          : (hRaw is Map && hRaw['households'] is List
              ? hRaw['households'] as List
              : (hRaw is Map && hRaw['items'] is List
                  ? hRaw['items'] as List
                  : []));
      if (mounted && hList.isNotEmpty) {
        setState(() {
          _liveHouseholds = hList.whereType<Map>().map((m) {
            return SharedHouseholdCardData(
              familyId: (m['familyId'] ?? '').toString(),
              boothNumber: (m['boothNumber'] ?? '101').toString(),
              houseNo: (m['houseNo'] ?? '—').toString(),
              headName: (m['headName'] ?? m['kutumbPramukhName'] ?? 'Head of Family').toString(),
              membersCount: int.tryParse('${m['membersCount'] ?? 1}') ?? 1,
              supportersCount: int.tryParse('${m['supportersCount'] ?? 0}') ?? 0,
              dominantSentimentCode: (m['dominantClassification'] ?? m['dominantSentiment'] ?? 'NEUTRAL').toString(),
            );
          }).toList();
        });
      }
    } catch (_) {}

    try {
      final iRes = await repo.operations.fetchInfluencers();
      final iRaw = iRes.data;
      final iList = iRaw is List
          ? iRaw
          : (iRaw is Map && iRaw['influencers'] is List
              ? iRaw['influencers'] as List
              : (iRaw is Map && iRaw['items'] is List
                  ? iRaw['items'] as List
                  : []));
      if (mounted && iList.isNotEmpty) {
        setState(() {
          _influencers
            ..clear()
            ..addAll(iList.whereType<Map>().map((m) {
              return _LocalInfluencerItem(
                id: (m['id'] ?? '').toString(),
                name: (m['name'] ?? 'Influencer').toString(),
                category: (m['category'] ?? 'Community Lead').toString(),
                boothNumber: (m['boothNumber'] ?? '101').toString(),
                estimatedReach: int.tryParse('${m['estimatedReach'] ?? 50}') ?? 50,
                leaningCode: (m['leaningCode'] ?? 'NEUTRAL').toString(),
                outreachCount: int.tryParse('${m['outreachCount'] ?? 0}') ?? 0,
              );
            }));
        });
      }
    } catch (_) {}
  }

  final List<_LocalInfluencerItem> _influencers = [
    _LocalInfluencerItem(
      id: 'inf-1',
      name: 'Rajesh Vithal Patil',
      category: 'Mandal & Housing Society Chair',
      boothNumber: '101',
      estimatedReach: 140,
      leaningCode: 'STRONG_SUPPORTER',
      outreachCount: 4,
    ),
    _LocalInfluencerItem(
      id: 'inf-2',
      name: 'Dr. Sunanda Joshi',
      category: 'Senior Women Bachat Gat Lead',
      boothNumber: '101',
      estimatedReach: 210,
      leaningCode: 'LEANING_SUPPORTER',
      outreachCount: 2,
    ),
    _LocalInfluencerItem(
      id: 'inf-3',
      name: 'Haji Salim Shaikh',
      category: 'Traders Association Secretary',
      boothNumber: '103',
      estimatedReach: 185,
      leaningCode: 'NEUTRAL',
      outreachCount: 1,
    ),
  ];

  List<SharedHouseholdCardData> get _effectiveHouseholds {
    if (_liveHouseholds.isNotEmpty) return _liveHouseholds;
    if (widget.households.isNotEmpty) return widget.households;
    return const [
      SharedHouseholdCardData(
        familyId: 'FAM-101-142-PATIL',
        boothNumber: '101',
        houseNo: '142',
        headName: 'Rajesh Vithal Patil',
        membersCount: 4,
        supportersCount: 3,
        dominantSentimentCode: 'STRONG_SUPPORTER',
      ),
      SharedHouseholdCardData(
        familyId: 'FAM-101-145-KULKARNI',
        boothNumber: '101',
        houseNo: '145',
        headName: 'Ganesh Anant Kulkarni',
        membersCount: 3,
        supportersCount: 2,
        dominantSentimentCode: 'LEANING_SUPPORTER',
      ),
      SharedHouseholdCardData(
        familyId: 'FAM-102-90-DESHMUKH',
        boothNumber: '102',
        houseNo: '90',
        headName: 'Vikram R. Deshmukh',
        membersCount: 5,
        supportersCount: 2,
        dominantSentimentCode: 'NEUTRAL',
      ),
    ];
  }

  void _openAddInfluencerModal() {
    final t = widget.tokens;
    final nameCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Bachat Gat / Society Lead');
    final boothCtrl = TextEditingController(text: '101');
    final reachCtrl = TextEditingController(text: '85');

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(PortalRadius.modal)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          16,
          16,
          16,
          MediaQuery.of(context).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Map Community Influencer',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: t.textPrimary,
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: nameCtrl,
              style: TextStyle(color: t.textPrimary, fontSize: 13),
              decoration: const InputDecoration(labelText: 'Influencer Name *'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: catCtrl,
              style: TextStyle(color: t.textPrimary, fontSize: 13),
              decoration: const InputDecoration(labelText: 'Organization / Role'),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: boothCtrl,
                    style: TextStyle(color: t.textPrimary, fontSize: 13),
                    decoration: const InputDecoration(labelText: 'Booth #'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: reachCtrl,
                    keyboardType: TextInputType.number,
                    style: TextStyle(color: t.textPrimary, fontSize: 13),
                    decoration: const InputDecoration(labelText: 'Est. Vote Reach'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            ElevatedButton(
              onPressed: () async {
                if (nameCtrl.text.trim().isEmpty) return;
                final name = nameCtrl.text.trim();
                final cat = catCtrl.text.trim();
                final booth = boothCtrl.text.trim();
                final reach = int.tryParse(reachCtrl.text.trim()) ?? 50;
                if (PortalRepositoryRegistry.instance.client.hasSession) {
                  try {
                    await PortalRepositoryRegistry.instance.operations
                        .createInfluencer({
                      'name': name,
                      'category': cat,
                      'boothNumber': booth,
                      'estimatedReach': reach,
                      'leaningCode': 'LEANING_SUPPORTER',
                    });
                  } catch (_) {}
                }
                if (!mounted) return;
                setState(() {
                  _influencers.insert(
                    0,
                    _LocalInfluencerItem(
                      id: 'inf-${DateTime.now().millisecondsSinceEpoch}',
                      name: name,
                      category: cat,
                      boothNumber: booth,
                      estimatedReach: reach,
                      leaningCode: 'LEANING_SUPPORTER',
                      outreachCount: 1,
                    ),
                  );
                });
                Navigator.pop(ctx);
              },
              style: ElevatedButton.styleFrom(backgroundColor: t.primary),
              child: const Text(
                'Save Influencer',
                style:
                    TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final households = _effectiveHouseholds.where((h) {
      if (_search.isEmpty) return true;
      final q = _search.toLowerCase();
      return h.headName.toLowerCase().contains(q) ||
          h.familyId.toLowerCase().contains(q) ||
          h.houseNo.toLowerCase().contains(q);
    }).toList();

    final influencers = _influencers.where((inf) {
      if (_search.isEmpty) return true;
      final q = _search.toLowerCase();
      return inf.name.toLowerCase().contains(q) ||
          inf.category.toLowerCase().contains(q);
    }).toList();

    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: ChoiceChip(
                label: Text('Kutumb Households (${households.length})'),
                selected: _tab == 0,
                selectedColor: t.primary,
                labelStyle: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.bold,
                  color: _tab == 0 ? Colors.white : t.textPrimary,
                ),
                onSelected: (_) => setState(() => _tab = 0),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: ChoiceChip(
                label: Text('Influencers (${influencers.length})'),
                selected: _tab == 1,
                selectedColor: t.primary,
                labelStyle: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.bold,
                  color: _tab == 1 ? Colors.white : t.textPrimary,
                ),
                onSelected: (_) => setState(() => _tab = 1),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                onChanged: (v) => setState(() => _search = v),
                style: TextStyle(color: t.textPrimary, fontSize: 12.5),
                decoration: InputDecoration(
                  hintText: _tab == 0
                      ? 'Search Kutumb Head, Family ID, House #...'
                      : 'Search Influencer Name or Mandal...',
                  hintStyle: TextStyle(color: t.textSecondary, fontSize: 12),
                  prefixIcon:
                      Icon(Icons.search, size: 18, color: t.textSecondary),
                  filled: true,
                  fillColor: t.cardBg,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(PortalRadius.control),
                    borderSide: BorderSide(color: t.border),
                  ),
                  contentPadding: const EdgeInsets.symmetric(vertical: 8),
                ),
              ),
            ),
            if (_tab == 1) ...[
              const SizedBox(width: 8),
              ElevatedButton.icon(
                onPressed: _openAddInfluencerModal,
                icon: const Icon(Icons.add, size: 16, color: Colors.white),
                label: const Text('Add', style: TextStyle(color: Colors.white)),
                style: ElevatedButton.styleFrom(backgroundColor: t.primary),
              ),
            ],
          ],
        ),
        const SizedBox(height: 12),
        if (_tab == 0)
          ...households.map(
            (h) => Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: t.cardBg,
                borderRadius: BorderRadius.circular(PortalRadius.card),
                border: Border.all(color: t.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          h.headName,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: t.textPrimary,
                          ),
                        ),
                      ),
                      SentimentBadge(
                        classificationCode: h.dominantSentimentCode,
                        isDark: t.isDark,
                        compact: true,
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${h.familyId} • Booth #${h.boothNumber} • H.No ${h.houseNo}',
                    style: TextStyle(fontSize: 11, color: t.textSecondary),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Members: ${h.membersCount} • Supporters: ${h.supportersCount}',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: t.primary,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 7, vertical: 2),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF59E0B).withOpacity(0.14),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: const Text(
                          'KUTUMB PRAMUKH',
                          style: TextStyle(
                            fontSize: 8.5,
                            fontWeight: FontWeight.w900,
                            color: Color(0xFFD97706),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          )
        else
          ...influencers.map(
            (inf) => Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: t.cardBg,
                borderRadius: BorderRadius.circular(PortalRadius.card),
                border: Border.all(color: t.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          inf.name,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: t.textPrimary,
                          ),
                        ),
                      ),
                      SentimentBadge(
                        classificationCode: inf.leaningCode,
                        isDark: t.isDark,
                        compact: true,
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${inf.category} • Booth #${inf.boothNumber}',
                    style: TextStyle(fontSize: 11, color: t.textSecondary),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Est. Vote Reach: ${inf.estimatedReach} • Touchpoints: ${inf.outreachCount}',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: t.secondary,
                        ),
                      ),
                      TextButton(
                        onPressed: () {
                          setState(() => inf.outreachCount += 1);
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content:
                                  Text('Logged outreach touchpoint for ${inf.name}.'),
                            ),
                          );
                        },
                        child: const Text('Log Outreach',
                            style: TextStyle(fontSize: 11)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );

    if (!widget.wrapInScaffold) return body;
    return Scaffold(
      backgroundColor: t.scaffoldBg,
      appBar: AppBar(
        backgroundColor: t.appBarBg,
        elevation: 0.5,
        title: Text(
          'Households & Influencers',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: t.textPrimary,
          ),
        ),
      ),
      body: body,
    );
  }
}
