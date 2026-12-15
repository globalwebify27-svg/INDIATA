import 'package:flutter/material.dart';
import '../api/repositories/portal_repositories.dart';
import '../design_system/portal_tokens.dart';

/// Shared lightweight voter projection for Poll-Day Live Polling & Low Crowd Alert.
class SharedPollingVoterTarget {
  final String id;
  final String name;
  final String boothNumber;
  final String? phone;
  final bool hasVoted;
  final String classificationCode;

  const SharedPollingVoterTarget({
    required this.id,
    required this.name,
    required this.boothNumber,
    required this.phone,
    required this.hasVoted,
    required this.classificationCode,
  });
}

enum LowCrowdFlowType { oneOnOne, bulkApi }

enum LowCrowdDispatchStatus {
  redirected,
  sent,
  partial,
  providerNotConfigured,
  skippedNoMobile,
}

class LowCrowdRedirectItem {
  final String voterId;
  final String voterName;
  final String boothNumber;
  final String digits10;
  final String message;
  final String waMeUrl;

  const LowCrowdRedirectItem({
    required this.voterId,
    required this.voterName,
    required this.boothNumber,
    required this.digits10,
    required this.message,
    required this.waMeUrl,
  });
}

class LowCrowdAlertResult {
  final LowCrowdFlowType flowType;
  final LowCrowdDispatchStatus status;
  final bool providerConfigured;
  final bool confirmedByProvider;
  final int totalTargeted;
  final int eligibleCount;
  final int skippedMissingMobile;
  final List<LowCrowdRedirectItem> redirects;
  final String summaryMessage;

  const LowCrowdAlertResult({
    required this.flowType,
    required this.status,
    required this.providerConfigured,
    required this.confirmedByProvider,
    required this.totalTargeted,
    required this.eligibleCount,
    required this.skippedMissingMobile,
    required this.redirects,
    required this.summaryMessage,
  });
}

/// Pure business logic ported 1:1 from Web `apps/web/src/karyakarta/utils/whatsapp-alerts.ts`.
class LowCrowdAlertHelper {
  static String? normalizeIndianMobile10(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    if (digits.length == 10 && RegExp(r'^[6-9]').hasMatch(digits)) {
      return digits;
    }
    if (digits.length == 12 &&
        digits.startsWith('91') &&
        RegExp(r'^[6-9]').hasMatch(digits.substring(2))) {
      return digits.substring(2);
    }
    if (digits.length == 11 &&
        digits.startsWith('0') &&
        RegExp(r'^[6-9]').hasMatch(digits.substring(1))) {
      return digits.substring(1);
    }
    return null;
  }

  static String buildLowCrowdMessage(String boothNumber) {
    final clean = boothNumber.replaceFirst('#', '').trim();
    final effective = clean.isEmpty ? '101' : clean;
    return 'Booth $effective crowd is low, please come and cast your vote now!';
  }

  static String buildWhatsAppUrl(String digits10, String message) {
    return 'https://wa.me/91$digits10?text=${Uri.encodeComponent(message)}';
  }

