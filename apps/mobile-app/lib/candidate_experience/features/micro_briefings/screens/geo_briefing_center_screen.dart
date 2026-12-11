import 'package:flutter/material.dart';
import '../../../core/theme/candidate_theme.dart';
import '../data/booth_briefings_mock_data.dart';
import '../models/booth_briefing_model.dart';
import '../services/geo_briefing_service.dart';
import '../widgets/micro_briefing_sheet.dart';

class GeoBriefingCenterScreen extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;
  final String candidateDisplayName;
  final ValueChanged<String> onOpenBoothUnvotedVoters;

  const GeoBriefingCenterScreen({
    super.key,
    required this.c,
    required this.isDark,
    required this.candidateDisplayName,
    required this.onOpenBoothUnvotedVoters,
  });

  @override
  State<GeoBriefingCenterScreen> createState() => _GeoBriefingCenterScreenState();
}

class _GeoBriefingCenterScreenState extends State<GeoBriefingCenterScreen> {
  final GeoBriefingService _geoService = GeoBriefingService();
  final TextEditingController _deepLinkCtrl =
      TextEditingController(text: "indiata://booth-briefing/101");

  @override
  void initState() {
    super.initState();
    _geoService.addListener(_onServiceChanged);
  }

  @override
  void dispose() {
    _geoService.removeListener(_onServiceChanged);
    _deepLinkCtrl.dispose();
    super.dispose();
  }

  void _onServiceChanged() {
    if (mounted) setState(() {});
  }

