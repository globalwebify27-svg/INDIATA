import 'package:flutter/material.dart';
import '../design_system/portal_tokens.dart';

/// 1. KNOWLEDGE CENTER & ECI FORMS
class KnowledgeCenterModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final bool wrapInScaffold;

  const KnowledgeCenterModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.wrapInScaffold = true,
  });

  @override
  State<KnowledgeCenterModuleScreen> createState() =>
      _KnowledgeCenterModuleScreenState();
}

class _KnowledgeCenterModuleScreenState
    extends State<KnowledgeCenterModuleScreen> {
  String _tier = 'ALL';
  String _search = '';

  final List<({String title, String tier, String code, String summary})>
      _resources = const [
    (
      title: 'Form 7: Objection / Deletion in Electoral Roll',
      tier: 'ALL',
      code: 'ECI-FORM-7',
      summary:
          'Standard ECI application for objecting to inclusion or requesting deletion due to duplicate entry, shifting, or demise.',
    ),
    (
      title: 'Form 8: Correction of Elector Entries / Address',
      tier: 'ALL',
      code: 'ECI-FORM-8',
      summary:
          'Used to shift residence within constituency or correct name, age, relation, or EPIC mismatch.',
    ),
    (
      title: '48-Hour Silence Period & Booth Tent MCC Checklist',
      tier: 'ASSEMBLY',
      code: 'MCC-SOP-48H',
      summary:
          'Prohibits loudspeakers, bulk SMS blasts, and symbols within 200m of polling booth; slip booth desk limited to 1 table & 2 chairs.',
    ),
    (
      title: 'Candidate Expenditure Register (Daily Cash & UPI Rules)',
      tier: 'MUNICIPAL_CORP',
      code: 'EXP-SOP-2026',
      summary:
          'All expenses above ₹10,000 must be paid via crossed cheque/RTGS from the dedicated election bank account.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final filtered = _resources.where((r) {
      if (_tier != 'ALL' && r.tier != 'ALL' && r.tier != _tier) return false;
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        return r.title.toLowerCase().contains(q) ||
            r.code.toLowerCase().contains(q) ||
            r.summary.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        TextField(
          onChanged: (v) => setState(() => _search = v),
          style: TextStyle(color: t.textPrimary, fontSize: 12.5),
          decoration: InputDecoration(
            hintText: 'Search ECI Form, MCC Circular, Playbook...',
            hintStyle: TextStyle(color: t.textSecondary, fontSize: 12),
            prefixIcon: Icon(Icons.search, size: 18, color: t.textSecondary),
            filled: true,
            fillColor: t.cardBg,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PortalRadius.control),
              borderSide: BorderSide(color: t.border),
            ),
            contentPadding: const EdgeInsets.symmetric(vertical: 8),
          ),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          children: ['ALL', 'ASSEMBLY', 'MUNICIPAL_CORP'].map((tierKey) {
            final sel = _tier == tierKey;
            return ChoiceChip(
              label: Text(tierKey.replaceAll('_', ' ')),
              selected: sel,
              selectedColor: t.primary,
              labelStyle: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.bold,
                color: sel ? Colors.white : t.textPrimary,
              ),
              onSelected: (_) => setState(() => _tier = tierKey),
            );
          }).toList(),
        ),
        const SizedBox(height: 12),
        ...filtered.map(
          (r) => Container(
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
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 7, vertical: 2),
                      decoration: BoxDecoration(
                        color: t.primary.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        r.code,
                        style: TextStyle(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w800,
                          color: t.primary,
                        ),
                      ),
                    ),
                    Text(
                      r.tier,
                      style: TextStyle(fontSize: 10, color: t.textSecondary),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  r.title,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  r.summary,
                  style: TextStyle(
                      fontSize: 11.5, color: t.textSecondary, height: 1.4),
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
          'Knowledge Center & Forms',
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

/// 2. ECI EXPENSE & DPDP COMPLIANCE GUARDRAILS
class ComplianceGuardrailModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final bool wrapInScaffold;

  const ComplianceGuardrailModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.wrapInScaffold = true,
  });

  @override
  State<ComplianceGuardrailModuleScreen> createState() =>
      _ComplianceGuardrailModuleScreenState();
}