  /// Dispatches either Flow 1 (1-to-1 wa.me redirect) or Flow 2 (Provider-ready Bulk API).
  /// Never simulates a "Sent" confirmation when `providerConfigured == false`.
  static LowCrowdAlertResult evaluateDispatch({
    required List<SharedPollingVoterTarget> targets,
    required LowCrowdFlowType flowType,
    bool providerConfigured = false,
  }) {
    final eligible = <({SharedPollingVoterTarget voter, String digits10})>[];
    var skipped = 0;

    for (final v in targets) {
      final d = normalizeIndianMobile10(v.phone);
      if (d != null) {
        eligible.add((voter: v, digits10: d));
      } else {
        skipped++;
      }
    }

    if (eligible.isEmpty) {
      return LowCrowdAlertResult(
        flowType: flowType,
        status: LowCrowdDispatchStatus.skippedNoMobile,
        providerConfigured: providerConfigured,
        confirmedByProvider: false,
        totalTargeted: targets.length,
        eligibleCount: 0,
        skippedMissingMobile: skipped,
        redirects: const [],
        summaryMessage:
            'No valid 10-digit Indian mobile numbers found ($skipped skipped).',
      );
    }

    if (flowType == LowCrowdFlowType.oneOnOne) {
      final redirects = eligible.map((entry) {
        final msg = buildLowCrowdMessage(entry.voter.boothNumber);
        return LowCrowdRedirectItem(
          voterId: entry.voter.id,
          voterName: entry.voter.name,
          boothNumber: entry.voter.boothNumber,
          digits10: entry.digits10,
          message: msg,
          waMeUrl: buildWhatsAppUrl(entry.digits10, msg),
        );
      }).toList();

      return LowCrowdAlertResult(
        flowType: flowType,
        status: LowCrowdDispatchStatus.redirected,
        providerConfigured: true,
        confirmedByProvider: true,
        totalTargeted: targets.length,
        eligibleCount: eligible.length,
        skippedMissingMobile: skipped,
        redirects: redirects,
        summaryMessage:
            'Prepared ${redirects.length} 1-to-1 WhatsApp (wa.me) redirect link(s)'
            '${skipped > 0 ? " • $skipped missing mobile skipped" : ""}.',
      );
    }

    // Flow 2: Bulk WhatsApp Business API (provider-gated)
    if (!providerConfigured) {
      return LowCrowdAlertResult(
        flowType: flowType,
        status: LowCrowdDispatchStatus.providerNotConfigured,
        providerConfigured: false,
        confirmedByProvider: false,
        totalTargeted: targets.length,
        eligibleCount: eligible.length,
        skippedMissingMobile: skipped,
        redirects: const [],
        summaryMessage:
            'Batch queued for ${eligible.length} voters ($skipped missing mobile). '
            'Meta WhatsApp Business API credentials required before Sent confirmation.',
      );
    }

    return LowCrowdAlertResult(
      flowType: flowType,
      status: LowCrowdDispatchStatus.sent,
      providerConfigured: true,
      confirmedByProvider: true,
      totalTargeted: targets.length,
      eligibleCount: eligible.length,
      skippedMissingMobile: skipped,
      redirects: const [],
      summaryMessage:
          'Bulk WhatsApp Business API confirmed ${eligible.length} queued message(s).',
    );
  }
}

class _BoothTurnoutItem {
  final String boothNumber;
  final String name;
  final int totalVoters;
  final int votesCast;
  final int slipDeliveryPct;
  final double projectedPct;
  final String grade;
  final String queueLevel;
  final int waitMins;

  const _BoothTurnoutItem({
    required this.boothNumber,
    required this.name,
    required this.totalVoters,
    required this.votesCast,
    required this.slipDeliveryPct,
    required this.projectedPct,
    required this.grade,
    this.queueLevel = 'LOW',
    this.waitMins = 5,
  });

  int get remaining => totalVoters - votesCast;
  double get livePct => totalVoters == 0 ? 0 : (votesCast / totalVoters) * 100;
}

class LivePollingModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final List<SharedPollingVoterTarget> voters;
  final bool wrapInScaffold;
  final ValueChanged<String>? onAuditEvent;

  const LivePollingModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.voters = const [],
    this.wrapInScaffold = true,
    this.onAuditEvent,
  });

  @override
  State<LivePollingModuleScreen> createState() =>
      _LivePollingModuleScreenState();
}

class _LivePollingModuleScreenState extends State<LivePollingModuleScreen> {
  String _selectedBooth = 'ALL';
  String _search = '';
  bool _showLowCrowdOnly = false;
  LowCrowdAlertResult? _lastAlertResult;

  late List<_BoothTurnoutItem> _booths = List.of(_defaultBooths);

