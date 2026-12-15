import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../../shared/design_system/portal_tokens.dart';
import '../../../shared/sync/offline_sync_queue.dart';
import '../../karyakarta_experience.dart';

class KaryakartaSurveyModals {
  static const List<String> _schemes = [
    'None / General',
    'Ladki Bahin Yojana',
    'PM Awas Yojana',
    'Ujjwala Gas DBT',
    'Sanjay Gandhi Niradhar Pension',
    'Senior Citizen Card',
  ];

  static Future<String> _captureGpsLabel() async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) return 'GPS_UNAVAILABLE';
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return 'GPS_PERMISSION_DENIED';
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 4),
        ),
      );
      return '${pos.latitude.toStringAsFixed(5)},${pos.longitude.toStringAsFixed(5)}';
    } catch (_) {
      return 'GPS_CACHED';
    }
  }

  static Future<void> showIndividualSurveyModal({
    required BuildContext context,
    required AppThemeColors c,
    required VoterItem voter,
    required void Function(String sentimentCode, String feedback, String scheme)
        onSubmitted,
  }) async {
    String selectedCode =
        PortalSentimentTokens.normalizeCode(voter.classification);
    String selectedScheme =
        _schemes.contains(voter.scheme) ? voter.scheme : _schemes.first;
    final remarksCtrl = TextEditingController(text: voter.surveyFeedback);
    bool isSubmitting = false;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            18,
            18,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Doorstep Survey • ${voter.name}',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: c.textPrimary,
                  ),
                ),
                Text(
                  '${voter.marathiName} • EPIC ${voter.epicId} • Booth #${voter.boothNo}',
                  style: TextStyle(fontSize: 11, color: c.textSecondary),
                ),
                const SizedBox(height: 14),
                Text(
                  'SELECT VOTER STANCE',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: c.textSecondary,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: const [
                    ('STRONG_SUPPORTER', 'Strong Supporter'),
                    ('LEANING_SUPPORTER', 'Leaning Supporter'),
                    ('NEUTRAL', 'Neutral / Swing'),
                    ('LEANING_OPPOSITION', 'Leaning Opp'),
                    ('STRONG_OPPOSITION', 'Strong Opp'),
                  ].map((opt) {
                    final sel = selectedCode == opt.$1;
                    return ChoiceChip(
                      label: Text(opt.$2, style: const TextStyle(fontSize: 11)),
                      selected: sel,
                      selectedColor: c.primary.withOpacity(0.18),
                      onSelected: (_) =>
                          setModalState(() => selectedCode = opt.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  value: selectedScheme,
                  dropdownColor: c.cardBg,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Government Scheme Tagging',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  items: _schemes
                      .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setModalState(() => selectedScheme = v);
                  },
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: remarksCtrl,
                  maxLines: 3,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Household Remarks / Citizen Demand',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                ElevatedButton.icon(
                  onPressed: isSubmitting
                      ? null
                      : () async {
                          setModalState(() => isSubmitting = true);
                          final gps = await _captureGpsLabel();
                          final payload = {
                            'voterId': voter.id,
                            'boothNumber': voter.boothNo,
                            'classification': selectedCode,
                            'scheme': selectedScheme,
                            'remarks': remarksCtrl.text.trim(),
                            'gpsCoordinates': gps,
                          };
                          try {
                            await PortalRepositoryRegistry
                                .instance.dashboardCampaigns
                                .submitSurvey(payload);
                          } catch (_) {
                            await OfflineSyncQueue.instance
                                .enqueue('SURVEY', payload);
                          }
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          onSubmitted(
                            selectedCode,
                            remarksCtrl.text.trim(),
                            selectedScheme,
                          );
                        },
                  icon: const Icon(Icons.gps_fixed_rounded, size: 16),
                  label: Text(
                    isSubmitting
                        ? 'Capturing GPS & Saving...'
                        : 'Save GPS-Verified Survey',
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: c.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static Future<void> showBulkSurveyModal({
    required BuildContext context,
    required AppThemeColors c,
    required List<VoterItem> candidates,
    required void Function(List<String> voterIds, String sentimentCode, String remarks)
        onBulkSubmitted,
  }) async {
    final selectedIds = <String>{
      for (final v in candidates.take(3)) v.id,
    };
    String selectedCode = 'STRONG_SUPPORTER';
    final remarksCtrl = TextEditingController();
    bool isSubmitting = false;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            18,
            18,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: SizedBox(
            height: MediaQuery.of(context).size.height * 0.72,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Bulk Street / Household Survey',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: c.textPrimary,
                  ),
                ),
                Text(
                  'Select electors and apply a shared doorstep stance',
                  style: TextStyle(fontSize: 11, color: c.textSecondary),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  children: const [
                    ('STRONG_SUPPORTER', 'Strong Supporter'),
                    ('LEANING_SUPPORTER', 'Leaning Supporter'),
                    ('NEUTRAL', 'Neutral'),
                  ].map((opt) {
                    return ChoiceChip(
                      label: Text(opt.$2, style: const TextStyle(fontSize: 11)),
                      selected: selectedCode == opt.$1,
                      onSelected: (_) =>
                          setModalState(() => selectedCode = opt.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: remarksCtrl,
                  style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                  decoration: const InputDecoration(
                    labelText: 'Shared Locality / Household Note',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: ListView.builder(
                    itemCount: candidates.length,
                    itemBuilder: (_, i) {
                      final v = candidates[i];
                      final checked = selectedIds.contains(v.id);
                      return CheckboxListTile(
                        dense: true,
                        value: checked,
                        title: Text(
                          v.name,
                          style: TextStyle(
                            color: c.textPrimary,
                            fontWeight: FontWeight.w600,
                            fontSize: 13,
                          ),
                        ),
                        subtitle: Text(
                          'H.No ${v.houseNo} • Booth #${v.boothNo}',
                          style: TextStyle(
                              color: c.textSecondary, fontSize: 10.5),
                        ),
                        onChanged: (val) {
                          setModalState(() {
                            if (val == true) {
                              selectedIds.add(v.id);
                            } else {
                              selectedIds.remove(v.id);
                            }
                          });
                        },
                      );
                    },
                  ),
                ),
                ElevatedButton.icon(
                  onPressed: isSubmitting || selectedIds.isEmpty
                      ? null
                      : () async {
                          setModalState(() => isSubmitting = true);
                          final gps = await _captureGpsLabel();
                          for (final vid in selectedIds) {
                            final payload = {
                              'voterId': vid,
                              'classification': selectedCode,
                              'remarks': remarksCtrl.text.trim(),
                              'gpsCoordinates': gps,
                            };
                            try {
                              await PortalRepositoryRegistry
                                  .instance.dashboardCampaigns
                                  .submitSurvey(payload);
                            } catch (_) {
                              await OfflineSyncQueue.instance
                                  .enqueue('SURVEY', payload);
                            }
                          }
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          onBulkSubmitted(
                            selectedIds.toList(),
                            selectedCode,
                            remarksCtrl.text.trim(),
                          );
                        },
                  icon: const Icon(Icons.done_all_rounded, size: 16),
                  label: Text('Submit Survey (${selectedIds.length} Voters)'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: c.green,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