class _ComplianceGuardrailModuleScreenState
    extends State<ComplianceGuardrailModuleScreen> {
  final double _statutoryLimitInr = 4000000; // ₹40L Assembly ceiling
  final List<({String title, String category, double amount, String status})>
      _expenses = [
    (
      title: 'Booth Kiosk Banners & Thermal Slip Rolls',
      category: 'Printing & Booth Desk',
      amount: 145000,
      status: 'VERIFIED_FOR_ECI',
    ),
    (
      title: '2 Campaign Propaganda Vans (RO Permitted)',
      category: 'Vehicle Hire',
      amount: 310000,
      status: 'RECORDED',
    ),
  ];

  bool _maskPhoneInExports = true;
  bool _requireConsentForSurveys = true;

  void _openAddExpenseDialog() {
    final t = widget.tokens;
    final titleCtrl = TextEditingController();
    final amtCtrl = TextEditingController();

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: t.cardBg,
        title: Text(
          'Log ECI Election Expense',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: t.textPrimary,
          ),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              style: TextStyle(color: t.textPrimary, fontSize: 13),
              decoration: const InputDecoration(labelText: 'Expense Item'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: amtCtrl,
              keyboardType: TextInputType.number,
              style: TextStyle(color: t.textPrimary, fontSize: 13),
              decoration: const InputDecoration(labelText: 'Amount (INR)'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
              if (titleCtrl.text.trim().isNotEmpty && amt > 0) {
                setState(() {
                  _expenses.insert(0, (
                    title: titleCtrl.text.trim(),
                    category: 'Field Operations',
                    amount: amt,
                    status: 'RECORDED',
                  ));
                });
                Navigator.pop(ctx);
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: t.primary),
            child: const Text('Log Expense', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final spent = _expenses.fold<double>(0, (s, e) => s + e.amount);
    final utilPct = ((spent / _statutoryLimitInr) * 100).clamp(0.0, 100.0);

    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Container(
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
                    'ECI EXPENDITURE CEILING TRACKER',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w900,
                      color: t.textSecondary,
                      letterSpacing: 0.7,
                    ),
                  ),
                  Text(
                    '${utilPct.toStringAsFixed(1)}% Used',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w900,
                      color: utilPct >= 80 ? t.danger : t.secondary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '₹${spent.toStringAsFixed(0)} / ₹${_statutoryLimitInr.toStringAsFixed(0)}',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w900,
                  color: t.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              LinearProgressIndicator(
                value: utilPct / 100.0,
                backgroundColor: t.surfaceElevated,
                color: utilPct >= 80 ? t.danger : t.primary,
                minHeight: 7,
                borderRadius: BorderRadius.circular(4),
              ),
              const SizedBox(height: 10),
              Align(
                alignment: Alignment.centerRight,
                child: ElevatedButton.icon(
                  onPressed: _openAddExpenseDialog,
                  icon: const Icon(Icons.add, size: 15, color: Colors.white),
                  label: const Text('Log Expense',
                      style: TextStyle(color: Colors.white, fontSize: 11.5)),
                  style: ElevatedButton.styleFrom(backgroundColor: t.primary),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: t.cardBg,
            borderRadius: BorderRadius.circular(PortalRadius.card),
            border: Border.all(color: t.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'DPDP DATA PRIVACY GUARDRAILS',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  color: t.textSecondary,
                  letterSpacing: 0.7,
                ),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _maskPhoneInExports,
                activeColor: t.secondary,
                title: Text(
                  'Mask Mobile Numbers in Field Exports',
                  style: TextStyle(fontSize: 12, color: t.textPrimary),
                ),
                onChanged: widget.isCandidateMode
                    ? (v) => setState(() => _maskPhoneInExports = v)
                    : null,
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _requireConsentForSurveys,
                activeColor: t.secondary,
                title: Text(
                  'Require Verbal/Digital Survey Consent',
                  style: TextStyle(fontSize: 12, color: t.textPrimary),
                ),
                onChanged: widget.isCandidateMode
                    ? (v) => setState(() => _requireConsentForSurveys = v)
                    : null,
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        ..._expenses.map(
          (e) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: t.cardBg,
              borderRadius: BorderRadius.circular(PortalRadius.control),
              border: Border.all(color: t.border),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(e.title,
                          style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.bold,
                              color: t.textPrimary)),
                      Text('${e.category} • ${e.status}',
                          style: TextStyle(
                              fontSize: 10.5, color: t.textSecondary)),
                    ],
                  ),
                ),
                Text('₹${e.amount.toStringAsFixed(0)}',
                    style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: t.primary)),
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
          'ECI Expense & DPDP Compliance',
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

/// 3. PR OFFICE CRM & WELFARE SCHEMES MATCHER
class PrOfficeCrmModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final bool wrapInScaffold;

  const PrOfficeCrmModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.wrapInScaffold = true,
  });

  @override
  State<PrOfficeCrmModuleScreen> createState() =>
      _PrOfficeCrmModuleScreenState();
}

class _PrOfficeCrmModuleScreenState extends State<PrOfficeCrmModuleScreen> {
  final List<
      ({
        String id,
        String voterName,
        String schemeName,
        String department,
        int matchScore,
        String status,
      })> _matches = [
    (
      id: 'pm-1',
      voterName: 'Sunita Rajesh Patil',
      schemeName: 'Mukhyamantri Majhi Ladki Bahin Yojana',
      department: 'Women & Child Development',
      matchScore: 96,
      status: 'BENEFIT_SANCTIONED',
    ),
    (
      id: 'pm-2',
      voterName: 'Pooja Santosh Shinde',
      schemeName: 'PM SVANidhi Micro-Credit',
      department: 'Urban Livelihoods Mission',
      matchScore: 88,
      status: 'DOCUMENTS_COLLECTED',
    ),
    (
      id: 'pm-3',
      voterName: 'Ganesh Anant Kulkarni',
      schemeName: 'Sanjay Gandhi Niradhar Pension',
      department: 'Social Justice & Revenue',
      matchScore: 92,
      status: 'ELIGIBLE_UNAPPLIED',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: t.cardBg,
            borderRadius: BorderRadius.circular(PortalRadius.card),
            border: Border.all(color: t.border),
          ),
          child: Row(
            children: [
              Icon(Icons.account_balance_rounded, color: t.primary, size: 22),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  widget.isCandidateMode
                      ? 'PR Office CRM • Beneficiary Funnel & Scheme Sanctions'
                      : 'Gov Scheme Eligibility Matcher & Document Collection',
                  style: TextStyle(fontSize: 11.5, color: t.textSecondary),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        ..._matches.map((m) {
          final statusColor = m.status == 'BENEFIT_SANCTIONED'
              ? t.secondary
              : (m.status == 'DOCUMENTS_COLLECTED' ? t.primary : t.warning);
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
                      '${m.matchScore}% Eligibility Match',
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
                        m.status.replaceAll('_', ' '),
                        style: TextStyle(
                          fontSize: 8.5,
                          fontWeight: FontWeight.bold,
                          color: statusColor,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  m.voterName,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
                Text(
                  '${m.schemeName} • ${m.department}',
                  style: TextStyle(fontSize: 11, color: t.textSecondary),
                ),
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
          widget.isCandidateMode ? 'PR Office CRM' : 'PR Office & Schemes',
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