  static const List<_BoothTurnoutItem> _defaultBooths = [
    _BoothTurnoutItem(
      boothNumber: '101',
      name: 'Navbharat High School, Room 1',
      totalVoters: 1142,
      votesCast: 783,
      slipDeliveryPct: 92,
      projectedPct: 74.0,
      grade: 'A',
      queueLevel: 'NO_QUEUE',
      waitMins: 2,
    ),
    _BoothTurnoutItem(
      boothNumber: '102',
      name: 'Navbharat High School, Room 2',
      totalVoters: 1205,
      votesCast: 786,
      slipDeliveryPct: 88,
      projectedPct: 71.5,
      grade: 'A',
      queueLevel: 'LOW',
      waitMins: 6,
    ),
    _BoothTurnoutItem(
      boothNumber: '103',
      name: 'Dr. Ambedkar Community Bhavan',
      totalVoters: 940,
      votesCast: 432,
      slipDeliveryPct: 79,
      projectedPct: 64.0,
      grade: 'B',
      queueLevel: 'MODERATE',
      waitMins: 16,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _syncLivePollingAndQueue();
  }

  Future<void> _syncLivePollingAndQueue() async {
    final repo = PortalRepositoryRegistry.instance;
    if (!repo.client.hasSession) return;
    try {
      final boothsRes = await repo.polling.fetchBoothTurnoutList();
      final queueRes = await repo.polling.fetchQueueStatus();
      final queueMap = <String, Map<String, dynamic>>{};
      final qRaw = queueRes.data;
      final qList = qRaw is List
          ? qRaw
          : (qRaw is Map && qRaw['booths'] is List
              ? qRaw['booths'] as List
              : (qRaw is Map && qRaw['items'] is List
                  ? qRaw['items'] as List
                  : []));
      for (final item in qList.whereType<Map>()) {
        final bn = (item['boothNumber'] ?? '').toString();
        if (bn.isNotEmpty) {
          queueMap[bn] = Map<String, dynamic>.from(item);
        }
      }

      final bRaw = boothsRes.data;
      final bList = bRaw is List
          ? bRaw
          : (bRaw is Map && bRaw['booths'] is List
              ? bRaw['booths'] as List
              : (bRaw is Map && bRaw['items'] is List
                  ? bRaw['items'] as List
                  : []));
      if (mounted && bList.isNotEmpty) {
        setState(() {
          _booths = bList.whereType<Map>().map((b) {
            final bn = (b['boothNumber'] ?? b['number'] ?? '101').toString();
            final q = queueMap[bn];
            return _BoothTurnoutItem(
              boothNumber: bn,
              name: (b['name'] ?? b['stationName'] ?? 'Polling Station').toString(),
              totalVoters: int.tryParse('${b['totalVoters'] ?? 1000}') ?? 1000,
              votesCast: int.tryParse('${b['votesCast'] ?? b['votedCount'] ?? 0}') ?? 0,
              slipDeliveryPct: int.tryParse('${b['slipDeliveryPct'] ?? 80}') ?? 80,
              projectedPct: double.tryParse('${b['projectedTurnout'] ?? 70}') ?? 70.0,
              grade: (b['grade'] ?? 'A').toString(),
              queueLevel: (q?['queueLevel'] ?? b['queueLevel'] ?? 'LOW').toString(),
              waitMins: int.tryParse('${q?['estimatedWaitMins'] ?? b['waitMins'] ?? 5}') ?? 5,
            );
          }).toList();
        });
      }
    } catch (_) {}
  }

  final List<({String time, double pct, String surge})> _checkpoints = const [
    (time: '07 AM', pct: 4.6, surge: '+4.6%'),
    (time: '09 AM', pct: 12.6, surge: '+8.0%'),
    (time: '11 AM', pct: 23.5, surge: '+10.9%'),
    (time: '01 PM', pct: 34.3, surge: '+10.8%'),
    (time: '03 PM', pct: 44.1, surge: '+9.8%'),
    (time: '05 PM', pct: 57.2, surge: '+13.1%'),
  ];

  List<SharedPollingVoterTarget> get _effectiveTargets {
    if (widget.voters.isNotEmpty) return widget.voters;
    return const [
      SharedPollingVoterTarget(
        id: 'lp-1',
        name: 'Amit Rajesh Patil',
        boothNumber: '101',
        phone: '+91 98221 11223',
        hasVoted: false,
        classificationCode: 'STRONG_SUPPORTER',
      ),
      SharedPollingVoterTarget(
        id: 'lp-2',
        name: 'Pooja Santosh Shinde',
        boothNumber: '102',
        phone: '+91 98221 11225',
        hasVoted: false,
        classificationCode: 'LEANING_SUPPORTER',
      ),
      SharedPollingVoterTarget(
        id: 'lp-3',
        name: 'Suresh K. Jadhav',
        boothNumber: '103',
        phone: '',
        hasVoted: false,
        classificationCode: 'NEUTRAL',
      ),
    ];
  }

  void _openLowCrowdAlertSheet({String? boothOverride}) {
    final t = widget.tokens;
    var flow = LowCrowdFlowType.oneOnOne;
    final candidates = _effectiveTargets.where((v) {
      if (v.hasVoted) return false;
      if (boothOverride != null && boothOverride != 'ALL') {
        return v.boothNumber == boothOverride;
      }
      return true;
    }).toList();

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
          final preview = LowCrowdAlertHelper.evaluateDispatch(
            targets: candidates,
            flowType: flow,
            providerConfigured: false,
          );
          return Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(Icons.campaign_rounded, color: t.warning, size: 22),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Low Crowd Alert Dispatcher',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: t.textPrimary,
                        ),
                      ),
                    ),
                    IconButton(
                      icon: Icon(Icons.close, color: t.textSecondary),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                Text(
                  'Choose 1-to-1 WhatsApp redirect or provider-ready Bulk Business API (${candidates.length} unvoted targeted).',
                  style: TextStyle(fontSize: 11.5, color: t.textSecondary),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: ChoiceChip(
                        label: const Text('Flow 1: 1-to-1 wa.me'),
                        selected: flow == LowCrowdFlowType.oneOnOne,
                        selectedColor: t.secondary,
                        labelStyle: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: flow == LowCrowdFlowType.oneOnOne
                              ? Colors.white
                              : t.textPrimary,
                        ),
                        onSelected: (_) =>
                            setModalState(() => flow = LowCrowdFlowType.oneOnOne),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ChoiceChip(
                        label: const Text('Flow 2: Bulk Business API'),
                        selected: flow == LowCrowdFlowType.bulkApi,
                        selectedColor: t.primary,
                        labelStyle: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: flow == LowCrowdFlowType.bulkApi
                              ? Colors.white
                              : t.textPrimary,
                        ),
                        onSelected: (_) =>
                            setModalState(() => flow = LowCrowdFlowType.bulkApi),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: t.surfaceElevated,
                    borderRadius: BorderRadius.circular(PortalRadius.control),
                    border: Border.all(color: t.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Eligible Mobiles: ${preview.eligibleCount} • Skipped (No Mobile): ${preview.skippedMissingMobile}',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.bold,
                          color: t.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        preview.summaryMessage,
                        style: TextStyle(fontSize: 11, color: t.textSecondary),
                      ),
                      if (flow == LowCrowdFlowType.oneOnOne &&
                          preview.redirects.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        ...preview.redirects.take(3).map(
                              (r) => Padding(
                                padding: const EdgeInsets.only(bottom: 4),
                                child: Text(
                                  '• ${r.voterName} (+91 ${r.digits10}) → Booth #${r.boothNumber}',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    color: t.secondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: () async {
                      final repo = PortalRepositoryRegistry.instance;
                      if (repo.client.hasSession) {
                        try {
                          final boothNum =
                              int.tryParse(boothOverride ?? _selectedBooth);
                          if (boothNum != null) {
                            await repo.polling.mobilizeLowCrowdBooth(
                              boothNumber: boothNum,
                            );
                          }
                          await repo.polling.sendLowCrowdAlert(
                            voterIds: _effectiveTargets.map((e) => e.id).toList(),
                            flowType: flow == LowCrowdFlowType.oneOnOne
                                ? 'ONE_ON_ONE'
                                : 'BULK_API',
                          );
                        } catch (_) {}
                      }
                      if (!mounted) return;
                      setState(() => _lastAlertResult = preview);
                      widget.onAuditEvent?.call(preview.summaryMessage);
                      Navigator.pop(ctx);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          backgroundColor:
                              preview.confirmedByProvider ? t.secondary : t.warning,
                          content: Text(preview.summaryMessage),
                        ),
                      );
                    },
                    icon: const Icon(Icons.send_rounded,
                        size: 16, color: Colors.white),
                    label: Text(
                      flow == LowCrowdFlowType.oneOnOne
                          ? 'Open 1-to-1 WhatsApp Queue (${preview.eligibleCount})'
                          : 'Queue Bulk API Dispatch (${preview.eligibleCount})',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                      ),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: flow == LowCrowdFlowType.oneOnOne
                          ? t.secondary
                          : t.primary,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final filteredBooths = _booths.where((b) {
      if (_selectedBooth != 'ALL' && b.boothNumber != _selectedBooth) {
        return false;
      }
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        return b.boothNumber.contains(q) || b.name.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final totalReg = _booths.fold<int>(0, (sum, b) => sum + b.totalVoters);
    final totalCast = _booths.fold<int>(0, (sum, b) => sum + b.votesCast);
    final overallPct = totalReg == 0 ? 0.0 : (totalCast / totalReg) * 100;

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
                  Row(
                    children: [
                      Icon(Icons.radio_button_checked,
                          size: 14, color: t.secondary),
                      const SizedBox(width: 6),
                      Text(
                        widget.isCandidateMode
                            ? 'CONSTITUENCY LIVE POLLING DESK'
                            : 'ASSIGNED BOOTH LIVE POLLING',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w900,
                          color: t.secondary,
                          letterSpacing: 0.7,
                        ),
                      ),
                    ],
                  ),
                  Text(
                    '${overallPct.toStringAsFixed(1)}% Cast',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: t.primary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: _metricPill(
                        'Registered', '$totalReg', t.textPrimary, t),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child:
                        _metricPill('Votes Cast', '$totalCast', t.secondary, t),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _metricPill(
                        'Remaining', '${totalReg - totalCast}', t.warning, t),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: () =>
                      _openLowCrowdAlertSheet(boothOverride: _selectedBooth),
                  icon: const Icon(Icons.notifications_active_rounded,
                      size: 16, color: Colors.white),
                  label: const Text(
                    'Trigger Low Crowd Alert (WhatsApp 2-Flow)',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                    ),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: t.warning,
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(PortalRadius.control),
                    ),
                  ),
                ),
              ),
              if (_lastAlertResult != null) ...[
                const SizedBox(height: 8),
                Text(
                  'Last Alert: ${_lastAlertResult!.summaryMessage}',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                    color: _lastAlertResult!.confirmedByProvider
                        ? t.secondary
                        : t.warning,
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'HOURLY TURNOUT VELOCITY',
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w900,
            color: t.textSecondary,
            letterSpacing: 0.8,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: t.cardBg,
            borderRadius: BorderRadius.circular(PortalRadius.card),
            border: Border.all(color: t.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: _checkpoints
                .map(
                  (cp) => Column(
                    children: [
                      Text(
                        '${cp.pct.toStringAsFixed(0)}%',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: t.primary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Container(
                        width: 14,
                        height: (cp.pct / 70.0 * 44).clamp(6.0, 44.0),
                        decoration: BoxDecoration(
                          color: t.primary.withOpacity(0.85),
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        cp.time,
                        style: TextStyle(fontSize: 8.5, color: t.textSecondary),
                      ),
                    ],
                  ),
                )
                .toList(),
          ),
        ),
        const SizedBox(height: 14),
        TextField(
          onChanged: (val) => setState(() => _search = val),
          style: TextStyle(color: t.textPrimary, fontSize: 12.5),
          decoration: InputDecoration(
            hintText: 'Filter by Booth # or Polling Station...',
            hintStyle: TextStyle(color: t.textSecondary, fontSize: 12),
            prefixIcon: Icon(Icons.search, size: 18, color: t.textSecondary),
            filled: true,
            fillColor: t.cardBg,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PortalRadius.control),
              borderSide: BorderSide(color: t.border),
            ),
            contentPadding: const EdgeInsets.symmetric(vertical: 10),
          ),
        ),
        const SizedBox(height: 8),
        // Embedded Low-Crowd Queue Strip & Toggle
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: t.secondary.withOpacity(0.10),
            borderRadius: BorderRadius.circular(PortalRadius.control),
            border: Border.all(color: t.secondary.withOpacity(0.35)),
          ),
          child: Row(
            children: [
              Icon(Icons.sensors_rounded, size: 16, color: t.secondary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Live Queue: ${_booths.where((b) => b.queueLevel == "NO_QUEUE" || b.queueLevel == "LOW").length} Low-Crowd Booth(s)',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
              ),
              Text(
                'Low Crowd Only',
                style: TextStyle(fontSize: 10.5, color: t.textSecondary),
              ),
              Switch(
                value: _showLowCrowdOnly,
                activeColor: t.secondary,
                onChanged: (v) => setState(() => _showLowCrowdOnly = v),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          children: ['ALL', '101', '102', '103'].map((b) {
            final sel = _selectedBooth == b;
            return ChoiceChip(
              label: Text(b == 'ALL' ? 'All Booths' : 'Booth #$b'),
              selected: sel,
              selectedColor: t.primary,
              labelStyle: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: sel ? Colors.white : t.textPrimary,
              ),
              onSelected: (_) => setState(() => _selectedBooth = b),
            );
          }).toList(),
        ),
        const SizedBox(height: 10),
        ...filteredBooths
            .where((b) =>
                !_showLowCrowdOnly ||
                b.queueLevel == 'NO_QUEUE' ||
                b.queueLevel == 'LOW')
            .map(
          (b) => Container(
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
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 7, vertical: 3),
                      decoration: BoxDecoration(
                        color: t.primary.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        'BOOTH #${b.boothNumber}',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w900,
                          color: t.primary,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        b.name,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.bold,
                          color: t.textPrimary,
                        ),
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: (b.queueLevel == 'NO_QUEUE' || b.queueLevel == 'LOW'
                                    ? t.secondary
                                    : t.warning)
                                .withOpacity(0.14),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            '${b.queueLevel.replaceAll("_", " ")} (~${b.waitMins}m)',
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                              color: b.queueLevel == 'NO_QUEUE' || b.queueLevel == 'LOW'
                                  ? t.secondary
                                  : t.warning,
                            ),
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Grade ${b.grade}',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: b.grade == 'A' ? t.secondary : t.warning,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                LinearProgressIndicator(
                  value: (b.livePct / 100).clamp(0.0, 1.0),
                  backgroundColor: t.surfaceElevated,
                  color: b.livePct >= 60 ? t.secondary : t.warning,
                  minHeight: 7,
                  borderRadius: BorderRadius.circular(4),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Cast: ${b.votesCast}/${b.totalVoters} (${b.livePct.toStringAsFixed(1)}%)',
                      style: TextStyle(fontSize: 11, color: t.textSecondary),
                    ),
                    TextButton(
                      onPressed: () =>
                          _openLowCrowdAlertSheet(boothOverride: b.boothNumber),
                      child: Text(
                        'Mobilize (${b.remaining} unvoted)',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: t.primary,
                        ),
                      ),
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
          'Live Polling & Low Crowd Alert',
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

  Widget _metricPill(
      String label, String val, Color color, PortalTokens t) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
      decoration: BoxDecoration(
        color: t.surfaceElevated,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(fontSize: 9.5, color: t.textSecondary)),
          Text(
            val,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w900,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}
