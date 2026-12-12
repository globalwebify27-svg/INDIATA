import 'package:flutter/material.dart';
import '../design_system/portal_tokens.dart';

class BoothQueueRecord {
  final String boothNumber;
  final String boothName;
  String queueLevel; // NO_QUEUE | LOW | MEDIUM | HEAVY
  int estimatedWaitMins;
  int notifiedSupportersCount;
  String? crowdNotes;

  BoothQueueRecord({
    required this.boothNumber,
    required this.boothName,
    required this.queueLevel,
    required this.estimatedWaitMins,
    this.notifiedSupportersCount = 0,
    this.crowdNotes,
  });
}

class LiveQueueModuleScreen extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final bool wrapInScaffold;

  const LiveQueueModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.wrapInScaffold = true,
  });

  @override
  State<LiveQueueModuleScreen> createState() => _LiveQueueModuleScreenState();
}

class _LiveQueueModuleScreenState extends State<LiveQueueModuleScreen> {
  final List<BoothQueueRecord> _booths = [
    BoothQueueRecord(
      boothNumber: '101',
      boothName: 'Navbharat High School, Room 1',
      queueLevel: 'NO_QUEUE',
      estimatedWaitMins: 2,
      notifiedSupportersCount: 42,
      crowdNotes: 'Walk-in flow smooth. Ideal window for senior citizens.',
    ),
    BoothQueueRecord(
      boothNumber: '102',
      boothName: 'Municipal Boys School, Room 2',
      queueLevel: 'MEDIUM',
      estimatedWaitMins: 18,
      notifiedSupportersCount: 18,
      crowdNotes: 'Steady midday queue near entrance gate.',
    ),
    BoothQueueRecord(
      boothNumber: '103',
      boothName: 'Dr. B. R. Ambedkar Community Bhavan',
      queueLevel: 'LOW',
      estimatedWaitMins: 6,
      notifiedSupportersCount: 31,
      crowdNotes: 'Low crowd since 11:30 AM — trigger supporter push.',
    ),
  ];

  Color _queueColor(String level, PortalTokens t) {
    switch (level) {
      case 'NO_QUEUE':
        return t.secondary;
      case 'LOW':
        return t.cyan;
      case 'HEAVY':
        return t.danger;
      case 'MEDIUM':
      default:
        return t.warning;
    }
  }

  void _openReportModal(BoothQueueRecord booth) {
    final t = widget.tokens;
    var level = booth.queueLevel;
    final waitCtrl = TextEditingController(text: '${booth.estimatedWaitMins}');
    final notesCtrl = TextEditingController(text: booth.crowdNotes ?? '');
    var notifySupporters = true;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(PortalRadius.modal)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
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
                'Update Booth #${booth.boothNumber} Queue Status',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.bold,
                  color: t.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 6,
                children: ['NO_QUEUE', 'LOW', 'MEDIUM', 'HEAVY'].map((lvl) {
                  final sel = level == lvl;
                  final col = _queueColor(lvl, t);
                  return ChoiceChip(
                    label: Text(lvl.replaceAll('_', ' ')),
                    selected: sel,
                    selectedColor: col,
                    labelStyle: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: sel ? Colors.white : t.textPrimary,
                    ),
                    onSelected: (_) => setModalState(() => level = lvl),
                  );
                }).toList(),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: waitCtrl,
                keyboardType: TextInputType.number,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(
                  labelText: 'Estimated Wait Time (Minutes)',
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: notesCtrl,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(
                  labelText: 'Ground Crowd Observation',
                ),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: notifySupporters,
                activeColor: t.secondary,
                title: Text(
                  'Notify Unvoted Supporters When Queue Is Low',
                  style: TextStyle(fontSize: 12, color: t.textPrimary),
                ),
                onChanged: (v) => setModalState(() => notifySupporters = v),
              ),
              const SizedBox(height: 10),
              ElevatedButton(
                onPressed: () {
                  setState(() {
                    booth.queueLevel = level;
                    booth.estimatedWaitMins =
                        int.tryParse(waitCtrl.text.trim()) ?? 5;
                    booth.crowdNotes = notesCtrl.text.trim();
                    if (notifySupporters &&
                        (level == 'NO_QUEUE' || level == 'LOW')) {
                      booth.notifiedSupportersCount += 15;
                    }
                  });
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      backgroundColor: t.secondary,
                      content: Text(
                        'Queue status updated for Booth #${booth.boothNumber}.',
                      ),
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(backgroundColor: t.primary),
                child: const Text(
                  'Publish Live Queue Update',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final list = ListView(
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
              Icon(Icons.notifications_active_rounded,
                  color: t.primary, size: 22),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  widget.isCandidateMode
                      ? 'War Room Booth Queue & Supporter Mobilization Telemetry'
                      : 'Report real-time booth queue length to trigger senior/working voter outreach',
                  style: TextStyle(fontSize: 11.5, color: t.textSecondary),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        ..._booths.map((b) {
          final col = _queueColor(b.queueLevel, t);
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
                      'Booth #${b.boothNumber} • ${b.estimatedWaitMins} min wait',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.bold,
                        color: t.textPrimary,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: col.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(PortalRadius.chip),
                        border: Border.all(color: col),
                      ),
                      child: Text(
                        b.queueLevel.replaceAll('_', ' '),
                        style: TextStyle(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w800,
                          color: col,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  b.boothName,
                  style: TextStyle(fontSize: 11.5, color: t.textSecondary),
                ),
                if (b.crowdNotes != null && b.crowdNotes!.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    b.crowdNotes!,
                    style: TextStyle(fontSize: 11, color: t.textPrimary),
                  ),
                ],
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Supporters Alerted: ${b.notifiedSupportersCount}',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: t.secondary,
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _openReportModal(b),
                      icon: const Icon(Icons.edit_rounded, size: 14),
                      label: const Text('Update Queue',
                          style: TextStyle(fontSize: 11)),
                    ),
                  ],
                ),
              ],
            ),
          );
        }),
      ],
    );

    if (!widget.wrapInScaffold) return list;
    return Scaffold(
      backgroundColor: t.scaffoldBg,
      appBar: AppBar(
        backgroundColor: t.appBarBg,
        elevation: 0.5,
        title: Text(
          'Live Queue & Alerts',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: t.textPrimary,
          ),
        ),
      ),
      body: list,
    );
  }
}
