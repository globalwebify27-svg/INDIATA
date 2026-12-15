import 'package:flutter/material.dart';
import '../api/repositories/portal_repositories.dart';
import '../design_system/portal_tokens.dart';

class HarkatObjectionRecord {
  final String id;
  final String objectionNumber;
  final String voterName;
  final String epicId;
  final String boothNumber;
  final String objectionType; // DUPLICATE_DUBAR | WRONG_EPIC | WRONG_BOOTH | SHIFTED_DECEASED | ADDRESS_MISMATCH
  final String eciFormType; // FORM_7 | FORM_8
  String status; // DRAFT | VERIFIED | FILED
  final String reason;

  HarkatObjectionRecord({
    required this.id,
    required this.objectionNumber,
    required this.voterName,
    required this.epicId,
    required this.boothNumber,
    required this.objectionType,
    required this.eciFormType,
    required this.status,
    required this.reason,
  });
}

class HarkatObjectionsModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final bool wrapInScaffold;
  final List<Map<String, String>> candidateVoters;

  const HarkatObjectionsModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.wrapInScaffold = true,
    this.candidateVoters = const [],
  });

  @override
  State<HarkatObjectionsModuleScreen> createState() =>
      _HarkatObjectionsModuleScreenState();
}

class _HarkatObjectionsModuleScreenState
    extends State<HarkatObjectionsModuleScreen> {
  static const Map<String, String> _typeLabels = {
    'DUPLICATE_DUBAR': 'Duplicate / Dubar Voter',
    'WRONG_EPIC': 'Wrong / Missing EPIC ID',
    'WRONG_BOOTH': 'Wrong Booth Allocation',
    'SHIFTED_DECEASED': 'Shifted / Deceased Voter',
    'ADDRESS_MISMATCH': 'Address Mismatch',
  };

  String _formFilter = 'ALL';
  String _search = '';

  @override
  void initState() {
    super.initState();
    _syncLiveObjections();
  }

  Future<void> _syncLiveObjections() async {
    final repo = PortalRepositoryRegistry.instance;
    if (!repo.client.hasSession) return;
    try {
      final res = await repo.operations.fetchHarkatObjections();
      final raw = res.data;
      final list = raw is List
          ? raw
          : (raw is Map && raw['items'] is List ? raw['items'] as List : []);
      if (mounted && list.isNotEmpty) {
        setState(() {
          _records
            ..clear()
            ..addAll(list.whereType<Map>().map((m) {
              return HarkatObjectionRecord(
                id: (m['id'] ?? '').toString(),
                objectionNumber: (m['objectionNumber'] ?? 'HRK-${m['id']}').toString(),
                voterName: (m['voterName'] ?? 'Voter').toString(),
                epicId: (m['epicId'] ?? '—').toString(),
                boothNumber: (m['boothNumber'] ?? '101').toString(),
                objectionType: (m['objectionType'] ?? 'DUPLICATE_DUBAR').toString(),
                eciFormType: (m['eciFormType'] ?? 'FORM_7').toString(),
                status: (m['status'] ?? 'DRAFT').toString(),
                reason: (m['reason'] ?? '').toString(),
              );
            }));
        });
      }
    } catch (_) {}
  }

  final List<HarkatObjectionRecord> _records = [
    HarkatObjectionRecord(
      id: 'hk-1',
      objectionNumber: 'HRK-2026-101',
      voterName: 'Ramesh D. Shinde',
      epicId: 'MH/04/101/00891',
      boothNumber: '101',
      objectionType: 'DUPLICATE_DUBAR',
      eciFormType: 'FORM_7',
      status: 'VERIFIED',
      reason: 'Listed twice under Serial #118 and #492 with same EPIC.',
    ),
    HarkatObjectionRecord(
      id: 'hk-2',
      objectionNumber: 'HRK-2026-102',
      voterName: 'Kavita S. Deshmukh',
      epicId: 'MH/04/102/00442',
      boothNumber: '102',
      objectionType: 'SHIFTED_DECEASED',
      eciFormType: 'FORM_7',
      status: 'DRAFT',
      reason: 'Family permanently shifted out of ward 3 years ago.',
    ),
    HarkatObjectionRecord(
      id: 'hk-3',
      objectionNumber: 'HRK-2026-103',
      voterName: 'ganesh Kulkarni',
      epicId: 'MH/04/101/00237',
      boothNumber: '101',
      objectionType: 'ADDRESS_MISMATCH',
      eciFormType: 'FORM_8',
      status: 'FILED',
      reason: 'House number correction required from #142 to #145.',
    ),
  ];

  void _openFlagObjectionModal() {
    final t = widget.tokens;
    final dbSearchCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final epicCtrl = TextEditingController();
    final boothCtrl = TextEditingController(text: '101');
    final reasonCtrl = TextEditingController();
    var objType = 'DUPLICATE_DUBAR';
    var dbQuery = '';

    final sourceVoters = widget.candidateVoters.isNotEmpty
        ? widget.candidateVoters
        : [
            {'name': 'Rajesh Vithal Patil', 'epic': 'MH/12/215/000101', 'booth': '101'},
            {'name': 'Sunita Ramesh Kulkarni', 'epic': 'MH/12/215/000102', 'booth': '101'},
            {'name': 'Vikramaditya Deshmukh', 'epic': 'MH/12/215/000103', 'booth': '102'},
            {'name': 'Sneha Anant Joshi', 'epic': 'MH/12/215/000104', 'booth': '103'},
          ];

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(PortalRadius.modal)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) {
          final matches = dbQuery.trim().length < 2
              ? const <Map<String, String>>[]
              : sourceVoters
                  .where((v) =>
                      (v['name'] ?? '').toLowerCase().contains(dbQuery.toLowerCase()) ||
                      (v['epic'] ?? '').toLowerCase().contains(dbQuery.toLowerCase()))
                  .take(5)
                  .toList();
          return SingleChildScrollView(
            child: Padding(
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
                    'Flag ECI Claim / Objection (Harkat)',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      color: t.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: dbSearchCtrl,
                    onChanged: (v) => setModalState(() => dbQuery = v),
                    style: TextStyle(color: t.textPrimary, fontSize: 12.5),
                    decoration: const InputDecoration(
                      labelText: 'Search & Select Voter from Database',
                      hintText: 'Type voter name or EPIC ID...',
                      prefixIcon: Icon(Icons.person_search_rounded, size: 18),
                    ),
                  ),
                  if (matches.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Container(
                      decoration: BoxDecoration(
                        color: t.surfaceElevated,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: t.border),
                      ),
                      child: Column(
                        children: matches
                            .map(
                              (v) => ListTile(
                                dense: true,
                                title: Text(v['name'] ?? '',
                                    style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                        color: t.textPrimary)),
                                subtitle: Text(
                                    'EPIC: ${v['epic']} • Booth #${v['booth']}',
                                    style: TextStyle(
                                        fontSize: 10, color: t.textSecondary)),
                                trailing: Text('Select',
                                    style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.bold,
                                        color: t.primary)),
                                onTap: () => setModalState(() {
                                  nameCtrl.text = v['name'] ?? '';
                                  epicCtrl.text = v['epic'] ?? '';
                                  boothCtrl.text = v['booth'] ?? '101';
                                  dbSearchCtrl.clear();
                                  dbQuery = '';
                                }),
                              ),
                            )
                            .toList(),
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
              TextField(
                controller: nameCtrl,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Elector Name *'),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: epicCtrl,
                      style: TextStyle(color: t.textPrimary, fontSize: 13),
                      decoration: const InputDecoration(labelText: 'EPIC ID'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: boothCtrl,
                      style: TextStyle(color: t.textPrimary, fontSize: 13),
                      decoration: const InputDecoration(labelText: 'Booth #'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: objType,
                dropdownColor: t.cardBg,
                style: TextStyle(color: t.textPrimary, fontSize: 12.5),
                decoration: const InputDecoration(labelText: 'Objection Type'),
                items: _typeLabels.entries
                    .map((e) =>
                        DropdownMenuItem(value: e.key, child: Text(e.value)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => objType = v);
                },
              ),
              const SizedBox(height: 8),
              TextField(
                controller: reasonCtrl,
                maxLines: 2,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Evidence / Reason'),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: () async {
                  if (nameCtrl.text.trim().isEmpty) return;
                  final voterName = nameCtrl.text.trim();
                  final epic = epicCtrl.text.trim().isEmpty
                      ? 'PENDING-EPIC'
                      : epicCtrl.text.trim();
                  final booth = boothCtrl.text.trim();
                  final reason = reasonCtrl.text.trim();
                  final formType = (objType == 'DUPLICATE_DUBAR' ||
                          objType == 'SHIFTED_DECEASED')
                      ? 'FORM_7'
                      : 'FORM_8';
                  try {
                    await PortalRepositoryRegistry.instance.operations
                        .flagHarkatObjection(
                      voterName: voterName,
                      objectionType: objType,
                      reason: reason,
                      epicId: epic,
                      boothNumber: booth,
                    );
                  } catch (_) {}
                  if (!mounted) return;
                  setState(() {
                    _records.insert(
                      0,
                      HarkatObjectionRecord(
                        id: 'hk-${DateTime.now().millisecondsSinceEpoch}',
                        objectionNumber: 'HRK-2026-10${_records.length + 1}',
                        voterName: voterName,
                        epicId: epic,
                        boothNumber: booth,
                        objectionType: objType,
                        eciFormType: formType,
                        status: 'DRAFT',
                        reason: reason,
                      ),
                    );
                  });
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      backgroundColor: t.secondary,
                      content: Text(
                        'Objection flagged under $formType (${_typeLabels[objType]}).',
                      ),
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(backgroundColor: t.primary),
                child: const Text(
                  'Submit Harkat Flag',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          ),
        ),
      );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final filtered = _records.where((r) {
      if (_formFilter != 'ALL' && r.eciFormType != _formFilter) return false;
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        return r.voterName.toLowerCase().contains(q) ||
            r.objectionNumber.toLowerCase().contains(q) ||
            r.epicId.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                onChanged: (v) => setState(() => _search = v),
                style: TextStyle(color: t.textPrimary, fontSize: 12.5),
                decoration: InputDecoration(
                  hintText: 'Search Harkat, EPIC, Name...',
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
            const SizedBox(width: 8),
            ElevatedButton.icon(
              onPressed: _openFlagObjectionModal,
              icon: const Icon(Icons.add, size: 16, color: Colors.white),
              label: const Text(
                'Flag Harkat',
                style: TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.bold,
                  fontSize: 11.5,
                ),
              ),
              style: ElevatedButton.styleFrom(backgroundColor: t.primary),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          children: ['ALL', 'FORM_7', 'FORM_8'].map((f) {
            final sel = _formFilter == f;
            return ChoiceChip(
              label: Text(
                f == 'ALL'
                    ? 'All Forms (${_records.length})'
                    : (f == 'FORM_7'
                        ? 'Form-7 Deletions'
                        : 'Form-8 Corrections'),
              ),
              selected: sel,
              selectedColor: t.primary,
              labelStyle: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: sel ? Colors.white : t.textPrimary,
              ),
              onSelected: (_) => setState(() => _formFilter = f),
            );
          }).toList(),
        ),
        const SizedBox(height: 12),
        ...filtered.map((r) {
          final statusColor = r.status == 'FILED'
              ? t.secondary
              : (r.status == 'VERIFIED' ? t.primary : t.warning);
          return Container(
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
                    Text(
                      '${r.objectionNumber} • ${r.eciFormType.replaceAll('_', ' ')}',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: t.primary,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 7, vertical: 2),
                      decoration: BoxDecoration(
                        color: statusColor.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(PortalRadius.chip),
                        border: Border.all(color: statusColor),
                      ),
                      child: Text(
                        r.status,
                        style: TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.bold,
                          color: statusColor,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  r.voterName,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
                Text(
                  '${_typeLabels[r.objectionType] ?? r.objectionType} • Booth #${r.boothNumber} • EPIC: ${r.epicId}',
                  style: TextStyle(fontSize: 10.5, color: t.textSecondary),
                ),
                if (r.reason.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(r.reason,
                      style: TextStyle(fontSize: 11.5, color: t.textPrimary)),
                ],
                if (widget.isCandidateMode && r.status != 'FILED') ...[
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerRight,
                    child: OutlinedButton(
                      onPressed: () {
                        setState(() {
                          r.status = r.status == 'DRAFT' ? 'VERIFIED' : 'FILED';
                        });
                      },
                      child: Text(
                        r.status == 'DRAFT'
                            ? 'Approve & Verify'
                            : 'Mark Filed with ERO',
                        style: const TextStyle(fontSize: 11),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          );
        }),
      ],
    );

    if (!widget.wrapInScaffold) return body;
    return Scaffold(
      backgroundColor: t.scaffoldBg,
      appBar: AppBar(
        backgroundColor: t.appBarBg,
        elevation: 0.5,
        title: Text(
          'Claims & Objections (Harkat)',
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