  void _openBriefingModal(GeoBriefingTriggerEvent event) {
    final radius = _geoService.effectiveRadiusForBooth(event.booth);
    MicroBriefingSheet.show(
      context,
      event: event,
      activeRadiusMeters: radius,
      candidateDisplayName: widget.candidateDisplayName,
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
        Navigator.pop(context); // Close bottom sheet
        Navigator.pop(context); // Return to main scaffold
        widget.onOpenBoothUnvotedVoters(event.booth.boothNumber);
      },
    );
  }

  void _handleSimulateArrival(BoothBriefingModel booth) {
    final result = _geoService.simulateArrivalAtBooth(booth, distanceOffsetMeters: 45);
    if (result.blockedByCooldown) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFFD97706),
          content: Text(result.statusReason),
        ),
      );
      return;
    }

    if (result.triggeredEvent != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF059669),
          content: Text(
            "Push triggered (${result.triggeredEvent!.distanceMeters}m away). Tap notification banner or preview below.",
          ),
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(result.statusReason)),
      );
    }
  }

  void _handleOpenDeepLink() {
    final evt = _geoService.resolveDeepLink(_deepLinkCtrl.text);
    if (evt == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Color(0xFFDC2626),
          content: Text("Invalid or unknown booth deep link (e.g. indiata://booth-briefing/101)."),
        ),
      );
      return;
    }
    _openBriefingModal(evt);
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;

    return Scaffold(
      backgroundColor: c.scaffoldBg,
      appBar: AppBar(
        backgroundColor: c.appBarBg,
        foregroundColor: c.textPrimary,
        elevation: 0,
        title: const Text(
          "Geo-Triggered Micro-Briefings",
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        actions: [
          TextButton(
            onPressed: () {
              _geoService.resetAllCooldowns();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text("All booth notification cooldowns reset.")),
              );
            },
            child: const Text(
              "Reset Cooldowns",
              style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // 1. Live Geofence Status & Battery / Threshold Settings Card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: c.cardBg,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: c.borderColor),
            ),
            child: Column(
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
                            color: const Color(0xFF2563EB).withOpacity(0.12),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(Icons.radar_rounded, size: 18, color: Color(0xFF2563EB)),
                        ),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Geofence Radar (Demo Engine)",
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: c.textPrimary,
                              ),
                            ),
                            Text(
                              "Lat ${_geoService.candidateLat.toStringAsFixed(4)}, Lng ${_geoService.candidateLng.toStringAsFixed(4)}",
                              style: TextStyle(fontSize: 11, color: c.textSecondary),
                            ),
                          ],
                        ),
                      ],
                    ),
                    Switch(
                      value: _geoService.backgroundTrackingEnabled,
                      activeColor: const Color(0xFF2563EB),
                      onChanged: (v) =>
                          _geoService.updateSettings(backgroundTrackingEnabled: v),
                    ),
                  ],
                ),
                const Divider(height: 20),

                // Urban Radius Slider (300-500m)
                _sliderControl(
                  label: "Urban Geofence Radius",
                  valueText: "${_geoService.urbanRadiusMeters}m",
                  value: _geoService.urbanRadiusMeters.toDouble(),
                  min: 100,
                  max: 600,
                  divisions: 10,
                  onChanged: (val) =>
                      _geoService.updateSettings(urbanRadiusMeters: val.round()),
                ),
                // Rural Radius Slider (500-1000m)
                _sliderControl(
                  label: "Rural Geofence Radius",
                  valueText: "${_geoService.ruralRadiusMeters}m",
                  value: _geoService.ruralRadiusMeters.toDouble(),
                  min: 400,
                  max: 1200,
                  divisions: 8,
                  onChanged: (val) =>
                      _geoService.updateSettings(ruralRadiusMeters: val.round()),
                ),
                // Cooldown Interval (30-60 min)
                _sliderControl(
                  label: "De-Duplication Cooldown",
                  valueText: "${_geoService.cooldownMinutes} min",
                  value: _geoService.cooldownMinutes.toDouble(),
                  min: 15,
                  max: 90,
                  divisions: 5,
                  onChanged: (val) =>
                      _geoService.updateSettings(cooldownMinutes: val.round()),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // 2. Deep Link Tester (`indiata://booth-briefing/101`)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: c.cardBg,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: c.borderColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "DEEP LINK PAYLOAD TESTER",
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.7,
                    color: c.textMuted,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _deepLinkCtrl,
                        style: TextStyle(fontSize: 12, color: c.textPrimary),
                        decoration: InputDecoration(
                          isDense: true,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: _handleOpenDeepLink,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF2E6CC4),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      child: const Text(
                        "Open Modal",
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // 3. Polling Booth Geofence Cards (Simulate Arrival or Open Sheet)
          Text(
            "POLLING BOOTH MICRO-BRIEFING DIRECTORY",
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.8,
              color: c.textMuted,
            ),
          ),
          const SizedBox(height: 10),

          ...BoothBriefingsMockData.booths.map((booth) {
            final topIssue = booth.rankedIssues.first;
            final distNow = GeoBriefingService.haversineMeters(
              _geoService.candidateLat,
              _geoService.candidateLng,
              booth.latitude,
              booth.longitude,
            );
            final activeRadius = _geoService.effectiveRadiusForBooth(booth);

            return Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: c.cardBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: c.borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: const Color(0xFF2563EB).withOpacity(0.12),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          "BOOTH #${booth.boothNumber} • ${booth.areaType == BoothAreaType.urban ? "URBAN (${activeRadius}m)" : "RURAL (${activeRadius}m)"}",
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF2563EB),
                          ),
                        ),
                      ),
                      Text(
                        "${distNow}m away",
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: distNow <= activeRadius ? const Color(0xFF10B981) : c.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    "${booth.boothName}, ${booth.roomLabel}",
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: c.textPrimary,
                    ),
                  ),
                  Text(
                    "${booth.locality} • ${booth.totalRegisteredVoters} Registered Voters • Top Issue: ${topIssue.title} (${topIssue.householdPct.toStringAsFixed(0)}%)",
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => _handleSimulateArrival(booth),
                          icon: const Icon(Icons.notifications_active_rounded, size: 15, color: Colors.white),
                          label: const Text(
                            "Simulate Arrival (45m)",
                            style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white),
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF2E6CC4),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                            elevation: 0,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: () {
                          _openBriefingModal(
                            GeoBriefingTriggerEvent(
                              booth: booth,
                              distanceMeters: 45,
                              candidateLat: booth.latitude,
                              candidateLng: booth.longitude,
                              triggeredAt: DateTime.now(),
                            ),
                          );
                        },
                        style: OutlinedButton.styleFrom(
                          side: BorderSide(color: c.borderColor),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        child: Text(
                          "Preview Sheet",
                          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: c.textPrimary),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          }),

          // 4. Notification Trigger History
          if (_geoService.triggerHistory.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              "RECENT GEOFENCE TRIGGERS",
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
                color: c.textMuted,
              ),
            ),
            const SizedBox(height: 8),
            ..._geoService.triggerHistory.take(5).map((evt) {
              return ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
                tileColor: c.cardBg,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: c.borderColor),
                ),
                leading: const Icon(Icons.location_searching_rounded, color: Color(0xFF10B981)),
                title: Text(
                  "Booth #${evt.booth.boothNumber} — ${evt.booth.boothName}",
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: c.textPrimary),
                ),
                subtitle: Text(
                  "Triggered at ${evt.distanceMeters}m • ${evt.booth.deepLinkPayload}",
                  style: TextStyle(fontSize: 11, color: c.textSecondary),
                ),
                onTap: () => _openBriefingModal(evt),
              );
            }),
          ],
        ],
      ),
    );
  }

  Widget _sliderControl({
    required String label,
    required String valueText,
    required double value,
    required double min,
    required double max,
    required int divisions,
    required ValueChanged<double> onChanged,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label, style: TextStyle(fontSize: 11.5, color: widget.c.textSecondary)),
            Text(
              valueText,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                color: Color(0xFF2563EB),
              ),
            ),
          ],
        ),
        Slider(
          value: value.clamp(min, max),
          min: min,
          max: max,
          divisions: divisions,
          activeColor: const Color(0xFF2563EB),
          onChanged: onChanged,
        ),
      ],
    );
  }
}
